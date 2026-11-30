/**
 * The grid tracks of a `columns` block whose columns carry a `widthRatio` (Notion's column widths, e.g. 0.25 and
 * 0.75), or null when none does (equal columns). A column without one takes the average of the others.
 */
export function columnTracks(ratios: readonly unknown[]): string | null {
  const known = ratios.filter((r): r is number => typeof r === 'number' && Number.isFinite(r) && r > 0)
  if (!known.length) return null
  const fallback = known.reduce((a, b) => a + b, 0) / known.length
  return ratios
    .map(r => (typeof r === 'number' && Number.isFinite(r) && r > 0 ? r : fallback))
    .map(r => `minmax(0, ${Math.round(r * 10000) / 10000}fr)`)
    .join(' ')
}
