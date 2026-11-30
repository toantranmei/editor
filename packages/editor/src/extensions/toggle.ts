import type { NodeViewRenderer, NodeViewRendererProps } from '@tiptap/core'
import { Details, DetailsContent, DetailsSummary } from '@tiptap/extension-details'

/**
 * Wraps Tiptap's details node view (toggles and toggle headings):
 *
 * - Tiptap's node view doesn't re-render attributes on update; keep level and block colors in sync so changing
 *   them shows without a reload.
 * - Upstream also opens a toggle created open with a deferred *flip* (`setTimeout(() => toggleDetailsContent())`).
 *   If update() runs before that timer (any transaction touching the toggle right after it renders, e.g. typing
 *   inside a nested toggle), update() opens it and the timer closes it again: an open toggle shows closed although
 *   the document says `open: true`. So until that timer has fired we only remember the latest node, then settle the
 *   DOM on its `open` attribute (set, not flip). Remove once upstream sets the value instead of toggling (it still
 *   flips in @tiptap/extension-details 3.32.0 through 3.32.2). Covered by test/toggle.test.ts.
 * - Upstream's arrow sets the node's attributes to `{ open }` only, which drops every other attribute (`level`,
 *   `id`, colors). The click is handled here instead, keeping them (test/notion-blocks.test.ts).
 */
export function toggleNodeView(parent: NodeViewRenderer): NodeViewRenderer {
  return (props: NodeViewRendererProps) => {
    const view = parent(props)
    type PMNode = typeof props.node
    const upstreamUpdate = view.update?.bind(view) as ((node: PMNode, ...rest: any[]) => boolean) | undefined
    let latest = props.node
    let openPending = Boolean(props.node.attrs.open) && !!upstreamUpdate
    if (openPending) {
      // Queued after upstream's timer (same delay, FIFO), so it runs right after the flip.
      setTimeout(() => {
        openPending = false
        upstreamUpdate?.(latest)
      })
    }
    const dom = view.dom as HTMLElement
    const sync = (attrs: Record<string, any>) => {
      for (const [data, value] of [['data-level', attrs.level], ['data-text-color', attrs.blockColor], ['data-bg-color', attrs.blockBg]]) {
        if (value) dom.setAttribute(data, String(value))
        else dom.removeAttribute(data)
      }
    }
    sync(props.node.attrs)

    const arrow = dom.querySelector<HTMLElement>(':scope > button')
    let shownOpen = Boolean(props.node.attrs.open)
    // Capture on the wrapper runs before the arrow's own (upstream) listener, which never sees the click.
    dom.addEventListener('click', (event) => {
      if (!arrow || !(event.target instanceof Node) || !arrow.contains(event.target)) return
      event.stopPropagation()
      event.preventDefault()
      const { editor } = props
      const pos = typeof props.getPos === 'function' ? props.getPos() : undefined
      const current = typeof pos === 'number' ? editor.state.doc.nodeAt(pos) : null
      if (!current || current.type !== props.node.type) return
      if (!editor.isEditable) {
        // Read-only: fold on screen only (the document stays as it is).
        shownOpen = !shownOpen
        upstreamUpdate?.(current.type.create({ ...current.attrs, open: shownOpen }, current.content, current.marks))
        return
      }
      const { from, to } = editor.state.selection
      editor.chain().command(({ tr }) => {
        tr.setNodeMarkup(pos!, undefined, { ...current.attrs, open: !current.attrs.open })
        return true
      }).setTextSelection({ from, to }).focus(undefined, { scrollIntoView: false }).run()
    }, true)

    return Object.assign(view, {
      update: (node: PMNode, ...rest: any[]) => {
        const ok = upstreamUpdate && !openPending ? upstreamUpdate(node, ...rest) : node.type === props.node.type
        if (ok && openPending) latest = node
        if (ok) {
          shownOpen = Boolean(node.attrs.open)
          sync(node.attrs)
        }
        return ok
      },
    })
  }
}

/**
 * Toggle (collapsible) block. `level` is how toggle headings were stored before the `toggleHeading` node: such
 * documents still load and render as headings.
 */
export const ToggleDetails = Details.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      level: {
        default: null,
        parseHTML: el => Number(el.getAttribute('data-level')) || null,
        renderHTML: attrs => (attrs.level ? { 'data-level': attrs.level } : {}),
      },
    }
  },

  addNodeView() {
    const parent = this.parent?.()
    return parent ? toggleNodeView(parent) : null
  },
}).configure({ persist: true, HTMLAttributes: { class: 'me-toggle' } })

export const toggleExtensions = [ToggleDetails, DetailsSummary, DetailsContent]
