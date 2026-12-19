import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { countElection, oneBallotCheck } from '../src/count.js';
import { show } from '../src/fraction.js';
import { readElection } from '../src/read.js';
import { randomElection, seededRandom } from './helpers.js';
import { oracle } from './oracle.js';

const read = (text) => readElection(text, { format: 'list' });
const count = (text) => countElection(read(text));
const chances = (result) => result.winners.map(({ candidate, chance }) => [candidate, show(chance)]);
const votes = (round) => [...round.votes.values()];
const thirty = Array.from({ length: 30 }, (_, i) => `N${i}`);

describe('elections worked out by hand', () => {
  test('Tennessee: the first-round leader loses to Knoxville', () => {
    const result = count(`candidates: Memphis; Nashville; Chattanooga; Knoxville
      42: Memphis > Nashville > Chattanooga > Knoxville
      26: Nashville > Chattanooga > Knoxville > Memphis
      15: Chattanooga > Knoxville > Nashville > Memphis
      17: Knoxville > Chattanooga > Nashville > Memphis`);
    assert.deepEqual(chances(result), [[3, '1']]);
    assert.deepEqual(result.winners[0].rounds.map(votes), [[42, 26, 15, 17], [42, 26, 32], [42, 58]]);
  });
  test('more than half of first choices wins at once', () => {
    const result = count('candidates: A; B; C\n3: A\n1: B\n1: C');
    assert.deepEqual([chances(result), result.winners[0].rounds.length], [[[0, '1']], 1]);
  });
  test('exactly half is not a majority', () => {
    // A has 2 of 4. Whoever survives between B and C also reaches 2, a second tie.
    assert.deepEqual(chances(count('candidates: A; B; C\n2: A\nB > C\nC > B')), [[0, '1/2'], [1, '1/4'], [2, '1/4']]);
  });
  test('a majority is of ballots still in play, not of all ballots', () => {
    const result = count('candidates: A; B; C\n4: A\n3: B\n2: C\n10:');
    const last = result.winners[0].rounds.at(-1);
    assert.deepEqual([last.elected, last.active, last.exhausted, result.blank], [0, 7, 2, 10]);
  });
  test('votes skip over candidates who are already out', () => {
    const result = count('candidates: A; B; C; D\n5: A\n4: B\n2: C > D > B\n1: D > B');
    assert.deepEqual(result.winners[0].rounds.map(votes), [[5, 4, 2, 1], [5, 5, 2], [5, 7]]);
  });
});

describe('ties', () => {
  test('two candidates level at the end have an even chance each', () => {
    assert.deepEqual(chances(count('candidates: A; B\nA\nB')), [[0, '1/2'], [1, '1/2']]);
  });
  test('a three-way dead heat gives exactly one third each', () => {
    assert.deepEqual(chances(count('candidates: A; B; C\nA\nB\nC')), [[0, '1/3'], [1, '1/3'], [2, '1/3']]);
  });
  test('a tie for last that changes nothing still leaves one winner', () => {
    const result = count('candidates: A; B; C; D\n9: A > B\n6: B > A\n3: C > A\n3: D > A');
    assert.deepEqual(chances(result), [[0, '1']]);
    assert.deepEqual(result.winners[0].rounds[0].tie, { between: [2, 3], matters: false });
  });
  test('a tie for last that decides the election names both winners', () => {
    const result = count('candidates: A; B; C\n9: A\n6: B > C\n6: C > B');
    assert.deepEqual(chances(result), [[1, '1/2'], [2, '1/2']]);
    assert.ok(result.winners.every(({ rounds }) => rounds[0].tie.matters));
    assert.deepEqual(result.winners.map(({ rounds }) => rounds[0].leaving), [[2], [1]]);
  });
  test('tied candidates who cannot catch up leave together', () => {
    const [first] = count('candidates: A; B; C; D\n5: A\n4: B\nC > D\nD > C').winners[0].rounds;
    assert.deepEqual([first.leaving, first.tie], [[2, 3], null]);
  });
  test('tied candidates who could catch up together do not', () => {
    // C and D have 2 each. 2 + 2 is not below 4, so one can survive on the other's votes.
    const [first] = count('candidates: A; B; C; D\n5: A\n4: B\n2: C > D\n2: D > C').winners[0].rounds;
    assert.deepEqual(first.leaving, [2]);
  });
  test('28 candidates with no votes do not slow the count down', () => {
    assert.equal(count(`candidates: ${thirty.join(';')}\nN0\nN1`).stages, 4);
  });
  test('gives up with a clear message when the ties are endless', () => {
    assert.throws(() => count(`candidates: ${thirty.join(';')}\n${thirty.join('\n')}`), { code: 'too-many-ties' });
  });
});

test('ballots that are all blank, or missing, cannot be counted', () => {
  assert.throws(() => count('candidates: A; B\n3:'), { code: 'no-votes' });
  assert.throws(() => count('candidates: A; B'), { code: 'no-votes' });
});

describe('one-ballot check', () => {
  const check = (text) => {
    const election = read(text);
    return oneBallotCheck(election, countElection(election));
  };
  test('a two-vote lead survives losing any ballot', () => {
    assert.deepEqual(check('candidates: A; B\n4: A\n2: B'), { checked: true, changes: [] });
  });
  test('a one-vote lead becomes a tie', () => {
    assert.deepEqual(check('candidates: A; B\n3: A\n2: B').changes, [{ ranking: [0], winners: [0, 1] }]);
  });
  test('taking away the only ballot leaves nothing to count', () => {
    assert.deepEqual(check('candidates: A; B\nA').changes, [{ ranking: [0], winners: [] }]);
  });
  test('says when an election is too large to check', () => {
    const election = { candidates: ['A', 'B'], ballots: Array.from({ length: 6000 }, () => ({ ranking: [0], count: 1 })) };
    assert.equal(oneBallotCheck(election, countElection(election)).checked, false);
  });
});

describe('3,000 random elections against a separate brute-force counter', () => {
  const random = seededRandom(20261218);
  const elections = Array.from({ length: 3000 }, () => randomElection(random));
  const results = elections.map(countElection);

  test('the same winners with the same exact chances', () => {
    let tied = 0;
    elections.forEach((election, i) => {
      const expected = oracle(election.candidates.length, election.ballots)
        .flatMap(([n, d], candidate) => (n ? [[candidate, d === 1 ? `${n}` : `${n}/${d}`]] : []));
      assert.deepEqual(chances(results[i]), expected, JSON.stringify(election.ballots));
      if (expected.length > 1) tied++;
    });
    // Guards the test itself: the sample must hold plenty of both kinds.
    assert.ok(tied > 300 && tied < 2700, `${tied} of 3000 depended on a tie`);
  });
  test('no vote appears or disappears in any round', () => {
    results.forEach(({ total, blank, winners }) => winners.forEach(({ rounds }) => rounds.forEach((round) => {
      const held = votes(round).reduce((a, b) => a + b, 0);
      assert.equal(held, round.active);
      assert.equal(held + round.exhausted + blank, total);
    })));
  });
  test('ballot order and scale do not affect the result', () => {
    elections.forEach((election, i) => {
      const changed = election.ballots.map((b) => ({ ...b, count: b.count * 7 })).reverse();
      assert.deepEqual(chances(countElection({ ...election, ballots: changed })), chances(results[i]));
    });
  });
  test('candidate order does not affect the result', () => {
    elections.forEach((election, i) => {
      const last = election.candidates.length - 1;
      const flipped = election.ballots.map((b) => ({ ...b, ranking: b.ranking.map((c) => last - c) }));
      const back = chances(countElection({ ...election, ballots: flipped })).map(([c, chance]) => [last - c, chance]);
      assert.deepEqual(back.reverse(), chances(results[i]));
    });
  });
  test('the one-ballot check agrees with removing papers by hand', () => {
    elections.slice(0, 400).forEach((election, i) => {
      const usual = results[i].winners.map((w) => w.candidate).join();
      const expected = election.ballots.some((ballot, position) => {
        if (!ballot.ranking.length) return false;
        const fewer = election.ballots.map((b, j) => (j === position ? { ...b, count: b.count - 1 } : b));
        if (!fewer.some((b) => b.count && b.ranking.length)) return true;
        return oracle(election.candidates.length, fewer).flatMap(([n], c) => (n ? [c] : [])).join() !== usual;
      });
      const { checked, changes } = oneBallotCheck(election, results[i]);
      assert.deepEqual([checked, changes.length > 0], [true, expected], JSON.stringify(election.ballots));
    });
  });
});
