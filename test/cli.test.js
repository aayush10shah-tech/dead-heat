import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (args, input) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ['src/cli.js', ...args], { cwd: root, input, encoding: 'utf8' });
  return { status, stdout, stderr };
};

describe('command line', () => {
  test('one winner: exit 0 and the winner on the first line', () => {
    const { status, stdout } = run(['examples/clear-win.txt']);
    assert.deepEqual([status, stdout.split('\n')[0]], [0, 'Knoxville wins.']);
  });
  test('a harmless tie: exit 0, and the tie is still shown', () => {
    const { status, stdout } = run(['examples/harmless-tie.txt']);
    assert.equal(status, 0);
    assert.match(stdout, /Cy and Dee tie for last\. Breaking it either way gives the same result\./);
  });
  test('a deciding tie: exit 3 and no winner named', () => {
    const { status, stdout } = run(['examples/dead-heat.txt']);
    assert.equal(status, 3);
    assert.match(stdout, /^No winner yet\. A tie decides it between Ben and Cy\./);
  });
  test('a Google Forms export works with --grid', () => {
    const { status, stdout } = run(['--grid', 'examples/google-form.csv']);
    assert.equal(status, 3);
    assert.match(stdout, /between Ana and Ben/);
    assert.match(stdout, /Note\. Line 5: a rank was skipped/);
  });
  test('broken ballots: exit 1, every problem on stderr, no result on stdout', () => {
    const { status, stdout, stderr } = run(['examples/broken.txt']);
    assert.deepEqual([status, stdout], [1, '']);
    assert.deepEqual(stderr.match(/Line \d+/g), ['Line 4', 'Line 5', 'Line 6', 'Line 7', 'Line 8']);
  });
  test('--set-aside counts the rest and lists what was left out', () => {
    const { status, stdout } = run(['--set-aside', 'examples/broken.txt']);
    assert.equal(status, 0);
    assert.match(stdout, /LEFT OUT OF THIS COUNT: 5 unclear lines\./);
  });
  test('--json reads standard input and prints parseable output', () => {
    const { status, stdout } = run(['--json', '-'], 'candidates: A; B\nA\nB');
    assert.equal(status, 3);
    assert.deepEqual(JSON.parse(stdout).winners.map((w) => [w.name, w.chance]), [['A', '1/2'], ['B', '1/2']]);
  });
  test('a thousand bad lines print 20 problems and how many more', () => {
    const { status, stderr } = run(['-'], `candidates: A; B\n${'Z\n'.repeat(1000)}`);
    assert.equal(status, 1);
    assert.equal(stderr.trim().split('\n').length, 22);
    assert.match(stderr, /and 980 more\./);
  });
  const uncountable = {
    'empty input': '',
    'bytes that are not UTF-8': Buffer.from([0x63, 0xff, 0xfe, 0x00]),
    'a UTF-16 file': Buffer.from('\ufeffcandidates: A; B\nA', 'utf16le'),
    'all ballots blank': 'candidates: A; B\n4:',
  };
  for (const [title, input] of Object.entries(uncountable)) {
    test(`${title}: exit 1 with a message, not a stack trace`, () => {
      const { status, stdout, stderr } = run(['-'], input);
      assert.deepEqual([status, stdout], [1, '']);
      assert.ok(stderr.trim().length > 0);
      assert.doesNotMatch(stderr, /\bat .*\.js/);
    });
  }
  test('one Latin-1 letter in an otherwise good file is refused, not replaced', () => {
    const { status, stderr } = run(['-'], Buffer.from('candidates: Jos\u00e9; Ben\nBen', 'latin1'));
    assert.equal(status, 1);
    assert.match(stderr, /not UTF-8/);
  });
  test('a missing file or a folder: exit 1', () => {
    assert.deepEqual([run(['no-such-file']).status, run(['src']).status], [1, 1]);
  });
  test('no file, two files or an unknown flag: exit 2 with usage', () => {
    for (const args of [[], ['a', 'b'], ['--wat', 'a']]) {
      const { status, stderr } = run(args);
      assert.equal(status, 2);
      assert.match(stderr, /Usage:/);
    }
  });
  test('200,000 ballots are counted in full', () => {
    const lines = Array.from({ length: 200_000 }, (_, i) => (i % 5 < 3 ? 'A > B' : 'B > C'));
    const { status, stdout } = run(['-'], `candidates: A; B; C\n${lines.join('\n')}`);
    assert.equal(status, 0);
    assert.match(stdout, /A is elected with 120000 of 200000\./);
  });
});
