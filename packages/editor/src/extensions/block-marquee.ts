import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { NodeRangeSelection } from '@tiptap/extension-node-range'
import type { EditorView } from '@tiptap/pm/view'
import { type BlockRange, selectBlocks } from '../block-ops'

/** Pixels the pointer must travel before a press on the background becomes a selection box. */
const START_DISTANCE = 4
const SCROLL_ZONE = 64 // px from the viewport edge that starts auto-scroll
const SCROLL_SPEED = 18 // max px per frame

export const blockMarqueeKey = new PluginKey('blockMarquee')

/** Top and bottom of a top-level block, in px from the top of the editor (scroll-independent). */
export interface BlockBand { from: number, to: number, top: number, bottom: number }

/**
 * The top-level blocks a selection box between `y1` and `y2` (px from the editor's top) touches, as one range;
 * null when it touches none.
 */
export function bandsInBox(bands: readonly BlockBand[], y1: number, y2: number): BlockRange | null {
  const top = Math.min(y1, y2)
  const bottom = Math.max(y1, y2)
  const hit = bands.filter(b => b.bottom > top && b.top < bottom)
  if (!hit.length) return null
  return { from: hit[0]!.from, to: hit.at(-1)!.to, depth: 0 }
}

function bandsOf(view: EditorView): BlockBand[] {
  const origin = view.dom.getBoundingClientRect().top
  const bands: BlockBand[] = []
  view.state.doc.forEach((node, offset) => {
    const dom = view.nodeDOM(offset)
    if (!(dom instanceof HTMLElement)) return
    const r = dom.getBoundingClientRect()
    if (!r.height) return
    bands.push({ from: offset, to: offset + node.nodeSize, top: r.top - origin, bottom: r.bottom - origin })
  })
  return bands
}

/**
 * Of the editors inside `background` (not nested in another), the one a press at `x, y` belongs to: the one whose
 * rows contain `y` and nearest to `x` (several editors can share a background, e.g. side by side).
 */
function nearestEditor(background: HTMLElement, x: number, y: number): Element | null {
  let best: Element | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const root of Array.from(background.querySelectorAll('.ProseMirror'))) {
    if (root.parentElement?.closest('.ProseMirror')) continue
    const r = root.getBoundingClientRect()
    if (!r.height || y < r.top) continue
    const distance = (x < r.left ? r.left - x : x > r.right ? x - r.right : 0) + (y > r.bottom ? y - r.bottom : 0)
    if (distance < bestDistance) {
      best = root
      bestDistance = distance
    }
  }
  return best
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p)
    if (/(auto|scroll|overlay)/.test(s.overflowY) && p.scrollHeight > p.clientHeight) return p
  }
  return null
}

/**
 * Notion's selection box: press on the page's empty background (beside or below the text, outside any block) and
 * drag; every top-level block the box crosses is selected as blocks (⌘C/⌘X, Backspace, the ⋮⋮ menu work on them).
 * "Background" is an element that contains the editor without being part of it, so the host decides how far the page
 * reaches; controls (buttons, links, inputs) never start a box.
 */
export const BlockMarquee = Extension.create({
  name: 'blockMarquee',

  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin({
        key: blockMarqueeKey,
        view: (view) => {
          let box: HTMLDivElement | null = null
          let frame = 0

          const onDown = (event: MouseEvent) => {
            if (event.button !== 0 || event.shiftKey || !view.editable) return
            const target = event.target
            if (!(target instanceof HTMLElement) || target === view.dom || !target.contains(view.dom)) return
            if (target.closest('button, a, input, textarea, select, [contenteditable="true"], [role="button"]')) return
            // A press on the background's own scrollbar scrolls.
            if (event.offsetX > target.clientWidth || event.offsetY > target.clientHeight) return
            const editorBox = view.dom.getBoundingClientRect()
            // Only beside the editor or below it, not above its first line (the title, the page header).
            if (event.clientY < editorBox.top) return
            if (nearestEditor(target, event.clientX, event.clientY) !== view.dom) return

            const startY = event.clientY - editorBox.top
            const startX = event.clientX
            let pointer = { x: event.clientX, y: event.clientY }
            let active = false
            const scroller = scrollParent(view.dom)

            const draw = () => {
              const origin = view.dom.getBoundingClientRect().top
              const y1 = startY + origin
              const top = Math.min(y1, pointer.y)
              const left = Math.min(startX, pointer.x)
              if (!box) {
                box = document.createElement('div')
                // Lives in <body>, so copy the editor's theme scope (like the drop indicator).
                const scope = editor.storage.meiConfig?.scope
                box.className = [...(scope?.class ?? ['me-scope']), 'me-marquee'].join(' ')
                if (scope?.['data-me-id']) box.dataset.meId = scope['data-me-id']
                document.body.append(box)
              }
              Object.assign(box.style, {
                left: `${left}px`,
                top: `${top}px`,
                width: `${Math.abs(pointer.x - startX)}px`,
                height: `${Math.abs(pointer.y - y1)}px`,
              })
              const range = bandsInBox(bandsOf(view), startY, pointer.y - origin)
              if (range) selectBlocks(editor, range)
            }

            const autoScroll = () => {
              frame = 0
              if (!active) return
              const h = window.innerHeight
              const dy = pointer.y < SCROLL_ZONE
                ? -Math.ceil(((SCROLL_ZONE - pointer.y) / SCROLL_ZONE) * SCROLL_SPEED)
                : pointer.y > h - SCROLL_ZONE
                  ? Math.ceil(((pointer.y - (h - SCROLL_ZONE)) / SCROLL_ZONE) * SCROLL_SPEED)
                  : 0
              if (dy) {
                if (scroller) scroller.scrollTop += dy
                else window.scrollBy(0, dy)
                draw()
              }
              frame = requestAnimationFrame(autoScroll)
            }

            const onMove = (e: MouseEvent) => {
              pointer = { x: e.clientX, y: e.clientY }
              if (!active) {
                if (Math.hypot(e.clientX - startX, e.clientY - event.clientY) < START_DISTANCE) return
                active = true
                window.getSelection()?.removeAllRanges()
                frame = requestAnimationFrame(autoScroll)
              }
              e.preventDefault()
              draw()
            }
            const onUp = () => {
              document.removeEventListener('mousemove', onMove, true)
              document.removeEventListener('mouseup', onUp, true)
              cancelAnimationFrame(frame)
              frame = 0
              box?.remove()
              box = null
              // The selected blocks take the keys (⌘C, Backspace, arrows).
              if (active && editor.state.selection instanceof NodeRangeSelection) view.focus()
              document.removeEventListener('selectstart', noSelect, true)
            }
            // Keeps the browser from starting a text selection across the page while the box may be drawn (the press
            // itself is left alone: focus moves as usual).
            const noSelect = (e: Event) => e.preventDefault()
            document.addEventListener('selectstart', noSelect, true)
            document.addEventListener('mousemove', onMove, true)
            document.addEventListener('mouseup', onUp, true)
          }

          document.addEventListener('mousedown', onDown)
          return {
            destroy: () => {
              document.removeEventListener('mousedown', onDown)
              cancelAnimationFrame(frame)
              box?.remove()
            },
          }
        },
      }),
    ]
  },
})
