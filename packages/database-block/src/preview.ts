/**
 * Card previews (board / gallery "Card preview"): a `files` property's first image, or the row page's cover /
 * content read with the optional `source.rowPreview` (the block's shared reader, `db.rowPreview`: batched for the
 * cards being rendered, also giving row icons).
 */
import { computed } from 'vue'
import type { DbContext } from './context'
import type { CardPreview, Prop, Row, RowPreview } from './types'
import { cellValue, coverImage } from './util'

export const PAGE_COVER = 'page_cover'
export const PAGE_CONTENT = 'page_content'

/** What a card shows above its title. */
export type CardCover = { kind: 'image', url: string } | { kind: 'text', text: string } | { kind: 'empty' }

export function useCardPreview(db: DbContext, preview: () => CardPreview | undefined) {
  /** The `files` property used as preview (a property id wins over the page_* names). */
  const fileProp = computed<Prop | undefined>(() => {
    const id = preview()
    return id ? db.props.value.find(p => p.id === id && p.type === 'files') : undefined
  })
  const mode = computed<'files' | 'page_cover' | 'page_content' | null>(() => {
    const id = preview()
    if (!id) return null
    if (fileProp.value) return 'files'
    if (id === PAGE_COVER) return 'page_cover'
    if (id === PAGE_CONTENT) return 'page_content'
    return null
  })
  /** Preview of a page (`page_cover` / `page_content`): the block's shared reader (`db.rowPreview`). */
  function pageOf(id: string): RowPreview | undefined {
    return db.rowPreview(id)
  }

  /** The card's preview, `null` when the view has none. */
  function coverOf(row: Row): CardCover | null {
    switch (mode.value) {
      case 'files': {
        const url = coverImage(cellValue(row, fileProp.value!))
        return url ? { kind: 'image', url } : { kind: 'empty' }
      }
      case 'page_cover': {
        const url = pageOf(row.id)?.cover
        return url ? { kind: 'image', url } : { kind: 'empty' }
      }
      case 'page_content': {
        const p = pageOf(row.id)
        if (p?.image) return { kind: 'image', url: p.image }
        if (p?.text?.trim()) return { kind: 'text', text: p.text.trim() }
        return { kind: 'empty' }
      }
      default:
        return null
    }
  }
  return { mode, fileProp, coverOf }
}
