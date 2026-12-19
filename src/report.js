import { countElection, oneBallotCheck } from './count.js';
import { formatProblem } from './errors.js';
import { show } from './fraction.js';
import { readElection } from './read.js';

/**
 * Everything the command line and the web page show, worked out once so the two
 * cannot disagree. Candidates are names here, not indexes.
 */
export function buildReport(text, options) {
  const election = readElection(text, options);
  const result = countElection(election);
  const check = oneBallotCheck(election, result);
  const name = (index) => election.candidates[index];

  return {
    candidates: election.candidates,
    decided: result.decided,
    winners: result.winners.map(({ candidate, chance, rounds }) => ({
      name: name(candidate),
      chance: show(chance),
      rounds: rounds.map((round) => ({
        votes: [...round.votes].map(([index, votes]) => ({ name: name(index), votes })),
        active: round.active,
        exhausted: round.exhausted,
        elected: round.elected === null ? null : name(round.elected),
        leaving: round.leaving.map(name),
        tie: round.tie && { between: round.tie.between.map(name), matters: round.tie.matters },
      })),
    })),
    ballots: { total: result.total, blank: result.blank },
    oneBallot: {
      checked: check.checked,
      changes: check.changes.map(({ ranking, winners }) => ({ ranking: ranking.map(name), winners: winners.map(name) })),
    },
    notes: election.notes,
    setAside: election.setAside,
  };
}

export function headline({ decided, winners }) {
  if (decided) return `${winners[0].name} wins.`;
  return `No winner yet. A tie decides it between ${listNames(winners.map((winner) => winner.name))}.`;
}

/** One sentence for what happened at the end of a round. */
export function describeRound({ elected, active, votes, leaving, tie }) {
  if (elected !== null) {
    const { votes: won } = votes.find((entry) => entry.name === elected);
    return `${elected} is elected with ${won} of ${active}.`;
  }
  if (!tie) return `${listNames(leaving)} ${leaving.length > 1 ? 'are' : 'is'} out.`;
  const effect = tie.matters ? 'This tie affects who wins.' : 'Breaking it either way gives the same result.';
  return `${listNames(tie.between)} tie for last. ${effect} Shown here: ${leaving[0]} goes out.`;
}

export function describeOneBallot({ checked, changes }) {
  if (!checked) return 'One-ballot check: not done, because this election is too large to test every ballot.';
  if (!changes.length) return 'One-ballot check: the result stays the same whichever single ballot is removed.';
  const { ranking, winners } = changes[0];
  const outcome = winners.length === 0 ? 'there would be no votes left'
    : winners.length === 1 ? `${winners[0]} would win`
      : `${listNames(winners)} would depend on a tie`;
  return `One-ballot check: one ballot could change this result. Without one "${ranking.join(' > ')}" ballot, ${outcome}.`;
}

export function listNames(names) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function renderText(report) {
  const lines = [headline(report), ''];
  for (const { name, chance, rounds } of report.winners) {
    if (!report.decided) lines.push(`If ${name} wins (chance ${chance} if every tie is drawn by lot):`);
    lines.push(...renderTable(report.candidates, rounds), '');
    rounds.forEach((round, index) => lines.push(`Round ${index + 1}: ${describeRound(round)}`));
    lines.push('');
  }
  lines.push(`Ballots: ${report.ballots.total} read, ${report.ballots.blank} blank.`);
  lines.push(describeOneBallot(report.oneBallot));
  for (const note of report.notes) lines.push(`Note. ${formatProblem(note)}`);
  if (report.setAside.length) {
    lines.push('', `LEFT OUT OF THIS COUNT: ${report.setAside.length} unclear ${report.setAside.length === 1 ? 'line' : 'lines'}.`);
    for (const problem of report.setAside) lines.push(formatProblem(problem));
  }
  return lines.join('\n');
}

function renderTable(candidates, rounds) {
  const rows = [
    ['', ...rounds.map((_, index) => `R${index + 1}`)],
    ...candidates.map((name) => [
      name,
      ...rounds.map(({ votes }) => String(votes.find((entry) => entry.name === name)?.votes ?? '-')),
    ]),
    ['(ran out of choices)', ...rounds.map((round) => String(round.exhausted))],
  ];
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => [...row[column]].length)));
  return rows.map((row) => row
    .map((cell, column) => {
      const gap = ' '.repeat(widths[column] - [...cell].length);
      return column === 0 ? cell + gap : gap + cell;
    })
    .join('  ')
    .trimEnd());
}
