/**
 * One thing wrong with the input, tied to the line a person has to go and fix.
 * @typedef {{line: number|null, code: string, message: string}} Problem
 */

/** Thrown when ballots cannot be read without guessing what a voter meant. */
export class BallotError extends Error {
  /** @param {Problem[]} problems */
  constructor(problems) {
    super(problems.map(formatProblem).join('\n'));
    this.name = 'BallotError';
    this.problems = problems;
  }
}

/** Thrown when the ballots are readable but there is no honest count to give. */
export class CountError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = 'CountError';
    this.code = code;
  }
}

/** @param {Problem} problem */
export function formatProblem({ line, message }) {
  return line === null ? message : `Line ${line}: ${message}`;
}
