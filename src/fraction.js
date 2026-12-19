/**
 * Exact fractions. Tie odds are products of 1/2s, 1/3s and so on, and floats
 * would turn "exactly one third" into 0.33333333333333337.
 */

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

export function fraction(numerator, denominator = 1n) {
  const divisor = gcd(BigInt(numerator), BigInt(denominator));
  return { n: BigInt(numerator) / divisor, d: BigInt(denominator) / divisor };
}

export const add = (a, b) => fraction(a.n * b.d + b.n * a.d, a.d * b.d);
export const divide = (a, whole) => fraction(a.n, a.d * BigInt(whole));
export const equal = (a, b) => a.n === b.n && a.d === b.d;
export const show = ({ n, d }) => (d === 1n ? `${n}` : `${n}/${d}`);
