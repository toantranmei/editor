import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { columnStyle } from './column-tracks'

/** Pixels on each side of the gap between two columns that grab it. */
const GRAB = 6
/** Narrowest a column may get while resizing, as a share of the row. */
export const MIN_RATIO = 0.1

export const columnResizeKey = new PluginKey<ResizeState>('columnResize')

/** While dragging: the columns block and the ratios to show (decorations, written to the doc on release). */
interface ResizeState { pos: number, ratios: number[] }

interface Gap {
  /** The columns block's position. */
  pos: number
  /** The block's node. */
  node: PMNode
  /** Index of the column left of the gap. */
  index: number
  /** Widths of every column, in px. */
  widths: number[]
  /** Where the line goes (viewport coordinates). */
  x: number
  top: number
  height: number
}

/**
 * New widths (shares of the row) after moving the gap right of column `index` by `dx` px: only the two columns around
 * the gap change, and neither gets narrower than `MIN_RATIO` of the row.
 */
export function resizedRatios(widths: readonly number[], index: number, dx: number): number[] {
  const total = widths.reduce((a, b) => a + b, 0)
  if (total <= 0 || index < 0 || index >= widths.length - 1) return widths.map(() => 1 / Math.max(1, widths.length))
  const min = total * MIN_RATIO
  const pair = widths[index]! + widths[index + 1]!
  const left = Math.min(Math.max(widths[index]! + dx, min), pair - min)
  const next = [...widths]
  next[index] = left
  next[index + 1] = pair - left
  return next.map(w => Math.round((w / total) * 10000) / 10000)
}

/** The gap between two side-by-side columns under the pointer, if any. */
function gapAt(view: EditorView, x: number, y: number): Gap | null {
  const target = document.elementFromPoint(x, y)
  const row = target instanceof Element ? target.closest('.me-columns') : null
  if (!row || !view.dom.contains(row)) return null
  const cols = Array.from(row.children).filter((c): c is HTMLElement => c instanceof HTMLElement && c.classList.contains('me-column'))
  if (cols.length < 2) return null
  const rects = cols.map(c => c.getBoundingClientRect())
  const box = row.getBoundingClientRect()
  for (let i = 0; i < rects.length - 1; i++) {
    const a = rects[i]!
    const b = rects[i + 1]!
    // Stacked columns (narrow editor) have no gap to drag.
    if (b.left < a.right) return null
    if (x < a.right - GRAB || x > b.left + GRAB) continue
    let pos: number
    try {
      pos = view.posAtDOM(cols[0]!, 0)
    }
    catch {
      return null
    }
    const $pos = view.state.doc.resolve(pos)
    for (let d = $pos.depth; d > 0; d--) {
      const node = $pos.node(d)
      if (node.type.name !== 'columns') continue
      if (node.childCount !== cols.length) return null
      return { pos: $pos.before(d), node, index: i, widths: rects.map(r => r.width), x: (a.right + b.left) / 2, top: box.top, height: box.height }
    }
    return null
  }
  return null
}

/**
 * Drag the gap between two columns to change their widths (Notion). The widths are kept as each column's
 * `widthRatio`; while dragging the row is redrawn through a decoration, and one transaction writes the result on
 * release (one undo step, one collaborative update).
 */
export const ColumnResize = Extension.create({
  name: 'columnResize',

  addProseMirrorPlugins() {
    const editor = this.editor
    let line: HTMLDivElement | null = null
    const showLine = (gap: Gap | null, active = false) => {
      if (!gap) {
        line?.remove()
        line = null
        document.body.classList.remove('me-col-resize-cursor')
        return
      }
      if (!line) {
        line = document.createElement('div')
        // Lives in <body>, so copy the editor's theme scope (mode class + overrides id), like the drop indicator.
        const scope = editor.storage.meiConfig?.scope
        line.className = [...(scope?.class ?? ['me-scope']), 'me-col-resize-line'].join(' ')
        if (scope?.['data-me-id']) line.dataset.meId = scope['data-me-id']
        document.body.append(line)
      }
      line.classList.toggle('is-active', active)
      line.style.left = `${gap.x}px`
      line.style.top = `${gap.top}px`
      line.style.height = `${gap.height}px`
      document.body.classList.add('me-col-resize-cursor')
    }

    return [
      new Plugin<ResizeState | null>({
        key: columnResizeKey,
        state: {
          init: () => null,
          apply: (tr, prev) => {
            const meta = tr.getMeta(columnResizeKey) as ResizeState | null | undefined
            if (meta !== undefined) return meta
            return prev && tr.docChanged ? { ...prev, pos: tr.mapping.map(prev.pos) } : prev
          },
        },
        props: {
          decorations(state) {
            const s = columnResizeKey.getState(state)
            const node = s && state.doc.nodeAt(s.pos)
            if (!s || !node || node.type.name !== 'columns') return null
            const decorations: Decoration[] = []
            let offset = s.pos + 1
            node.forEach((child, _, i) => {
              const style = columnStyle(s.ratios[i] ?? null)
              if (style) decorations.push(Decoration.node(offset, offset + child.nodeSize, { style }))
              offset += child.nodeSize
            })
            return DecorationSet.create(state.doc, decorations)
          },
          handleDOMEvents: {
            mousemove(view, event) {
              if (event.buttons || !view.editable || columnResizeKey.getState(view.state)) return false
              showLine(gapAt(view, event.clientX, event.clientY))
              return false
            },
            mouseleave() {
              if (!line?.classList.contains('is-active')) showLine(null)
              return false
            },
            mousedown(view, event) {
              if (event.button !== 0 || !view.editable) return false
              const gap = gapAt(view, event.clientX, event.clientY)
              if (!gap) return false
              event.preventDefault()
              const startX = event.clientX
              let ratios = gap.widths.map(w => w / gap.widths.reduce((a, b) => a + b, 0))
              showLine(gap, true)
              const onMove = (e: MouseEvent) => {
                ratios = resizedRatios(gap.widths, gap.index, e.clientX - startX)
                const left = gap.widths.slice(0, gap.index + 1).reduce((a, b) => a + b, 0)
                const total = gap.widths.reduce((a, b) => a + b, 0)
                const shift = ratios.slice(0, gap.index + 1).reduce((a, b) => a + b, 0) * total - left
                showLine({ ...gap, x: gap.x + shift }, true)
                view.dispatch(view.state.tr.setMeta(columnResizeKey, { pos: gap.pos, ratios }).setMeta('addToHistory', false))
              }
              const onUp = (e: MouseEvent) => {
                document.removeEventListener('mousemove', onMove, true)
                document.removeEventListener('mouseup', onUp, true)
                showLine(null)
                const s = columnResizeKey.getState(view.state)
                const tr = view.state.tr.setMeta(columnResizeKey, null)
                const node = s && tr.doc.nodeAt(s.pos)
                if (s && node?.type.name === 'columns' && Math.abs(e.clientX - startX) > 1) {
                  let offset = s.pos + 1
                  node.forEach((child, _, i) => {
                    tr.setNodeMarkup(offset, undefined, { ...child.attrs, widthRatio: ratios[i] ?? null })
                    offset += child.nodeSize
                  })
                }
                view.dispatch(tr)
                // Keys go back to the editor, so ⌘Z undoes the resize at once.
                view.focus()
              }
              document.addEventListener('mousemove', onMove, true)
              document.addEventListener('mouseup', onUp, true)
              return true
            },
          },
        },
        view: () => ({ destroy: () => showLine(null) }),
      }),
    ]
  },
})
