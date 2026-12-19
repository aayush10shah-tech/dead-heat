import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parseCsv } from '../src/csv.js';
import { BallotError } from '../src/errors.js';

const cells = (text, delimiter = ',') => parseCsv(text, delimiter).map((row) => row.cells);
const failsOnLine = (line) => (error) => {
  assert.ok(error instanceof BallotError);
  assert.deepEqual(error.problems.map((p) => [p.line, p.code]), [[line, 'broken-csv']]);
  return true;
};

describe('CSV reader', () => {
  test('splits plain cells and keeps empty ones', () => {
    assert.deepEqual(cells('a,,c\n,,'), [['a', '', 'c'], ['', '', '']]);
  });
  test('keeps delimiters, doubled quotes and line breaks inside quotes', () => {
    assert.deepEqual(cells('"a,b","say ""hi""","two\r\nlines"\nx,y,z'), [['a,b', 'say "hi"', 'two\nlines'], ['x', 'y', 'z']]);
  });
  test('treats CRLF, LF and lone CR as one line break each', () => {
    assert.deepEqual(parseCsv('a\r\nb\nc\rd', ','), ['a', 'b', 'c', 'd'].map((cell, i) => ({ line: i + 1, cells: [cell] })));
  });
  test('does not invent a row after a final line break', () => {
    assert.deepEqual(cells('a,b\n'), [['a', 'b']]);
  });
  test('counts lines inside quoted cells, so later errors name the right line', () => {
    assert.deepEqual(parseCsv('"a\nb\nc",d\ne,f', ',').map((row) => row.line), [1, 4]);
  });
  test('reads tab-separated cells, where a comma is ordinary text', () => {
    assert.deepEqual(cells('a,b\tc', '\t'), [['a,b', 'c']]);
  });
  test('rejects a quote that never closes, and names the line it opened on', () => {
    assert.throws(() => parseCsv('a,b\n"c,d\ne,f\n', ','), failsOnLine(2));
  });
  test('rejects text after a closing quote', () => {
    assert.throws(() => parseCsv('a\n"b"c', ','), failsOnLine(2));
  });
  test('rejects a quote in the middle of a plain cell', () => {
    assert.throws(() => parseCsv('a\nb"c', ','), failsOnLine(2));
  });
});
