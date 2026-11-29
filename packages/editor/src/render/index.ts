/**
 * `@toantranmei/editor/render`: editor JSON → static HTML, on the server or in the browser.
 *
 * No DOM, no Vue, no ProseMirror schema: a single pass over the JSON that emits the same
 * markup and `me-*` classes as the editor's node views, so `@toantranmei/editor/style.css`
 * styles it like a read-only editor. Every text and attribute is escaped, URLs are
 * allow-listed (see `safeUrl`), embeds and HTML blocks are sandboxed iframes.
 */
import type { JSONContent } from '@tiptap/core'
import { resolveMessages, type LocaleName } from '../locale'
import { builtinMarks, builtinNodes, collectHeadings, type HeadingEntry } from './nodes'
import { DEFAULT_EMBED_HOSTS, type EmbedResolution } from '../extensions/embed-url'
import type { BreadcrumbItem } from '../extensions/breadcrumb'
import { attr, escapeHtml, safeUrl } from './html'
import { icon } from './icons'
import type { JSONMark, KatexLike, MarkRenderer, NodeRenderer, RenderContext, RenderOptions } from './types'

export type {
  BlockRenderers, JSONMark, KatexLike, MarkRenderer, MentionTarget, NodeRenderer, RenderBlock, RenderContext,
  RenderOptions, ResolvedLink, UrlKind,
} from './types'
export { attr, escapeHtml, iconImageSrc, safeUrl } from './html'
export { highlightCode } from './highlight'
export {
  DEFAULT_EMBED_HOSTS, EMBED_SANDBOX, embedFrameSources, embedHostAllowed, resolvedFrame, storedResolution, toEmbedUrl, type EmbedResolution, type StoredEmbed,
} from '../extensions/embed-url'
export { BUTTON_ACTION_TYPES, validButtonActions, type ButtonAction, type ButtonActionType, type ButtonActionValue } from '../extensions/button-actions'
export { hydrateMermaid, type HydrateMermaidOptions } from './mermaid'
export { upgradeEmbeds, type UpgradeEmbedsOptions } from './upgrade-embeds'
import { baseTokensCss, LAYER, overridesCss, safePairs } from '../theme/css'
import { cssVar, declarations, flatten, type TokenTree } from '../theme/define'
import { semanticDark, type ThemeTokens } from '../theme/tokens'

export { baseTokensCss, overridesCss }

/** Per-render state shared by the built-in renderers. */
export interface RenderState {
  headings: HeadingEntry[]
  anchorOf: WeakMap<JSONContent, string>
  katex: KatexLike | null
  htmlOptions: { network: boolean | string[], defaultHeight: number }
  /** Hosts embeds may frame (the `embed` block's `hosts` option). */
  embedHosts: readonly string[]
  /** What embeds of other hosts show, by their `src` (the `embed` block's `resolved` option); others are cards. */
  embedResolved: Readonly<Record<string, EmbedResolution>>
  /** The page path for breadcrumbs (the `breadcrumb` block's `path` option). */
  breadcrumb: (() => BreadcrumbItem[]) | null
}

const BLOCK_COLOR = /^[a-z]+$/

/**
 * Renders editor JSON (`editor.getJSON()`, or ProseMirror JSON from the server) to HTML.
 * Synchronous and DOM-free; pass `katex` to render equations (or use `renderHTMLAsync`).
 *
 * @example
 * import { renderHTML } from '@toantranmei/editor/render'
 * const html = renderHTML(doc, { locale: 'vi', blocks: [pageBlockRender], resolveLink: id => ({ href: `/p/${id}`, title }) })
 */
export function renderHTML(doc: JSONContent | null | undefined, options: RenderOptions = {}): string {
  const locale: LocaleName = options.locale ?? 'vi'
  const blocks = options.blocks ?? []
  const messages = resolveMessages(locale, ...blocks.map(b => (b as { messages?: Record<string, any> }).messages?.[locale]), options.messages)

  const nodes: Record<string, NodeRenderer> = { ...builtinNodes }
  const marks: Record<string, MarkRenderer> = { ...builtinMarks }
  for (const b of blocks) {
    Object.assign(nodes, b.render?.nodes)
    Object.assign(marks, b.render?.marks)
  }
  const htmlBlock = blocks.find(b => b.name === 'html')?.options ?? {}
  const embedBlock = blocks.find(b => b.name === 'embed')?.options ?? {}
  const breadcrumbBlock = blocks.find(b => b.name === 'breadcrumb')?.options ?? {}
  const { headings, anchorOf } = collectHeadings(doc)
  const state: RenderState = {
    headings,
    anchorOf,
    katex: options.katex ?? null,
    htmlOptions: { network: htmlBlock.network ?? false, defaultHeight: htmlBlock.defaultHeight ?? 400 },
    embedHosts: Array.isArray(embedBlock.hosts) ? embedBlock.hosts : DEFAULT_EMBED_HOSTS,
    embedResolved: embedBlock.resolved && typeof embedBlock.resolved === 'object' ? embedBlock.resolved : {},
    breadcrumb: typeof breadcrumbBlock.path === 'function' ? breadcrumbBlock.path : null,
  }

  const renderInline = (node: JSONContent): string => {
    let out = escapeHtml(node.text ?? '')
    const list = (node.marks ?? []) as JSONMark[]
    for (let i = list.length - 1; i >= 0; i--) {
      const mark = list[i]!
      const fn = marks[mark.type]
      out = fn ? fn(mark, out, ctx) : out
    }
    return out
  }

  const render = (node: JSONContent): string => {
    if (!node || typeof node !== 'object') return ''
    if (node.type === 'text') return renderInline(node)
    const fn = node.type ? nodes[node.type] : undefined
    if (fn) return fn(node, ctx)
    // Unknown type: keep its content visible, drop the wrapper's semantics.
    return node.content?.length ? `<div${attr('data-type', node.type)}${blockAttrs(node)}>${children(node)}</div>` : ''
  }

  const children = (node: JSONContent): string => {
    const list = node.content
    if (!list?.length) return ''
    let out = ''
    for (const child of list) out += render(child)
    return out
  }

  const blockAttrs = (node: JSONContent): string => {
    const a = node.attrs
    if (!a) return ''
    let out = attr('data-id', a.id)
    if (typeof a.blockColor === 'string' && BLOCK_COLOR.test(a.blockColor)) out += ` data-text-color="${a.blockColor}"`
    if (typeof a.blockBg === 'string' && BLOCK_COLOR.test(a.blockBg)) out += ` data-bg-color="${a.blockBg}"`
    return out
  }

  const text = (node: JSONContent): string => {
    if (node.type === 'text') return node.text ?? ''
    if (node.type === 'hardBreak') return '\n'
    return (node.content ?? []).map(text).join('')
  }

  const ctx: RenderContext & { state: RenderState } = {
    locale,
    messages,
    options,
    children,
    render,
    blockAttrs,
    escape: escapeHtml,
    attr,
    safeUrl,
    text,
    icon: name => icon(name),
    state,
  }

  const body = doc ? render(doc.type ? doc : { type: 'doc', content: [] }) : ''
  if (options.wrap === false) return body
  const theme = options.theme === 'light' ? ' me-light' : options.theme === 'dark' ? ' me-dark' : ''
  const extra = options.className ? ` ${escapeHtml(options.className)}` : ''
  return `<div class="me-scope me-root me-render${theme}${extra}"><div class="me-content">${body}</div></div>`
}

/** True when the document contains equations (math blocks or inline math). */
export function hasMath(doc: JSONContent | null | undefined): boolean {
  if (!doc) return false
  if (doc.type === 'mathBlock' || doc.type === 'mathInline') return true
  return doc.content?.some(hasMath) ?? false
}

let katexPromise: Promise<KatexLike | null> | null = null

/**
 * Like `renderHTML`, but loads KaTeX (optional peer `katex`) when the document has math
 * and `options.katex` isn't given. Falls back to TeX source if KaTeX isn't installed.
 */
export async function renderHTMLAsync(doc: JSONContent | null | undefined, options: RenderOptions = {}): Promise<string> {
  if (options.katex === undefined && hasMath(doc)) {
    katexPromise ??= import('katex').then(m => (m.default ?? m) as KatexLike).catch(() => null)
    return renderHTML(doc, { ...options, katex: await katexPromise })
  }
  return renderHTML(doc, options)
}

/** Light / dark token overrides for a server-rendered page that follows the OS colour scheme. */
export interface RenderTokensOptions {
  /**
   * Overrides for every mode (light, and dark unless `dark` overrides them): a token tree like `<MeiEditor :tokens>`
   * (`{ color: { text: '#222' } }`) or a flat map (`{ 'color.text': '#222' }`, `{ '--me-color-text': '#222' }`).
   */
  light?: ThemeTokens | Record<string, string>
  /** Overrides for dark mode (same shapes), applied under `prefers-color-scheme: dark` and `html.dark` / `.me-dark`. */
  dark?: ThemeTokens['dark'] | Record<string, string>
}

/** The `{ light, dark }` form needs `light` (`{ light: {} }` for defaults only): `{ dark }` alone stays the overrides
 * form (`ThemeTokens` with its `dark` part), as before 0.4, with no OS dark mode. */
const isSchemeOptions = (o: object): o is RenderTokensOptions => {
  const keys = Object.keys(o)
  return keys.includes('light') && keys.every(k => k === 'light' || k === 'dark')
}

/** `[cssVar, value]` pairs of a token tree or flat map (`components` are not prefixed, like `overridesCss`). */
function tokenPairs(tokens: object | undefined): [string, string][] {
  const out: [string, string][] = []
  for (const [key, value] of Object.entries(tokens ?? {})) {
    if (key === 'dark') continue
    if (typeof value === 'string') out.push([key.startsWith('--') ? key : cssVar(key), value])
    else if (value && typeof value === 'object') out.push(...flatten(value as TokenTree, key === 'components' ? '' : key))
  }
  return safePairs(out)
}

/** Default dark tokens + `dark` overrides under `prefers-color-scheme: dark` (unless the editor is forced light). */
function schemeCss({ light, dark }: RenderTokensOptions): string {
  const scope = '.me-scope'
  const lightPairs = tokenPairs(light)
  // A token tree's own `dark` part counts too (`{ light: notesTokens }` with `notesTokens.dark`).
  const own = (light as { dark?: unknown } | undefined)?.dark
  const darkPairs = [...tokenPairs(own && typeof own === 'object' ? own : undefined), ...tokenPairs(dark)]
  const defaults = declarations(flatten(semanticDark as unknown as TokenTree))
  return [
    `@media (prefers-color-scheme: dark){@layer ${LAYER}{:where(${scope}:not(.me-light)){${defaults}}}}`,
    lightPairs.length ? `${scope}{${declarations(lightPairs)}}` : '',
    darkPairs.length
      ? [
          `html.dark ${scope}:not(.me-light),${scope}.me-dark{${declarations(darkPairs)}}`,
          `@media (prefers-color-scheme: dark){${scope}:not(.me-light){${declarations(darkPairs)}}}`,
        ].join('\n')
      : '',
  ].filter(Boolean).join('\n')
}

/**
 * `<style id="mei-editor-tokens">` with the editor's default design tokens (light + dark).
 * The editor injects them at runtime; server-rendered pages put this in `<head>` (next to
 * `style.css`). A `<MeiEditor>` mounted later on the page reuses it instead of adding another.
 *
 * - `renderTokensStyle(overrides)`: token overrides (`ThemeTokens`), unlayered, for `.me-scope`; dark follows
 *   `html.dark` / `.me-dark` (like the editor).
 * - `renderTokensStyle({ light, dark })` (`light` required, may be `{}`): the page also follows the OS,
 *   `@media (prefers-color-scheme: dark)` switches to the default dark tokens plus `dark` (published pages without a
 *   theme toggle). `{ dark }` alone is the overrides form above.
 */
export function renderTokensStyle(options?: ThemeTokens | RenderTokensOptions): string {
  const extra = options && isSchemeOptions(options) ? schemeCss(options) : overridesCss(options as ThemeTokens | undefined)
  const css = [baseTokensCss(), extra].filter(Boolean).join('\n').replace(/<\/style/gi, '<\\/style')
  return `<style id="mei-editor-tokens">${css}</style>`
}
