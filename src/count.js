import { CountError } from './errors.js';
import { add, divide, equal, fraction } from './fraction.js';

/** Ranking entries the counter may look at before it gives up out loud. */
const COUNT_BUDGET = 200_000_000;
const MAX_STAGES = 50_000;
/** The one-ballot check repeats the count, so it gets its own smaller budget. */
const CHECK_BUDGET = 30_000_000;

/**
 * @typedef {import('./fraction.js')} Fractions
 * @typedef {{
 *   standing: number[], votes: Map<number, number>, active: number,
 *   lowest: number[], together: boolean, elected: number|null,
 *   next: Stage[], chances: Map<number, {n: bigint, d: bigint}>
 * }} Stage
 * The count with one particular set of candidates still standing. `chances` is
 * each candidate's exact chance of winning from here if ties are drawn by lot.
 */

/**
 * Instant-runoff count that follows every way its ties could break.
 *
 * The votes at any point depend only on who is still standing, not on the order
 * the others left in. So the count is a graph with one stage per set of
 * standing candidates, and different tie-breaks often meet again at the same stage.
 *
 * @param {import('./read.js').Election} election
 */
export function countElection({ candidates, ballots }) {
  const total = sumCounts(ballots);
  const blank = sumCounts(ballots.filter((ballot) => ballot.ranking.length === 0));
  if (total === blank) throw new CountError('no-votes', 'No ballot ranks anyone, so there is nothing to count.');

  const { first, stages } = explore(candidates.length, ballots, COUNT_BUDGET);
  const winners = [...first.chances]
    .map(([candidate, chance]) => ({
      candidate,
      chance,
      rounds: routeTo(first, candidate, total - blank),
    }))
    .sort((a, b) => a.candidate - b.candidate);

  return { total, blank, winners, decided: winners.length === 1, stages };
}

function explore(candidateCount, ballots, budget) {
  const marked = ballots.filter((ballot) => ballot.ranking.length > 0);
  const seen = new Map();
  let work = 0;

  /** @param {number[]} standing @returns {Stage} */
  const visit = (standing) => {
    const key = standing.join();
    const known = seen.get(key);
    if (known) return known;
    work += marked.length * candidateCount;
    if (work > budget || seen.size >= MAX_STAGES) {
      throw new CountError('too-many-ties', 'There are too many tied candidates to follow every way the ties could break.');
    }

    const { votes, active } = tally(standing, marked);
    const stage = { standing, votes, active, lowest: [], together: false, elected: null, next: [], chances: new Map() };
    seen.set(key, stage);

    const leader = standing.reduce((best, c) => (votes.get(c) > votes.get(best) ? c : best));
    if (standing.length === 1 || votes.get(leader) * 2 > active) {
      stage.elected = leader;
      stage.chances.set(leader, fraction(1n));
      return stage;
    }

    const fewest = Math.min(...votes.values());
    stage.lowest = standing.filter((c) => votes.get(c) === fewest);
    stage.together = mustAllLeave(stage, fewest);
    const groups = stage.together ? [stage.lowest] : stage.lowest.map((c) => [c]);
    stage.next = groups.map((leaving) => visit(standing.filter((c) => !leaving.includes(c))));
    for (const child of stage.next) {
      for (const [candidate, chance] of child.chances) {
        const share = divide(chance, stage.next.length);
        const soFar = stage.chances.get(candidate);
        stage.chances.set(candidate, soFar ? add(soFar, share) : share);
      }
    }
    return stage;
  };

  const first = visit(Array.from({ length: candidateCount }, (_, index) => index));
  return { first, stages: seen.size };
}

function tally(standing, ballots) {
  const votes = new Map(standing.map((candidate) => [candidate, 0]));
  let active = 0;
  for (const { ranking, count } of ballots) {
    const choice = ranking.find((candidate) => votes.has(candidate));
    if (choice === undefined) continue;
    votes.set(choice, votes.get(choice) + count);
    active += count;
  }
  return { votes, active };
}

/**
 * Can the tied group leave in one go without affecting who wins?
 *
 * If all their votes put together are still fewer than the next candidate has,
 * then even a member who inherits every vote in the group stays below everyone
 * else. The whole group leaves before anyone outside it, in whatever order, and
 * the count arrives at the same stage. Without this, ten candidates with no
 * votes would mean a thousand pointless stages.
 */
function mustAllLeave({ standing, votes, lowest }, fewest) {
  if (lowest.length === standing.length) return false;
  const rest = standing.filter((c) => !lowest.includes(c)).map((c) => votes.get(c));
  return fewest * lowest.length < Math.min(...rest);
}

/** One full set of rounds that ends with this candidate elected. */
function routeTo(first, winner, votesAtStart) {
  const rounds = [];
  let stage = first;
  for (;;) {
    const next = stage.next.find((child) => child.chances.has(winner));
    const tied = stage.lowest.length > 1 && !stage.together;
    rounds.push({
      votes: stage.votes,
      active: stage.active,
      exhausted: votesAtStart - stage.active,
      elected: stage.elected,
      leaving: next ? stage.standing.filter((c) => !next.standing.includes(c)) : [],
      tie: tied ? { between: stage.lowest, matters: tieMatters(stage) } : null,
    });
    if (!next) return rounds;
    stage = next;
  }
}

/** A tie matters when the way it breaks changes anyone's chance of winning. */
function tieMatters({ next: [one, ...others] }) {
  return others.some((other) => !sameChances(one.chances, other.chances));
}

function sameChances(a, b) {
  return a.size === b.size && [...a].every(([candidate, chance]) => b.has(candidate) && equal(chance, b.get(candidate)));
}

/**
 * Would the result be different if any single ballot had not been cast?
 * Every distinct ballot is taken out once and the election counted again.
 *
 * @returns {{checked: boolean, changes: {ranking: number[], winners: number[]}[]}}
 *   checked is false when the election is too large to test every ballot.
 */
export function oneBallotCheck({ candidates, ballots }, result) {
  const marked = ballots.filter((ballot) => ballot.ranking.length > 0);
  const usual = result.winners.map((winner) => winner.candidate).join();
  if (marked.length ** 2 * candidates.length * result.stages > CHECK_BUDGET) return { checked: false, changes: [] };

  let left = CHECK_BUDGET * 2;
  const changes = [];
  for (const removed of marked) {
    const others = marked
      .map((ballot) => (ballot === removed ? { ...ballot, count: ballot.count - 1 } : ballot))
      .filter((ballot) => ballot.count > 0);
    let winners = [];
    if (others.length) {
      try {
        const { first, stages } = explore(candidates.length, others, left);
        left -= stages * others.length * candidates.length;
        winners = [...first.chances.keys()].sort((a, b) => a - b);
      } catch (error) {
        // Removing a ballot can create ties that the full count did not have.
        if (error instanceof CountError) return { checked: false, changes: [] };
        throw error;
      }
    }
    if (winners.join() !== usual) changes.push({ ranking: removed.ranking, winners });
  }
  return { checked: true, changes };
}

function sumCounts(ballots) {
  return ballots.reduce((sum, ballot) => sum + ballot.count, 0);
}
