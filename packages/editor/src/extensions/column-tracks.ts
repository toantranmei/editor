/**
 * A column's share of its row (Notion's `width_ratio`, e.g. 0.25 and 0.75), or null when it has none (equal
 * columns). Each column carries its own (`--me-col-ratio`, a flex grow), so changing one column redraws it without
 * redrawing the row; columns without one grow like the average of their siblings (`columnRatios`).
 */
export function columnRatio(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value * 10000) / 10000 : null
}

/** The ratios a row's columns lay out by: null when none has one; a column without one takes the others' average. */
export function columnRatios(values: readonly unknown[]): number[] | null {
  const known = values.map(columnRatio)
  const set = known.filter((r): r is number => r !== null)
  if (!set.length) return null
  const fallback = Math.round((set.reduce((a, b) => a + b, 0) / set.length) * 10000) / 10000
  return known.map(r => r ?? fallback)
}

/** The style a column gets for its ratio (numbers only: safe in a style attribute). */
export function columnStyle(ratio: number | null): string | null {
  return ratio === null ? null : `--me-col-ratio:${ratio}`
}
