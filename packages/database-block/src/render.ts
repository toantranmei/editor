import type { BlockRenderers, NodeRenderer, RenderBlock, RenderContext } from '@toantranmei/editor/render'
import { type DatabaseMessages, databaseMessages } from './messages'
import type { DatabaseBlockOptions, FileValue, Prop, Row, View } from './types'
import { blockViews, byPosition, cellValue, isEmptyValue, isImageIcon, pageIcon, visibleProps } from './util'
import { displayText, optionById } from './values'

/** An icon (an emoji, or an image URL) as a `<span class>`, the image as an `<img>` inside; '' for none. */
function iconHtml(icon: string | null | undefined, ctx: RenderContext, cls: string): string {
  if (!icon) return ''
  if (isImageIcon(icon)) {
    const src = ctx.safeUrl(icon, 'media')
    return src ? `<span class="${cls}" aria-hidden="true"><img class="${cls}-image is-image"${ctx.attr('src', src)} alt="" loading="lazy"></span>` : ''
  }
  return `<span class="${cls}" aria-hidden="true">${ctx.escape(icon)}</span>`
}

/**
 * What the server passes for one database in `renderHTML(doc, { data: { databases: { [id]: … } } })`:
 * schema plus the first rows of the view (the public-page server sends ≤ 200).
 */
export interface StaticDatabase {
  meta?: { title?: string, icon?: string | null, icon_image?: string | null } | null
  props: Prop[]
  views: View[]
  /** Rows already filtered / sorted for the view being rendered. */
  rows: Row[]
  /** Total rows of the view, for the "… more" line. Default `rows.length`. */
  total?: number
  /** Names of people (person / created_by cells) and titles of related rows. */
  people?: Record<string, string>
  rowTitles?: Record<string, string>
}

type RenderOptions = Pick<DatabaseBlockOptions, 'messages'> & {
  /**
   * Link of a row (e.g. its published page, `/notes/p/<slug>/<rowId>`). When set, the row's title cell renders as
   * `<a href>`; return null to leave a row unlinked.
   */
  rowHref?: (databaseId: string, rowId: string) => string | null
}

function cellHtml(prop: Prop, row: Row, ctx: RenderContext, db: StaticDatabase, locale: string): string {
  if (prop.type === 'button') return `<span class="me-db-button-cell">${ctx.escape(prop.config?.label?.trim() || prop.name)}</span>`
  const v = cellValue(row, prop)
  if (isEmptyValue(v)) return ''
  const tag = (name: string, color?: string) => `<span class="me-db-tag"${color && color !== 'default' ? ctx.attr('data-color', color) : ''}>${ctx.escape(name)}</span>`
  switch (prop.type) {
    case 'select': case 'status': {
      const o = optionById(prop, v)
      return o ? tag(o.name, o.color) : ''
    }
    case 'multi_select':
      return (Array.isArray(v) ? v : []).map(id => optionById(prop, id)).filter(o => !!o).map(o => tag(o!.name, o!.color)).join('')
    case 'checkbox':
      return `<span class="me-db-checkbox${v ? ' is-checked' : ''}" role="img" aria-label="${v ? '✓' : '✗'}">${v ? '✓' : ''}</span>`
    case 'files':
      return (Array.isArray(v) ? v as FileValue[] : []).map((f) => {
        const href = ctx.safeUrl(f.url, 'link')
        return href ? `<a class="me-db-file"${ctx.attr('href', href)}>${ctx.escape(f.name)}</a>` : `<span class="me-db-file">${ctx.escape(f.name)}</span>`
      }).join(' ')
    case 'url': case 'email': case 'phone': {
      const s = String(v)
      const raw = prop.type === 'email' ? `mailto:${s}` : prop.type === 'phone' ? `tel:${s.replace(/[^\d+]/g, '')}` : /^https?:\/\//i.test(s) ? s : `https://${s}`
      const href = ctx.safeUrl(raw, 'link')
      return href ? `<a class="me-db-link"${ctx.attr('href', href)}>${ctx.escape(s)}</a>` : ctx.escape(s)
    }
    default: {
      const text = displayText(prop, v, { locale, personName: id => db.people?.[id], rowTitle: id => db.rowTitles?.[id] })
      return prop.type === 'number' ? `<span class="me-db-value is-number">${ctx.escape(text)}</span>` : ctx.escape(text)
    }
  }
}

/**
 * A read-only HTML table of a database view (any view type renders as its table of rows). With `rowHref`, each
 * row's title (the `title` property, whichever column it is) links to the row; without a title column, a leading
 * cell holds the link.
 */
export function renderStaticDatabase(
  db: StaticDatabase, viewId: string | null | undefined, ctx: RenderContext, m: DatabaseMessages,
  rowHref?: (rowId: string) => string | null,
): string {
  const views = [...db.views].sort(byPosition)
  const view = views.find(v => v.id === viewId) ?? blockViews(views)[0]
  const props = visibleProps(view, db.props)
  const locale = ctx.locale
  const title = db.meta?.title?.trim() || m.untitled
  const icon = iconHtml(db.meta?.icon_image || db.meta?.icon, ctx, 'me-db-icon')
  // The row link goes on the `title` property (plain text, so no nested <a>). Without one in view, a small
  // leading cell carries the link instead of wrapping another column (which may hold links of its own).
  const titleProp = props.find(p => p.type === 'title')
  const hrefOf = (r: Row) => (rowHref ? ctx.safeUrl(rowHref(r.id), 'link') : null)
  const linkCol = !!rowHref && !titleProp
  const head = (linkCol ? `<th scope="col" class="me-db-row-open"${ctx.attr('aria-label', m.open)}></th>` : '')
    + props.map(p => `<th scope="col"${ctx.attr('data-prop', p.id)}>${ctx.escape(p.name)}</th>`).join('')
  const cell = (r: Row, p: Prop, first: boolean) => {
    let content = cellHtml(p, r, ctx, db, locale)
    if (p === titleProp) {
      content ||= `<span class="me-db-muted">${ctx.escape(m.untitled)}</span>`
      const rowIcon = pageIcon(view, r)
      if (rowIcon) content = `${iconHtml(rowIcon, ctx, 'me-db-row-icon')}${content}`
      const href = hrefOf(r)
      if (href) content = `<a class="me-db-row-link"${ctx.attr('href', href)}>${content}</a>`
    }
    return first ? `<th scope="row">${content}</th>` : `<td${ctx.attr('data-type', p.type)}>${content}</td>`
  }
  const openCell = (r: Row) => {
    const href = hrefOf(r)
    return `<td class="me-db-row-open">${href ? `<a class="me-db-row-link"${ctx.attr('href', href)}${ctx.attr('aria-label', m.open)}>${ctx.icon('fileText')}</a>` : ''}</td>`
  }
  const body = db.rows.map(r => `<tr${ctx.attr('data-row-id', r.id)}>${linkCol ? openCell(r) : ''}${props.map((p, i) => cell(r, p, i === 0)).join('')}</tr>`).join('')
  const total = db.total ?? db.rows.length
  const more = total > db.rows.length ? `<p class="me-db-static-more">+${total - db.rows.length} ${ctx.escape(m.more)}</p>` : ''
  const tabs = view ? `<div class="me-db-static-view">${ctx.escape(view.name || m.viewTypes[view.type])}</div>` : ''
  const empty = db.rows.length ? '' : `<p class="me-db-static-more">${ctx.escape(m.noData)}</p>`
  const header = view?.config.show_title === false ? '' : `<div class="me-db-header">${icon}<span class="me-db-static-title">${ctx.escape(title)}</span></div>`
  return `${header}${tabs}`
    + `<div class="me-db-static-scroll"><table class="me-db-static-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${empty}${more}`
}

/**
 * Static HTML for `databaseView` (used by `renderHTML` from `@toantranmei/editor/render`). Data comes from the
 * render option `data.databases[databaseId]` (`StaticDatabase`); a full-page database (`inline: false`) renders as a
 * link row through `resolveLink(databaseId)`.
 */
export function databaseRenderers(options: Partial<RenderOptions> = {}): BlockRenderers {
  const databaseView: NodeRenderer = (node, ctx) => {
    const m = databaseMessages(ctx.locale, options.messages)
    const id = typeof node.attrs?.databaseId === 'string' ? node.attrs.databaseId : null
    const all = ctx.options.data?.databases as Record<string, StaticDatabase | null | undefined> | undefined
    const db = id ? all?.[id] : null
    const listed = Array.isArray(node.attrs?.views) ? (node.attrs.views as unknown[]).filter((v): v is string => typeof v === 'string') : null
    const viewId = typeof node.attrs?.viewId === 'string' ? node.attrs.viewId : (db && listed?.length ? blockViews(db.views, listed)[0]?.id ?? null : null)
    const open = `<div class="me-db-node is-static${node.attrs?.inline === false ? ' is-link' : ''}" data-type="database-view"${ctx.attr('data-database-id', id)}${ctx.attr('data-view-id', viewId)}${ctx.blockAttrs(node)}>`
    if (node.attrs?.inline === false) {
      const link = id && ctx.options.resolveLink ? ctx.options.resolveLink(id) : null
      const title = link?.title?.trim() || db?.meta?.title?.trim() || m.untitled
      const href = link ? ctx.safeUrl(link.href, 'link') : null
      const icon = link?.icon || db?.meta?.icon_image || db?.meta?.icon
      const row = `${iconHtml(icon, ctx, 'me-db-link-icon') || `<span class="me-db-link-icon" aria-hidden="true">${ctx.icon('fileText')}</span>`}<span class="me-db-link-title">${ctx.escape(title)}</span>`
      return `${open}${href ? `<a class="me-db-link-row"${ctx.attr('href', href)}>${row}</a>` : `<span class="me-db-link-row">${row}</span>`}</div>`
    }
    if (!db) return `${open}<div class="me-db-empty is-missing">${ctx.escape(m.notFound)}</div></div>`
    const rowHref = options.rowHref && id ? (rowId: string) => options.rowHref!(id, rowId) : undefined
    return `${open}<div class="me-db">${renderStaticDatabase(db, viewId, ctx, m, rowHref)}</div></div>`
  }
  return { nodes: { databaseView } }
}

/**
 * Render-only stand-in for `databaseBlock`, for servers that don't load the Vue code:
 * `renderHTML(doc, { blocks: [databaseBlockRender], data: { databases } })`.
 */
export const databaseBlockRender: RenderBlock = { name: 'database', render: databaseRenderers() }

/**
 * `databaseBlockRender` with options, e.g. links from each row to its own page:
 * `renderHTML(doc, { blocks: [databaseBlockRenderWith({ rowHref: (db, row) => `/notes/p/${slug}/${row}` })] })`.
 */
export function databaseBlockRenderWith(options: Partial<RenderOptions>): RenderBlock {
  return { name: 'database', render: databaseRenderers(options) }
}

export type { RenderOptions as DatabaseRenderOptions }
