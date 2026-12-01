/** Format integer votes with thousands separators. */
export function formatVotes(n: number): string {
  return new Intl.NumberFormat("en-NG").format(n);
}

/** Percentage with one decimal; missing denominator → "—" (never treat missing units as zero). */
export function formatPct(numerator: number, denominator: number): string {
  if (!Number.isFinite(denominator) || denominator <= 0) return "—";
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}
