import assert from 'node:assert/strict';
import { BallotError } from '../src/errors.js';
import { readElection } from '../src/read.js';

/** Assert that reading fails with exactly these [line, code] problems. */
export function assertProblems(text, format, expected) {
  assert.throws(
    () => readElection(text, { format }),
    (error) => {
      assert.ok(error instanceof BallotError, `expected a BallotError, got ${error.stack}`);
      assert.deepEqual(error.problems.map(({ line, code }) => [line, code]), expected);
      return true;
    },
  );
}

/** Ballots with names in place of indexes, which are easier to check by eye. */
export function named({ candidates, ballots }) {
  return ballots.map(({ ranking, count }) => [count, ...ranking.map((index) => candidates[index])]);
}

/** Small seeded generator, so a failing random election can be run again. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return (below) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % below;
  };
}

export function randomElection(random) {
  const size = 2 + random(4);
  const ballots = [];
  for (let i = 1 + random(9); i > 0; i--) {
    const pool = Array.from({ length: size }, (_, index) => index);
    const ranking = [];
    for (let length = random(size + 1); length > 0; length--) {
      ranking.push(...pool.splice(random(pool.length), 1));
    }
    ballots.push({ ranking, count: 1 + random(3) });
  }
  // At least one real vote, so that every generated election can be counted.
  ballots.push({ ranking: [random(size)], count: 1 });
  return { candidates: Array.from({ length: size }, (_, i) => `C${i}`), ballots };
}
