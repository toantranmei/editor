import type { JSONContent } from '@tiptap/core'

/**
 * A value an action writes into a database property (as the database block's actions write it): `value` is a cell
 * value (`null` clears), or `dynamic` is resolved when the action runs (`today`, `now`, `me`).
 */
export interface ButtonActionValue { prop: string, value?: unknown, dynamic?: 'today' | 'now' | 'me' }

/**
 * One step of a `button` block (Notion's button actions). Mirrors `notes_core::schema::ButtonAction` on the server.
 * - `insert_blocks`: copies `blocks` below (or above) the button; run by the editor.
 * - `add_row`: a row in database `database_id` with `values`; run by the host (`button.configure({ onAction })`).
 * - `set_props`: sets `values` on the current database row (a button inside a row page); run by the host.
 * - `open_url`: opens `url` in a new tab; run by the editor.
 * - `open_page`: opens page `page_id`; run by the host.
 *
 * These are the block's steps. A database's button property (`@toantranmei/database-block`) shares the schema and
 * adds `show_confirm {message?}`, `open_url.prop` and `add_row.open`; the block ignores those (`validButtonActions`
 * drops a step it doesn't know) and has no use for `insert_blocks` / `open_page` outside a page.
 */
export type ButtonAction =
  | { id?: string, type: 'insert_blocks', blocks: JSONContent[], position?: 'above' | 'below' }
  | { id?: string, type: 'add_row', database_id: string, values: ButtonActionValue[] }
  | { id?: string, type: 'set_props', values: ButtonActionValue[] }
  | { id?: string, type: 'open_url', url: string }
  | { id?: string, type: 'open_page', page_id: string }
export type ButtonActionType = ButtonAction['type']

export const BUTTON_ACTION_TYPES: readonly ButtonActionType[] = ['insert_blocks', 'add_row', 'set_props', 'open_url', 'open_page']

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
/** A page or database id: letters, digits, `-` and `_` only, so a host building a path from it stays on that path. */
const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,128}$/.test(value)
const isValues = (value: unknown): value is ButtonActionValue[] =>
  Array.isArray(value) && value.every(v => isObject(v) && typeof v.prop === 'string')

/** The actions of `value` that have a known type and its required fields; anything else is dropped. */
export function validButtonActions(value: unknown): ButtonAction[] {
  if (!Array.isArray(value)) return []
  return value.filter((a): a is ButtonAction => {
    if (!isObject(a)) return false
    switch (a.type) {
      case 'insert_blocks': return Array.isArray(a.blocks) && a.blocks.every(isObject)
      case 'add_row': return isId(a.database_id) && (a.values === undefined || isValues(a.values))
      case 'set_props': return isValues(a.values)
      // An empty URL is a step being written (it does nothing when run).
      case 'open_url': return typeof a.url === 'string'
      case 'open_page': return isId(a.page_id)
      default: return false
    }
  })
}

/**
 * The URL an `open_url` step opens: http(s), `mailto:` or `tel:` (the schemes the server keeps, as a database
 * button opens them); anything else (another scheme, a relative path, a control character) opens nothing.
 */
export function buttonUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const url = raw.trim()
  // eslint-disable-next-line no-control-regex
  if (!url || /[\u0000-\u001F\u007F]/.test(url)) return null
  return /^(?:https?|mailto|tel):/i.test(url) ? url : null
}
