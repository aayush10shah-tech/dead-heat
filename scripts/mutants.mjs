/**
 * Tests the tests. Each mutant is a small bug put into a copy of the source.
 * The suite must fail for every one. A mutant that survives is a missing test.
 */
import { spawn } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// [what the bug is, file, correct code, broken code]
const MUTANTS = [
  ['half counts as a majority', 'count.js', '* 2 > active', '* 2 >= active'],
  ['highest goes out, not lowest', 'count.js', 'Math.min(...votes.values())', 'Math.max(...votes.values())'],
  ['tied group leaves together too eagerly', 'count.js', 'fewest * lowest.length < Math.min(...rest)', 'fewest * lowest.length <= Math.min(...rest)'],
  ['group check ignores the size of the group', 'count.js', 'fewest * lowest.length <', 'fewest <'],
  ['tied group never leaves together', 'count.js', 'return fewest * lowest.length < Math.min(...rest);', 'return false;'],
  ['a hidden coin: only the first tied candidate is tried', 'count.js', ': stage.lowest.map((c) => [c])', ': [[stage.lowest[0]]]'],
  ['tie odds are not shared out', 'count.js', 'divide(chance, stage.next.length)', 'chance'],
  ['odds from meeting branches are lost', 'count.js', 'soFar ? add(soFar, share) : share', 'share'],
  ['every tie is called harmless', 'count.js', 'return others.some((other) => !sameChances(one.chances, other.chances));', 'return false;'],
  ['blank ballots are not noticed', 'count.js', 'if (total === blank)', 'if (total === 0)'],
  ['run-out ballots are miscounted', 'count.js', 'exhausted: votesAtStart - stage.active', 'exhausted: votesAtStart'],
  ['ballot counts are ignored', 'count.js', 'votes.get(choice) + count', 'votes.get(choice) + 1'],
  ['one-ballot check takes nothing away', 'count.js', 'count: ballot.count - 1', 'count: ballot.count'],
  ['\u00df and SS are two letters', 'names.js', '.toUpperCase()', ''],
  ['names differing by case are two people', 'names.js', '.toUpperCase()\n    .toLowerCase()', ''],
  ['hidden characters are allowed', 'names.js', 'return HIDDEN.test(name);', 'return false;'],
  ['look-alike widths are two people', 'names.js', "name.normalize('NFKC')", 'name'],
  ['a repeated candidate is let through', 'read.js', 'if (ranking.includes(index))', 'if (false)'],
  ['a shared rank is let through', 'read.js', 'if (byRank.has(rank))', 'if (false)'],
  ['a rank beyond the field is let through', 'read.js', 'if (rank > candidates.length)', 'if (false)'],
  ['a row of the wrong width is let through', 'read.js', 'if (cells.length !== headings.length)', 'if (false)'],
  ['ranks are sorted as text', 'read.js', '.sort((a, b) => a - b)', '.sort()'],
  ['skipped ranks go unmentioned', 'read.js', 'rank !== position + 1', 'false'],
  ['bad ballots are dropped silently', 'read.js', 'if (problems.length && !setAside)', 'if (false)'],
  ['two questions are merged', 'read.js', 'if (questions.size > 1)', 'if (false)'],
  ['identical ballots are not added up', 'read.js', 'existing.count += count', 'existing.count = count'],
  ['a huge total is rounded', 'read.js', 'if (total > Number.MAX_SAFE_INTEGER)', 'if (false)'],
  ['an unclosed quote is repaired', 'csv.js', "if (i >= text.length) fail(openedAt, 'a quoted cell is opened here and never closed.');", 'if (i >= text.length) break;'],
  ['line numbers drift after a quoted line break', 'csv.js', "line++;\n            cell += '\\n';", "cell += '\\n';"],
  ['bad bytes are replaced', 'cli.js', 'fatal: true', 'fatal: false'],
  ['a tie exits like a win', 'cli.js', 'report.decided ? EXIT.decided : EXIT.tied', 'EXIT.decided'],
];

async function survives([title, file, correct, broken]) {
  const folder = await mkdtemp(join(tmpdir(), 'dead-heat-mutant-'));
  try {
    for (const part of ['src', 'test', 'examples', 'package.json']) {
      await cp(join(root, part), join(folder, part), { recursive: true });
    }
    const path = join(folder, 'src', file);
    const source = await readFile(path, 'utf8');
    if (source.split(correct).length !== 2) throw new Error(`Mutant "${title}" must match ${file} exactly once.`);
    await writeFile(path, source.replace(correct, () => broken));
    const status = await new Promise((resolve, reject) => {
      spawn(process.execPath, ['--test'], { cwd: folder, stdio: 'ignore', timeout: 60_000 })
        .on('error', reject)
        .on('close', resolve);
    });
    return status === 0;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

const queue = [...MUTANTS];
let survivors = 0;
async function worker() {
  for (let mutant = queue.shift(); mutant; mutant = queue.shift()) {
    const alive = await survives(mutant);
    if (alive) survivors++;
    console.log(`${alive ? 'SURVIVED' : 'caught  '}  ${mutant[0]}`);
  }
}
// Each run of the suite already uses several processes, so start only a few at once.
await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 3)) }, worker));
console.log(`\n${MUTANTS.length - survivors} of ${MUTANTS.length} bugs caught.`);
process.exitCode = survivors ? 1 : 0;
