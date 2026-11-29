const SCROLLS = /(auto|scroll|overlay)/

/**
 * What a table may reach out to (its bleed, TableView): the nearest ancestor that scrolls (Notion's page scroller, a
 * peek panel) or that the host marks with `data-me-bleed-root` (a page that scrolls the document, e.g. its main
 * column). None: no bleed, so a table never spreads over a sidebar or the whole window. Nor out of a column of a
 * column layout (`data-type="column"`, or a host's `data-me-bleed-stop`): like Notion, a table in a column stays in
 * it and scrolls sideways there, instead of running under the next column.
 */
export function bleedRoot(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    if (p.matches('[data-type="column"], [data-me-bleed-stop]')) return null
    if (p.hasAttribute('data-me-bleed-root')) return p
    const s = getComputedStyle(p)
    if (SCROLLS.test(s.overflowY) || SCROLLS.test(s.overflowX)) return p
  }
  return null
}
