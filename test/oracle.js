/**
 * A second counter, written to be obviously right. It shares no code with src/.
 * Every ballot is a physical paper, one candidate leaves at a time, nothing is
 * remembered between branches and there is no early majority stop: it always
 * runs until one candidate is left.
 *
 * Returns each candidate's chance of winning as a reduced [numerator, denominator].
 */
export function oracle(candidateCount, ballots) {
  const papers = [];
  for (const { ranking, count } of ballots) {
    for (let i = 0; i < count; i++) papers.push(ranking);
  }
  const chances = Array.from({ length: candidateCount }, () => [0, 1]);
  follow(Array(candidateCount).fill(true), 1);
  return chances;

  function follow(standing, denominator) {
    const left = standing.flatMap((isIn, candidate) => (isIn ? [candidate] : []));
    if (left.length === 1) {
      const [n, d] = chances[left[0]];
      chances[left[0]] = reduced(n * denominator + d, d * denominator);
      return;
    }
    const piles = left.map((candidate) => papers.filter((paper) => {
      for (const choice of paper) if (standing[choice]) return choice === candidate;
      return false;
    }).length);
    const smallest = Math.min(...piles);
    const last = left.filter((_, position) => piles[position] === smallest);
    for (const candidate of last) {
      const after = [...standing];
      after[candidate] = false;
      follow(after, denominator * last.length);
    }
  }
}

function reduced(n, d) {
  let [a, b] = [n, d];
  while (b) [a, b] = [b, a % b];
  return [n / a, d / a];
}
