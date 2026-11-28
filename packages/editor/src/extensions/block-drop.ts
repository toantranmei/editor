import { Extension, type JSONContent } from '@tiptap/core'
import type { Node as PMNode, Slice } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { dissolveEmptyColumn } from '../block-ops'

export interface BlockDropOptions {
  /** Node types whose direct children are "blocks" you can drop between. */
  containers: string[]
  /** Class of the drop indicator line. */
  indicatorClass: string
  /** Max columns when dropping beside a block. */
  maxColumns: number
}

/**
 * Dropping blocks onto a link to another page moves them into that page (Notion). Set by the block that links pages
 * (page-block) when the host can write into another page.
 */
export interface PageDrop {
  /** The page a block links to, or null when it is not a page link. */
  pageIdOf: (node: PMNode) => string | null
  /**
   * Appends `blocks` to the end of page `pageId`. True once they are there: only then are they removed here, so a
   * failed or refused write loses nothing.
   */
  drop: (pageId: string, blocks: JSONContent[]) => Promise<boolean>
  /** Blocks the host will not move (e.g. files stored with this page). Page links, databases, synced blocks and
   * uploads in progress never move. */
  movable?: (node: PMNode) => boolean
  /**
   * How a move ended once `drop` answered: 'moved' (removed here), 'kept' (the target has them but they were edited
   * here meanwhile, so they stay too), 'failed' (`drop` said no), 'detached' (the target has them but this editor
   * was closed meanwhile: the host removes `blocks` from this page's stored document).
   */
  settled?: (outcome: 'moved' | 'kept' | 'failed' | 'detached', blocks: JSONContent[]) => void
}

/** Never moved into another page by a drop: they belong to this page (child pages, databases, synced blocks). */
const PAGE_BOUND = /^(database|syncedBlock|pageLink)/

export interface BlockDropStorage {
  /** True while a block is being dragged from the drag handle. */
  active: boolean
  /** Moving blocks into a linked page; null: dropping on a page link only places blocks around it. */
  pageDrop: PageDrop | null
}

declare module '@tiptap/core' {
  interface Storage {
    blockDrop: BlockDropStorage
  }
}

interface Line { left: number, top: number, width: number, height?: number, vertical?: boolean, box?: boolean }

/** Where a dragged block lands. */
type DropTarget =
  /** Between blocks (or appended inside a list/toggle/callout when nested). */
  | { kind: 'insert', pos: number, line: Line }
  /** Beside a block: wraps it into two columns. */
  | { kind: 'wrap', blockPos: number, side: 'left' | 'right', line: Line }
  /** Beside a column: adds a new column. */
  | { kind: 'column', pos: number, line: Line }
  /** Onto a link to another page: moves the blocks into that page. */
  | { kind: 'page', pageId: string, line: Line }

// Interaction thresholds (behavior, not visuals).
const SIDE_ZONE = 48 // px from a block's right edge that means "make columns"
// Left edge: narrower, and only after a clear sideways move. Dragging straight down from
// the handle keeps the pointer near blocks' left edges, which must not create columns.
const LEFT_ZONE = 24
const LEFT_INTENT = 60 // px of horizontal travel from the drag start
const NEST_INDENT = 32 // px right of a block's left edge that means "nest inside"
const SCROLL_ZONE = 64 // px from the viewport edge that starts auto-scroll
const SCROLL_SPEED = 18 // max px per frame

/** Blocks that can take children at their end when you drop with an indent. */
const NESTABLE = ['bulletList', 'orderedList', 'taskList', 'details', 'callout']
/** Share of a page link's height, at its top and its bottom, that still means "before / after it" (not "into it"). */
const PAGE_EDGE = 0.25

export const blockDropKey = new PluginKey<Moving>('blockDrop')

interface MovingRange { from: number, to: number }
/** Blocks being moved into other pages, by move: their ranges, kept up to date until the target has them. */
type Moving = ReadonlyMap<number, MovingRange>
type MovingMeta = { start: number, range: MovingRange } | { end: number }

const rectOf = (view: EditorView, pos: number) => {
  const dom = view.nodeDOM(pos)
  return dom instanceof HTMLElement ? dom.getBoundingClientRect() : null
}

/** A block under (or nearest to) a point: its container, and whether the point is in the block's top half. */
export interface BlockAtPoint {
  container: PMNode
  /** -1 for the doc. */
  containerPos: number
  block: { node: PMNode, pos: number, rect: DOMRect }
  /** False when the point is below every block (`block` is then the last one). */
  hit: boolean
  before: boolean
}

/**
 * Geometry-only lookup (`posAtCoords` fails over node views, gaps and the gutter): the container under the point
 * (a column or the doc), then its child block at the point's height, or the last one.
 */
export function blockAtPoint(view: EditorView, x: number, y: number, containers: string[] = ['doc', 'column']): BlockAtPoint | null {
  const { doc } = view.state
  let container: PMNode = doc
  let containerPos = -1
  let start = 0
  doc.descendants((node, pos) => {
    if (containers.includes(node.type.name) && node.type.name !== 'doc') {
      const r = rectOf(view, pos)
      if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        container = node
        containerPos = pos
        start = pos + 1
      }
      return false
    }
    // Only walk into wrappers that hold containers (e.g. `columns`).
    return node.type.name === 'columns'
  })
  type Hit = BlockAtPoint['block']
  let hit = null as Hit | null
  let last = null as Hit | null
  container.forEach((child, offset) => {
    if (hit) return
    const pos = start + offset
    const rect = rectOf(view, pos)
    if (!rect) return
    if (y < rect.bottom) hit = { node: child, pos, rect }
    last = { node: child, pos, rect }
  })
  const block = hit ?? last
  if (!block) return null
  return { container, containerPos, block, hit: !!hit, before: !!hit && y < block.rect.top + block.rect.height / 2 }
}

/** Position between blocks nearest to a point (before / after the block at its height). */
export function blockGapAtPoint(view: EditorView, x: number, y: number, containers?: string[]): number | null {
  const at = blockAtPoint(view, x, y, containers)
  if (!at) return null
  return at.before ? at.block.pos : at.block.pos + at.block.node.nodeSize
}

/**
 * Notion-style drop for blocks dragged from the drag handle:
 * - between blocks (top level or in a column), never inside a list item by accident;
 * - beside a block (left/right edge) to create or extend columns;
 * - with an indent below a list/toggle/callout to nest inside it;
 * - auto-scrolls near the viewport edges.
 */
export const BlockDrop = Extension.create<BlockDropOptions, BlockDropStorage>({
  name: 'blockDrop',

  addOptions() {
    return { containers: ['doc', 'column'], indicatorClass: 'me-drop-indicator', maxColumns: 5 }
  },

  addStorage() {
    return { active: false, pageDrop: null }
  },

  addProseMirrorPlugins() {
    const { containers, indicatorClass, maxColumns } = this.options
    const storage = this.storage
    const editor = this.editor
    let indicator: HTMLElement | null = null

    const hide = () => {
      indicator?.remove()
      indicator = null
    }
    const show = (line: Line) => {
      if (!indicator) {
        indicator = document.createElement('div')
        // Lives in <body>, so copy the editor's theme scope (mode class + overrides id).
        const scope = editor.storage.meiConfig?.scope
        indicator.className = [...(scope?.class ?? ['me-scope']), indicatorClass].join(' ')
        if (scope?.['data-me-id']) indicator.dataset.meId = scope['data-me-id']
        document.body.appendChild(indicator)
      }
      indicator.classList.toggle('is-vertical', !!line.vertical)
      indicator.classList.toggle('is-box', !!line.box)
      Object.assign(indicator.style, {
        left: `${line.left}px`,
        top: `${line.top}px`,
        width: line.vertical ? '' : `${line.width}px`,
        height: line.vertical || line.box ? `${line.height}px` : '',
      })
    }

    /** True if the dragged slice contains columns (no columns inside columns). */
    const draggingColumns = (view: EditorView) => {
      let found = false
      view.dragging?.slice.content.descendants((n) => {
        if (n.type.name === 'columns') found = true
        return !found
      })
      return found
    }

    /**
     * The dragged blocks may move into another page: none of them links to a page or holds a database (moving those
     * would move the pages they own; Notion's "Move to" does that, a drop here does not).
     */
    const movableToPage = (view: EditorView, pageDrop: PageDrop) => {
      let ok = true
      view.dragging?.slice.content.descendants((n) => {
        if (pageDrop.pageIdOf(n) || PAGE_BOUND.test(n.type.name) || n.attrs.uploading || n.attrs.uploadId) ok = false
        else if (pageDrop.movable && !pageDrop.movable(n)) ok = false
        return ok
      })
      return ok
    }

    /**
     * Picks the drop target from geometry (posAtCoords fails over node views and gaps):
     * the container under the pointer (a column or the doc), the child block at the
     * pointer's height, then side/indent zones of that block.
     */
    let dragStartX: number | null = null
    const findDropTarget = (view: EditorView, x: number, y: number): DropTarget | null => {
      const { doc, selection } = view.state
      const at = blockAtPoint(view, x, y, containers)
      if (!at) return null
      const { container, containerPos, block } = at
      const { rect } = block
      const isSelf = block.pos >= selection.from && block.pos < selection.to

      // Beside a block → columns.
      const rightZone = Math.min(SIDE_ZONE, rect.width * 0.2)
      const leftIntent = dragStartX !== null && Math.abs(x - dragStartX) >= LEFT_INTENT
      const side = x > rect.right - rightZone ? 'right' : leftIntent && x < rect.left + LEFT_ZONE ? 'left' : null
      if (side && !isSelf && !draggingColumns(view)) {
        const vertical = (edgeX: number, r: DOMRect): Line => ({ left: edgeX, top: r.top, width: 0, height: r.height, vertical: true })
        if (container.type.name === 'column') {
          // Add a column next to the hovered column.
          const columns = doc.resolve(containerPos).parent
          const colRect = rectOf(view, containerPos)
          if (columns.childCount < maxColumns && colRect) {
            return {
              kind: 'column',
              pos: side === 'left' ? containerPos : containerPos + container.nodeSize,
              line: vertical(side === 'left' ? colRect.left : colRect.right, colRect),
            }
          }
        }
        else if (block.node.type.name === 'columns') {
          if (block.node.childCount < maxColumns) {
            return { kind: 'column', pos: side === 'left' ? block.pos + 1 : block.pos + block.node.nodeSize - 1, line: vertical(side === 'left' ? rect.left : rect.right, rect) }
          }
        }
        else {
          return { kind: 'wrap', blockPos: block.pos, side, line: vertical(side === 'left' ? rect.left : rect.right, rect) }
        }
      }

      // Over the middle of a link to another page → into that page.
      const pageDrop = storage.pageDrop
      const pageId = pageDrop && !isSelf && at.hit ? pageDrop.pageIdOf(block.node) : null
      if (pageId && pageDrop && y > rect.top + rect.height * PAGE_EDGE && y < rect.bottom - rect.height * PAGE_EDGE && movableToPage(view, pageDrop)) {
        return { kind: 'page', pageId, line: { left: rect.left, top: rect.top, width: rect.width, height: rect.height, box: true } }
      }

      const { before } = at
      // Indented drop below a list/toggle/callout → nest at its end.
      if (!before && !isSelf && NESTABLE.includes(block.node.type.name) && x > rect.left + NEST_INDENT && !draggingColumns(view)) {
        const end = block.pos + block.node.nodeSize
        // Lists: inside the last item; toggle: inside its content; callout: inside it.
        const pos = block.node.type.name === 'callout' ? end - 1 : end - 2
        return { kind: 'insert', pos, line: { left: rect.left + NEST_INDENT, top: rect.bottom, width: rect.width - NEST_INDENT } }
      }

      return {
        kind: 'insert',
        pos: before ? block.pos : block.pos + block.node.nodeSize,
        line: { left: rect.left, top: before ? rect.top : rect.bottom, width: rect.width },
      }
    }

    /** Generous hit area around the editor, so drops in the gutter still count. */
    const isNearEditor = (view: EditorView, e: DragEvent) => {
      const r = view.dom.getBoundingClientRect()
      return e.clientY > r.top - 24 && e.clientY < r.bottom + 120 && e.clientX > r.left - 120 && e.clientX < r.right + 60
    }

    /**
     * Into another page: the blocks are written there first, then removed here, only if they are still as they were
     * (someone may have edited them meanwhile: then both copies stay, nothing is lost). Several moves may be under
     * way at once, each with its own range. The removal is not an undo step: undoing it would copy the blocks back
     * while the other page keeps them.
     */
    let moves = 0
    const moveToPage = (view: EditorView, pageId: string) => {
      const slice = view.dragging?.slice
      const pageDrop = storage.pageDrop
      const { from, to } = view.state.selection
      view.dragging = null
      if (!slice || slice.size === 0 || !pageDrop) return
      const original = view.state.doc.slice(from, to).content
      const blocks = slice.content.toJSON() as JSONContent[]
      const key = ++moves
      view.dispatch(view.state.tr.setMeta(blockDropKey, { start: key, range: { from, to } } satisfies MovingMeta).setMeta('addToHistory', false))
      const done = (moved: boolean) => {
        if (view.isDestroyed) {
          pageDrop.settled?.(moved ? 'detached' : 'failed', blocks)
          return
        }
        const range = blockDropKey.getState(view.state)?.get(key)
        const tr = view.state.tr.setMeta(blockDropKey, { end: key } satisfies MovingMeta).setMeta('addToHistory', false)
        const intact = !!range && tr.doc.slice(range.from, range.to).content.eq(original)
        if (moved && range && intact) {
          tr.delete(range.from, range.to)
          dissolveEmptyColumn(tr, tr.mapping.map(range.from))
        }
        view.dispatch(tr)
        pageDrop.settled?.(!moved ? 'failed' : intact ? 'moved' : 'kept', blocks)
      }
      pageDrop.drop(pageId, blocks).then(done, () => done(false))
    }

    const moveBlock = (view: EditorView, target: DropTarget) => {
      if (target.kind === 'page') return moveToPage(view, target.pageId)
      const slice = view.dragging?.slice
      const { from, to } = view.state.selection
      view.dragging = null
      if (!slice || slice.size === 0) return
      if (target.kind === 'insert' && target.pos >= from && target.pos <= to) return

      const { schema } = view.state
      const tr = view.state.tr
      tr.delete(from, to)
      dissolveEmptyColumn(tr, tr.mapping.map(from))

      let insertAt: number
      if (target.kind === 'wrap') {
        const pos = tr.mapping.map(target.blockPos)
        const node = tr.doc.nodeAt(pos)
        if (!node) return
        const column = schema.nodes.column!
        const dragged = column.create(null, slice.content)
        const existing = column.create(null, node)
        tr.replaceWith(pos, pos + node.nodeSize, schema.nodes.columns!.create(null, target.side === 'left' ? [dragged, existing] : [existing, dragged]))
        insertAt = target.side === 'left' ? pos + 2 : pos + 2 + existing.nodeSize
      }
      else if (target.kind === 'column' && tr.doc.resolve(tr.mapping.map(target.pos)).parent.type.name === 'columns') {
        insertAt = tr.mapping.map(target.pos)
        tr.insert(insertAt, schema.nodes.column!.create(null, slice.content))
        // A new column: the row goes back to equal widths (Notion), no column keeps a ratio the others lack.
        const $row = tr.doc.resolve(insertAt)
        let offset = $row.start()
        $row.parent.forEach((child) => {
          if (child.attrs.widthRatio != null) tr.setNodeMarkup(offset, undefined, { ...child.attrs, widthRatio: null })
          offset += child.nodeSize
        })
        insertAt += 1
      }
      else {
        // Plain insert (also the fallback if removing the block dissolved the target columns).
        insertAt = tr.mapping.map(target.pos)
        tr.replaceRange(insertAt, insertAt, slice as Slice)
      }

      // Select the moved block (atoms) or put the cursor in it, like Notion.
      const moved = tr.doc.resolve(insertAt).nodeAfter
      if (moved?.isAtom && NodeSelection.isSelectable(moved)) tr.setSelection(NodeSelection.create(tr.doc, insertAt))
      else tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(insertAt + 1, tr.doc.content.size))))

      view.dispatch(tr.scrollIntoView())
      view.focus()
    }

    // Auto-scroll the nearest scrollable ancestor (or the window) near the viewport edges.
    let scrollFrame = 0
    let scrollSpeed = 0
    const scroller = (view: EditorView): Element | Window => {
      for (let el = view.dom.parentElement; el; el = el.parentElement) {
        const { overflowY } = getComputedStyle(el)
        if (/(auto|scroll)/.test(overflowY) && el.scrollHeight > el.clientHeight) return el
      }
      return window
    }
    const stopScroll = () => {
      cancelAnimationFrame(scrollFrame)
      scrollFrame = 0
      scrollSpeed = 0
    }
    const updateScroll = (view: EditorView, y: number) => {
      const target = scroller(view)
      const bounds = target === window ? { top: 0, bottom: window.innerHeight } : (target as Element).getBoundingClientRect()
      const fromTop = y - bounds.top
      const fromBottom = bounds.bottom - y
      scrollSpeed = fromTop < SCROLL_ZONE
        ? -SCROLL_SPEED * (1 - fromTop / SCROLL_ZONE)
        : fromBottom < SCROLL_ZONE ? SCROLL_SPEED * (1 - fromBottom / SCROLL_ZONE) : 0
      if (!scrollSpeed) return stopScroll()
      if (scrollFrame) return
      const step = () => {
        if (!scrollSpeed) return
        target.scrollBy({ top: scrollSpeed })
        scrollFrame = requestAnimationFrame(step)
      }
      scrollFrame = requestAnimationFrame(step)
    }

    return [
      new Plugin<Moving>({
        key: blockDropKey,
        state: {
          init: () => new Map(),
          apply: (tr, moving) => {
            const meta = tr.getMeta(blockDropKey) as MovingMeta | undefined
            if (!meta && (!moving.size || !tr.docChanged)) return moving
            const next = new Map<number, MovingRange>()
            for (const [key, range] of moving) {
              if (!tr.docChanged) {
                next.set(key, range)
                continue
              }
              const from = tr.mapping.map(range.from, 1)
              const to = tr.mapping.map(range.to, -1)
              if (to > from) next.set(key, { from, to })
            }
            if (meta && 'start' in meta) next.set(meta.start, meta.range)
            if (meta && 'end' in meta) next.delete(meta.end)
            return next
          },
        },
        // Listen on the document in the capture phase: ProseMirror ignores drag events
        // over node views (callout, image, columns...), and drops in the gutter should work too.
        view: (view) => {
          const onDragOver = (e: DragEvent) => {
            if (!storage.active || !view.dragging) return
            dragStartX ??= e.clientX
            updateScroll(view, e.clientY)
            if (!isNearEditor(view, e)) return hide()
            e.preventDefault()
            e.stopPropagation()
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
            const target = findDropTarget(view, e.clientX, e.clientY)
            if (target) show(target.line)
            else hide()
          }
          const onDrop = (e: DragEvent) => {
            if (!storage.active) return
            storage.active = false
            const target = isNearEditor(view, e) ? findDropTarget(view, e.clientX, e.clientY) : null
            dragStartX = null
            hide()
            stopScroll()
            if (!target) return
            e.preventDefault()
            e.stopPropagation()
            moveBlock(view, target)
          }
          const onDragEnd = () => {
            storage.active = false
            dragStartX = null
            hide()
            stopScroll()
          }
          document.addEventListener('dragover', onDragOver, true)
          document.addEventListener('drop', onDrop, true)
          document.addEventListener('dragend', onDragEnd, true)
          return {
            destroy() {
              document.removeEventListener('dragover', onDragOver, true)
              document.removeEventListener('drop', onDrop, true)
              document.removeEventListener('dragend', onDragEnd, true)
              hide()
              stopScroll()
            },
          }
        },
      }),
    ]
  },
})

