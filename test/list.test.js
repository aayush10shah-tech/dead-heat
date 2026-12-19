import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { MAX_CHARACTERS, readElection } from '../src/read.js';
import { assertProblems, named } from './helpers.js';

const read = (text, options) => readElection(text, { format: 'list', ...options });
const abc = (...lines) => ['candidates: Ana; Ben; Cy', ...lines].join('\n');
const numbered = (length) => Array.from({ length }, (_, i) => `N${i}`).join(';');

describe('list format: accepted', () => {
  test('reads counts, single ballots, partial rankings and comments', () => {
    assert.deepEqual(named(read(abc('# note', '', '3: Ana > Ben', 'Cy'))), [[3, 'Ana', 'Ben'], [1, 'Cy']]);
  });
  test('adds up identical ballots', () => {
    assert.deepEqual(named(read(abc('2: Ana > Ben', 'Ana > Ben', '4: Ben > Ana'))), [[3, 'Ana', 'Ben'], [4, 'Ben', 'Ana']]);
  });
  test('counts a line with a number and no names as blank ballots', () => {
    assert.deepEqual(named(read(abc('5:', 'Ana'))), [[5], [1, 'Ana']]);
  });
  test('ignores letter case, extra spaces and no-break spaces in names', () => {
    const { ballots } = read('candidates: Ana  Lee; Ben\n  ANA\u00a0lee  >ben');
    assert.deepEqual(ballots, [{ ranking: [0, 1], count: 1 }]);
  });
  test('matches an accent typed as one character or as two', () => {
    assert.deepEqual(read('candidates: Zo\u00eb; Ben\nZoe\u0308').ballots, [{ ranking: [0], count: 1 }]);
  });
  test('accepts a byte order mark and Windows or old Mac line breaks', () => {
    assert.deepEqual(named(read('\ufeffcandidates: Ana; Ben\r\nAna\rBen')), [[1, 'Ana'], [1, 'Ben']]);
  });
  test('handles names that are special words in JavaScript', () => {
    assert.deepEqual(named(read('candidates: __proto__; constructor\n2: constructor > __proto__')), [[2, 'constructor', '__proto__']]);
  });
  test('handles names that look like numbers or contain : and =', () => {
    const text = 'candidates: 3; Dr: No; E=mc2\n2: 3 > Dr: No\nDr: No > E=mc2';
    assert.deepEqual(named(read(text)), [[2, '3', 'Dr: No'], [1, 'Dr: No', 'E=mc2']]);
  });
  test('keeps the zero-width joiners that Hindi names use', () => {
    const name = '\u0915\u094d\u200d\u0937';
    assert.equal(read(`candidates: ${name}; Ben\nBen`).candidates[0], name);
  });
});

describe('list format: ballots it will not guess about', () => {
  const cases = {
    'a candidate ranked twice': ['Ana > Ben > Ana', 'repeated-candidate'],
    'a misspelled candidate': ['Anna > Ben', 'unknown-candidate'],
    'a shared rank': ['Ana = Ben', 'equal-rank'],
    'a missing name in the middle': ['Ana > > Ben', 'empty-choice'],
    'a trailing >': ['Ana >', 'empty-choice'],
    'a count of zero': ['0: Ana', 'bad-count'],
    'a negative count': ['-3: Ana', 'bad-count'],
    'a fractional count': ['1.5: Ana', 'bad-count'],
    'a count with a comma': ['1,000: Ana', 'bad-count'],
    'a count with a leading zero': ['007: Ana', 'bad-count'],
    'a count too long to be exact': ['9999999999999999: Ana', 'bad-count'],
    'a count in exponent form': ['1e3: Ana', 'unknown-candidate'],
    'names separated by commas': ['Ana, Ben', 'unknown-candidate'],
    'a second candidates line': ['candidates: Dee; Eli', 'unknown-candidate'],
    'an invisible character in a name': ['A\u200bna', 'unknown-candidate'],
  };
  for (const [title, [ballot, code]] of Object.entries(cases)) {
    test(title, () => assertProblems(abc('Ana', ballot), 'list', [[3, code]]));
  }
  test('reports every bad ballot at once, each with its own line', () => {
    assertProblems(abc('Ana > Ana', 'Ben', 'Nobody'), 'list', [[2, 'repeated-candidate'], [4, 'unknown-candidate']]);
  });
});

describe('list format: files it stops on', () => {
  const cases = {
    'an empty file': ['', null, 'empty'],
    'only white space': [' \n\t\r\n', null, 'empty'],
    'only comments': ['# hello', null, 'no-candidates'],
    'ballots before the candidates line': ['\nAna > Ben', 2, 'no-candidates'],
    'one candidate': ['candidates: Ana', 1, 'too-few-candidates'],
    'a nameless candidate': ['candidates: Ana;; Ben', 1, 'bad-name'],
    'the same candidate twice': ['candidates: Ana; Ana', 1, 'same-name'],
    'names that differ only by case': ['candidates: Ana; ANA', 1, 'same-name'],
    'names that differ only by \u00df and SS': ['candidates: Gro\u00df; GROSS', 1, 'same-name'],
    'names that differ only by character width': ['candidates: Ana; \uff21na', 1, 'same-name'],
    'names that differ only by a zero-width joiner': ['candidates: Ana; A\u200dna', 1, 'same-name'],
    'a hidden direction mark in a name': ['candidates: Ana; B\u202een', 1, 'bad-name'],
    'a terminal escape code in a name': ['candidates: Ana; \u001b[31mBen', 1, 'bad-name'],
    'a candidate whose ballots would look like comments': ['candidates: Ana; #1 Ben', 1, 'bad-name'],
    'a candidate name containing >': ['candidates: Ana; Ben > Cy', 1, 'bad-name'],
    'more than 30 candidates': [`candidates: ${numbered(31)}`, 1, 'too-many-candidates'],
    'a file over the size limit': ['x'.repeat(MAX_CHARACTERS + 1), null, 'too-big'],
  };
  for (const [title, [text, line, code]] of Object.entries(cases)) {
    test(title, () => assertProblems(text, 'list', [[line, code]]));
  }
  test('accepts exactly 30 candidates', () => {
    assert.equal(read(`candidates: ${numbered(30)}\nN0`).candidates.length, 30);
  });
  test('totals too large to add exactly', () => {
    const lines = Array(10).fill('999999999999999: Ana');
    assertProblems(abc(...lines), 'list', [[null, 'too-many-ballots']]);
    assert.equal(read(abc(...lines.slice(1))).ballots[0].count, 8999999999999991);
  });
});

describe('setting unclear ballots aside', () => {
  test('leaves them out and lists each one', () => {
    const election = read(abc('2: Ana', '9: Ben > Ben', 'Cy'), { setAside: true });
    assert.deepEqual(named(election), [[2, 'Ana'], [1, 'Cy']]);
    assert.deepEqual(election.setAside.map((p) => [p.line, p.code]), [[3, 'repeated-candidate']]);
  });
  test('does not excuse a broken candidates line', () => {
    assert.throws(() => read('candidates: Ana; ana\nAna', { setAside: true }), /same name/);
  });
});

test('messages show control characters and shorten long input', () => {
  assert.throws(() => read(abc(`\u001b[2J${'x'.repeat(5000)}`)), (error) => {
    assert.ok(error.message.includes('\\u{1b}[2J'));
    assert.ok(!error.message.includes('\u001b'));
    assert.ok(error.message.length < 200);
    return true;
  });
});
