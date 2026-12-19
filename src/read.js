import { BallotError } from './errors.js';
import { parseCsv } from './csv.js';
import { cleanName, hasHiddenCharacters, lookAlikeKey } from './names.js';

export const MAX_CHARACTERS = 10_000_000;
export const MAX_CANDIDATES = 30;

/**
 * @typedef {{ranking: number[], count: number}} Ballot ranking holds candidate indexes, best first
 * @typedef {import('./errors.js').Problem} Problem
 * @typedef {{candidates: string[], ballots: Ballot[], notes: Problem[], setAside: Problem[]}} Election
 */

/**
 * Read an election.
 *
 * @param {string} text
 * @param {{format: 'list'|'grid', setAside?: boolean}} options
 *   setAside: leave unclear ballots out, and report each one, instead of stopping.
 * @returns {Election}
 */
export function readElection(text, { format, setAside = false }) {
  if (text.length > MAX_CHARACTERS) {
    stop(null, 'too-big', `the file is over ${MAX_CHARACTERS.toLocaleString('en-US')} characters.`);
  }
  const body = text.replace(/^\uFEFF/, '');
  if (body.trim() === '') stop(null, 'empty', 'there is nothing here to count.');

  const readers = { list: readList, grid: readGrid };
  if (!Object.hasOwn(readers, format)) throw new TypeError(`Unknown format: ${format}`);
  const { candidates, ballots, notes, problems } = readers[format](body);

  if (problems.length && !setAside) throw new BallotError(problems);
  const merged = mergeIdentical(ballots);
  const total = merged.reduce((sum, ballot) => sum + ballot.count, 0);
  if (total > Number.MAX_SAFE_INTEGER) {
    stop(null, 'too-many-ballots', 'there are more ballots than can be counted exactly.');
  }
  return { candidates, ballots: merged, notes, setAside: problems };
}

/** Format 1: a `candidates:` line, then lines such as `3: Ana > Ben`. */
function readList(text) {
  const lines = text
    .split(/\r\n|\n|\r/)
    .map((content, index) => ({ line: index + 1, content: content.trim() }))
    .filter(({ content }) => content !== '' && !content.startsWith('#'));

  const [first, ...rest] = lines;
  const declaration = first && /^candidates\s*:(.*)$/i.exec(first.content);
  if (!declaration) {
    stop(first?.line ?? null, 'no-candidates',
      'start with a line naming everyone who is standing, such as "candidates: Ana; Ben; Cy".');
  }
  const candidates = checkCandidates(declaration[1].split(';'), first.line);
  for (const name of candidates) {
    // A ballot starting with this name would be skipped as a comment.
    if (name.startsWith('#')) stop(first.line, 'bad-name', `${quote(name)} starts with #, which marks a comment.`);
    if (name.includes('>')) stop(first.line, 'bad-name', `${quote(name)} contains >, which separates choices.`);
  }

  const indexByKey = new Map(candidates.map((name, index) => [lookAlikeKey(name), index]));
  const ballots = [];
  const problems = [];
  for (const { line, content } of rest) {
    const outcome = readListBallot(content, indexByKey, candidates);
    if (outcome.problem) problems.push({ line, ...outcome.problem });
    else ballots.push(outcome.ballot);
  }
  return { candidates, ballots, notes: [], problems };
}

function readListBallot(content, indexByKey, candidates) {
  const problem = (code, message) => ({ problem: { code, message } });
  let count = 1;
  let choices = content;

  // Only something that looks like a number is a ballot count, so that a
  // candidate called "Dr: No" still works.
  const prefix = /^([-+\d.,\s]+):(.*)$/.exec(content);
  if (prefix) {
    const written = prefix[1].trim();
    if (!/^[1-9]\d{0,14}$/.test(written)) {
      return problem('bad-count', `${quote(written)} is not a ballot count. Use a whole number from 1, with no commas.`);
    }
    count = Number(written);
    choices = prefix[2];
  }
  if (choices.trim() === '') return { ballot: { ranking: [], count } };

  const ranking = [];
  for (const raw of choices.split('>')) {
    const name = cleanName(raw);
    if (name === '') return problem('empty-choice', 'there is a > with no name on one side of it.');
    const index = indexByKey.get(lookAlikeKey(name));
    if (index === undefined) {
      return name.includes('=')
        ? problem('equal-rank', `${quote(name)} looks like a shared rank. Each rank can hold one candidate.`)
        : problem('unknown-candidate', `${quote(name)} is not on the candidates line.`);
    }
    if (ranking.includes(index)) {
      return problem('repeated-candidate', `${quote(candidates[index])} is ranked more than once.`);
    }
    ranking.push(index);
  }
  return { ballot: { ranking, count } };
}

/** Format 2: a spreadsheet with one column per candidate and ranks in the cells. */
function readGrid(text) {
  // Cells copied out of a spreadsheet arrive separated by tabs, not commas.
  const header = text.split(/\r\n|\n|\r/, 1)[0];
  const rows = parseCsv(text, header.includes('\t') ? '\t' : ',');
  const [{ line: headerLine, cells: headings }, ...rest] = rows;
  const columns = candidateColumns(headings, headerLine);
  const candidates = checkCandidates(columns.map((column) => column.label), headerLine);

  const ballots = [];
  const notes = [];
  const problems = [];
  for (const { line, cells } of rest) {
    // There are always two or more columns, so a lone empty cell is a blank line.
    if (cells.length === 1 && cells[0].trim() === '') continue;
    if (cells.length !== headings.length) {
      problems.push({ line, code: 'wrong-width', message: `this row has ${cells.length} cells and the heading row has ${headings.length}.` });
      continue;
    }
    const outcome = readGridBallot(columns.map((column) => cells[column.position]), candidates);
    if (outcome.problem) {
      problems.push({ line, ...outcome.problem });
      continue;
    }
    if (outcome.skipped) {
      notes.push({ line, code: 'skipped-rank', message: 'a rank was skipped. The order is still clear, so the ballot counts.' });
    }
    ballots.push({ ranking: outcome.ranking, count: 1 });
  }
  return { candidates, ballots, notes, problems };
}

/**
 * Google Forms exports a ranking question as `Question [Ana]`, `Question [Ben]`
 * next to columns such as Timestamp. If any heading has that shape, only those
 * columns are candidates.
 */
function candidateColumns(headings, line) {
  const all = headings.map((heading, position) => {
    const match = /^([\s\S]*)\[([^[\]]*)\]\s*$/.exec(heading);
    return { position, question: match ? cleanName(match[1]) : null, label: match ? match[2] : heading };
  });
  const bracketed = all.filter((column) => column.question !== null);
  const columns = bracketed.length ? bracketed : all;
  const questions = new Set(bracketed.map((column) => column.question));
  if (questions.size > 1) {
    stop(line, 'several-questions',
      `there are ${questions.size} ranking questions here (${[...questions].map(quote).join(', ')}). Keep the columns for one.`);
  }
  if (columns.every((column) => parseRank(column.label) !== null)) {
    stop(line, 'sideways-grid', 'the columns are ranks, not candidates. This reads one column per candidate with ranks in the cells.');
  }
  return columns;
}

function readGridBallot(cells, candidates) {
  const problem = (code, message) => ({ problem: { code, message } });
  const byRank = new Map();
  for (const [index, raw] of cells.entries()) {
    const written = raw.trim();
    if (written === '') continue;
    const rank = parseRank(written);
    if (rank === null) return problem('bad-rank', `${quote(written)}, given to ${quote(candidates[index])}, is not a rank.`);
    if (rank > candidates.length) {
      return problem('bad-rank', `${quote(candidates[index])} is ranked ${rank}, but only ${candidates.length} are standing.`);
    }
    if (byRank.has(rank)) {
      return problem('equal-rank', `${quote(candidates[byRank.get(rank)])} and ${quote(candidates[index])} are both ranked ${rank}.`);
    }
    byRank.set(rank, index);
  }
  const ranks = [...byRank.keys()].sort((a, b) => a - b);
  return {
    ranking: ranks.map((rank) => byRank.get(rank)),
    skipped: ranks.some((rank, position) => rank !== position + 1),
  };
}

/** Reads "2", "2nd" and "2nd choice". Anything else, "2th" included, is null. */
function parseRank(written) {
  const match = /^([1-9]\d{0,3})(?:(st|nd|rd|th)(?: choice)?)?$/i.exec(written.trim());
  if (!match) return null;
  const rank = Number(match[1]);
  return match[2] && match[2].toLowerCase() !== ordinalSuffix(rank) ? null : rank;
}

function ordinalSuffix(rank) {
  const lastTwo = rank % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return 'th';
  return { 1: 'st', 2: 'nd', 3: 'rd' }[rank % 10] ?? 'th';
}

function checkCandidates(rawNames, line) {
  const names = rawNames.map(cleanName);
  if (names.length < 2) {
    stop(line, 'too-few-candidates', 'an election needs at least two candidates. Check that the names are separated correctly.');
  }
  if (names.length > MAX_CANDIDATES) {
    stop(line, 'too-many-candidates', `there are ${names.length} candidates. The limit is ${MAX_CANDIDATES}.`);
  }
  const seen = new Map();
  for (const name of names) {
    if (name === '') stop(line, 'bad-name', 'one of the candidates has no name.');
    if (hasHiddenCharacters(name)) stop(line, 'bad-name', `${quote(name)} contains an invisible character. Retype the name.`);
    const key = lookAlikeKey(name);
    if (seen.has(key)) {
      stop(line, 'same-name', `${quote(seen.get(key))} and ${quote(name)} read as the same name, which would split the vote.`);
    }
    seen.set(key, name);
  }
  return names;
}

function mergeIdentical(ballots) {
  const merged = new Map();
  for (const { ranking, count } of ballots) {
    const key = ranking.join();
    const existing = merged.get(key);
    if (existing) existing.count += count;
    else merged.set(key, { ranking, count });
  }
  return [...merged.values()];
}

function stop(line, code, message) {
  throw new BallotError([{ line, code, message }]);
}

/** Quote input for a message, cut short and with control characters made visible. */
function quote(value) {
  const characters = [...value];
  const short = characters.length > 60 ? `${characters.slice(0, 60).join('')}…` : value;
  return `"${short.replace(/[\p{Cc}\p{Cf}]/gu, (c) => `\\u{${c.codePointAt(0).toString(16)}}`)}"`;
}
