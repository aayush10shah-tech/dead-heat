import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readElection } from '../src/read.js';
import { assertProblems, named } from './helpers.js';

const read = (text, options) => readElection(text, { format: 'grid', ...options });

describe('grid format: accepted', () => {
  test('reads ranks as a preference order', () => {
    assert.deepEqual(named(read('Ana,Ben,Cy\n2,1,3\n1,,2')), [[1, 'Ben', 'Ana', 'Cy'], [1, 'Ana', 'Cy']]);
  });
  test('reads 1st, 2nd choice and 3RD', () => {
    assert.deepEqual(named(read('Ana,Ben,Cy\n3RD,1st, 2nd choice ')), [[1, 'Ben', 'Cy', 'Ana']]);
  });
  test('reads 11th, 12th, 13th and 21st, where the suffix rule changes', () => {
    const names = Array.from({ length: 21 }, (_, i) => `N${i + 1}`);
    const suffixes = { 1: 'st', 2: 'nd', 3: 'rd', 21: 'st' };
    const { ballots } = read(`${names}\n${names.map((_, i) => `${i + 1}${suffixes[i + 1] ?? 'th'}`)}`);
    assert.deepEqual(ballots[0].ranking, names.map((_, i) => i));
  });
  test('takes only the [bracketed] columns of a Google Forms export', () => {
    const text = 'Timestamp,"Rank them [Ana]","Rank them [Lee, Ben]",Comments\n12/1/2026 9:00,2,1,"hi, all"';
    assert.deepEqual(named(read(text)), [[1, 'Lee, Ben', 'Ana']]);
  });
  test('reads cells pasted from a spreadsheet, separated by tabs', () => {
    assert.deepEqual(named(read('Lee, Ana\tBen\n1\t2')), [[1, 'Lee, Ana', 'Ben']]);
  });
  test('keeps a ballot with a skipped rank, and says so', () => {
    const election = read('Ana,Ben,Cy\n1,3,');
    assert.deepEqual(named(election), [[1, 'Ana', 'Ben']]);
    assert.deepEqual(election.notes.map((n) => [n.line, n.code]), [[2, 'skipped-rank']]);
  });
  test('counts an all-empty row as a blank ballot, but ignores blank lines', () => {
    assert.deepEqual(named(read('Ana,Ben\n,\n\n1,2\n\n')), [[1], [1, 'Ana', 'Ben']]);
  });
});

describe('grid format: ballots it will not guess about', () => {
  const cases = {
    'two candidates given the same rank': ['1,1,2', 'equal-rank'],
    'the same rank written two ways': ['1,1st,2', 'equal-rank'],
    'rank zero': ['0,1,2', 'bad-rank'],
    'a negative rank': ['-1,1,2', 'bad-rank'],
    'a decimal rank': ['1.0,2,3', 'bad-rank'],
    'a rank beyond the number of candidates': ['1,2,4', 'bad-rank'],
    'a wrong ordinal': ['1th,2,3', 'bad-rank'],
    'a tick where a rank should be': ['x,,', 'bad-rank'],
    'digits from another script': ['\u0661,2,3', 'bad-rank'],
    'a row that is too short': ['1,2', 'wrong-width'],
    'a row that is too long': ['1,2,3,', 'wrong-width'],
  };
  for (const [title, [row, code]] of Object.entries(cases)) {
    test(title, () => assertProblems(`Ana,Ben,Cy\n1,2,3\n${row}`, 'grid', [[3, code]]));
  }
});

describe('grid format: files it stops on', () => {
  const cases = {
    'two ranking questions in one export': ['P [Ana],P [Ben],VP [Cy],VP [Dee]\n1,2,1,2', 1, 'several-questions'],
    'a grid turned sideways': ['Q [1st choice],Q [2nd choice]\nAna,Ben', 1, 'sideways-grid'],
    'semicolons in place of commas': ['Ana;Ben\n1;2', 1, 'too-few-candidates'],
    'a heading with no name': ['Ana,,Ben\n1,2,3', 1, 'bad-name'],
    'two columns for one candidate': ['Ana,ana \n1,2', 1, 'same-name'],
    'an unclosed quote': ['Ana,Ben\n"1,2\n2,1', 2, 'broken-csv'],
  };
  for (const [title, [text, line, code]] of Object.entries(cases)) {
    test(title, () => assertProblems(text, 'grid', [[line, code]]));
  }
  test('a broken quote stops the read even when setting ballots aside', () => {
    assert.throws(() => read('Ana,Ben\n"1,2\n2,1', { setAside: true }), /never closed/);
  });
});

test('an unknown format is a programming error, not a bad ballot', () => {
  assert.throws(() => readElection('x', { format: 'toString' }), TypeError);
});
