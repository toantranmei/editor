/**
 * What the views show of row pages. The icon before a row's title (tables, boards, galleries, lists) is row data
 * (`Row.icon`, read with the rows, so it changes with them and costs no request). The card previews (page cover,
 * page content) come from the row's page: read with `source.rowPreview` in batches for the cards being rendered,
 * shared by the views of one block, and asked again after the data changed, at most every `REASK_MS` (a cover is set
 * on the row's page, which the database's `version` does not follow; old answers stay on screen meanwhile).
 */
import { shallowReactive, watch } from 'vue'
import type { DatabaseSource, Row, RowPreview, View } from './types'

/** Most ids per `rowPreview` call. */
const BATCH = 100
/** Least time between two rounds of asking the rows on screen again. */
export const REASK_MS = 30_000

export function rowPreviewReader(source: DatabaseSource, report: (error: unknown) => void) {
  const cache = shallowReactive(new Map<string, RowPreview | null>())
  let asked = new Set<string>()
  let queue = new Set<string>()
  let scheduled = false
  let lastRound = Date.now()

  async function flush() {
    scheduled = false
    const ids = [...queue]
    queue = new Set()
    const read = source.rowPreview
    if (!read || !ids.length) return
    for (let i = 0; i < ids.length; i += BATCH) {
      const chunk = ids.slice(i, i + BATCH)
      try {
        const out = await read(chunk)
        for (const id of chunk) cache.set(id, out[id] ?? null)
      }
      catch (error) {
        report(error)
      }
    }
  }
  watch(() => source.version.value, () => {
    if (Date.now() - lastRound < REASK_MS) return
    lastRound = Date.now()
    asked = new Set()
  })

  /** The preview of a row page, asked for the first time it is rendered (undefined until it arrives, or never). */
  function preview(id: string): RowPreview | undefined {
    if (!source.rowPreview) return undefined
    if (!asked.has(id)) {
      asked.add(id)
      queue.add(id)
      if (!scheduled) {
        scheduled = true
        queueMicrotask(() => void flush())
      }
    }
    return cache.get(id) ?? undefined
  }

  /** The icon to show before `row`'s title in `view` (`show_page_icon`, default on), or null: the row's own. */
  function icon(view: View | undefined, row: Row | undefined): string | null {
    if (!row || view?.config.show_page_icon === false) return null
    return row.icon || null
  }
  return { preview, icon }
}
