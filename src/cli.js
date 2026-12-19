#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { BallotError, CountError, formatProblem } from './errors.js';
import { buildReport, renderText } from './report.js';

const USAGE = `Usage: node src/cli.js <file> [--grid] [--set-aside] [--json]

  <file>        ballots to count, or - to read standard input
  --grid        the file is a spreadsheet (CSV or tab separated), one column per candidate
  --set-aside   leave unclear ballots out and list them, instead of stopping
  --json        print the full result as JSON

Exit codes: 0 one winner, 1 unreadable or uncountable ballots, 2 wrong usage, 3 a tie decides it`;

const EXIT = { decided: 0, badInput: 1, badUsage: 2, tied: 3 };
const MAX_PROBLEMS_SHOWN = 20;

function main(args) {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: {
        grid: { type: 'boolean' },
        'set-aside': { type: 'boolean' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (error) {
    return fail(EXIT.badUsage, `${error.message}\n\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (positionals.length !== 1) return fail(EXIT.badUsage, USAGE);

  let bytes;
  try {
    bytes = readFileSync(positionals[0] === '-' ? 0 : positionals[0]);
  } catch (error) {
    return fail(EXIT.badInput, `Cannot read ${positionals[0]}: ${error.code ?? error.message}`);
  }

  try {
    const report = buildReport(decode(bytes), {
      format: values.grid ? 'grid' : 'list',
      setAside: values['set-aside'],
    });
    console.log(values.json ? JSON.stringify(report, null, 2) : renderText(report));
    return report.decided ? EXIT.decided : EXIT.tied;
  } catch (error) {
    if (error instanceof CountError) return fail(EXIT.badInput, error.message);
    if (!(error instanceof BallotError)) throw error;
    const shown = error.problems.slice(0, MAX_PROBLEMS_SHOWN).map(formatProblem);
    const hidden = error.problems.length - shown.length;
    if (hidden) shown.push(`and ${hidden} more.`);
    return fail(EXIT.badInput, ['Not counted.', ...shown].join('\n'));
  }
}

/** Refuse bad bytes: the usual "\uFFFD" replacement could merge two names. */
function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new BallotError([{ line: null, code: 'not-utf8', message: 'the file is not UTF-8 text. Save it again as UTF-8.' }]);
  }
}

function fail(code, message) {
  console.error(message);
  return code;
}

// Setting exitCode, not calling exit(), lets a long report finish printing to a pipe.
process.exitCode = main(process.argv.slice(2));
