// Notion parity fixes from the /notes review (29/11/2026): dropping blocks onto a page link moves them into that page,
// the selection box from the page background, column widths by drag, and appending blocks to another document.
import { Editor, type JSONContent } from '@tiptap/vue-3'
import { NodeRangeSelection } from '@tiptap/extension-node-range'
import { afterEach, describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { selectBlocks } from '../src/block-ops'
import { text } from '../src/blocks/basic'
import { defaultBlocks } from '../src/blocks'
import { appendToDocument, documentToJSON, fillDocument } from '../src/collaboration'
import { createExtensions } from '../src/extensions'
import { bandsInBox } from '../src/extensions/block-marquee'
import type { PageDrop } from '../src/extensions/block-drop'
import { MIN_RATIO, resizedRatios } from '../src/extensions/column-resize'

const editors: Editor[] = []
afterEach(() => {
  for (const e of editors.splice(0)) e.destroy()
  document.body.innerHTML = ''
})

const p = (t: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })
const texts = (editor: Editor) => (editor.getJSON().content ?? []).map((n: JSONContent) => n.content?.[0]?.text ?? '')
const settle = () => new Promise(r => setTimeout(r, 0))

function mount(content: JSONContent[]) {
  const element = document.createElement('div')
  document.body.append(element)
  const editor = new Editor({ element, content: { type: 'doc', content }, extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
  editors.push(editor)
  return editor
}

describe('dropping blocks onto a page link', () => {
  // Blocks are 40px tall rows from y 0; "LINK" stands for a link to page p1.
  function setup(drop: PageDrop['drop']) {
    const editor = mount([p('A'), p('B'), p('LINK')])
    const { view } = editor
    view.dom.getBoundingClientRect = () => new DOMRect(0, 0, 600, 120)
    Array.from(view.dom.children).forEach((child, i) => {
      ;(child as HTMLElement).getBoundingClientRect = () => new DOMRect(0, i * 40, 600, 40)
    })
    const calls: [string, JSONContent[]][] = []
    editor.storage.blockDrop.pageDrop = {
      pageIdOf: n => (n.type.name === 'paragraph' && n.textContent === 'LINK' ? 'p1' : null),
      drop: (pageId, blocks) => {
        calls.push([pageId, blocks])
        return drop(pageId, blocks)
      },
    }
    /** Drags block `index` (as from the ⋮⋮ handle) and drops it at height `y`. */
    const dragAndDrop = (index: number, y: number) => {
      let pos = 0
      for (let i = 0; i < index; i++) pos += view.state.doc.child(i).nodeSize
      selectBlocks(editor, { from: pos, to: pos + view.state.doc.child(index).nodeSize, depth: 0 })
      const { from, to } = view.state.selection
      view.dragging = { slice: view.state.doc.slice(from, to), move: true }
      editor.storage.blockDrop.active = true
      const event = new Event('drop', { bubbles: true, cancelable: true })
      Object.assign(event, { clientX: 300, clientY: y })
      document.dispatchEvent(event)
    }
    return { editor, calls, dragAndDrop }
  }

  it('the middle of the link moves the blocks into that page, then removes them here', async () => {
    const { editor, calls, dragAndDrop } = setup(async () => true)
    dragAndDrop(0, 100)
    expect(calls).toMatchObject([['p1', [p('A')]]])
    expect(calls[0]![1]).toHaveLength(1)
    await settle()
    expect(texts(editor)).toEqual(['B', 'LINK'])
  })

  it('a refused or failed write keeps the blocks', async () => {
    const refused = setup(async () => false)
    refused.dragAndDrop(0, 100)
    await settle()
    expect(texts(refused.editor)).toEqual(['A', 'B', 'LINK'])

    const failed = setup(async () => {
      throw new Error('offline')
    })
    failed.dragAndDrop(0, 100)
    await settle()
    expect(texts(failed.editor)).toEqual(['A', 'B', 'LINK'])
  })

  it('blocks edited while they were being moved stay (both copies, nothing lost)', async () => {
    let finish: (ok: boolean) => void = () => {}
    const { editor, dragAndDrop } = setup(() => new Promise(resolve => (finish = resolve)))
    dragAndDrop(0, 100)
    editor.commands.insertContentAt(1, 'x')
    finish(true)
    await settle()
    expect(texts(editor)).toEqual(['xA', 'B', 'LINK'])
  })

  it('earlier edits elsewhere are followed: the right blocks go', async () => {
    let finish: (ok: boolean) => void = () => {}
    const { editor, dragAndDrop } = setup(() => new Promise(resolve => (finish = resolve)))
    dragAndDrop(1, 100)
    editor.commands.insertContentAt(0, p('new'))
    finish(true)
    await settle()
    expect(texts(editor)).toEqual(['new', 'A', 'LINK'])
  })

  it('the top or bottom edge of the link still places the blocks around it', async () => {
    const { editor, calls, dragAndDrop } = setup(async () => true)
    dragAndDrop(0, 83) // top quarter of LINK (80–120): before it
    await settle()
    expect(calls).toEqual([])
    expect(texts(editor)).toEqual(['B', 'A', 'LINK'])
  })

  it('a page link itself is never moved into a page by a drop', async () => {
    const { editor, calls } = setup(async () => true)
    const { view } = editor
    // Drag LINK (a page link) onto... itself is excluded; make A a link too and drag it onto LINK.
    editor.storage.blockDrop.pageDrop!.pageIdOf = n => (n.type.name === 'paragraph' && ['A', 'LINK'].includes(n.textContent) ? n.textContent : null)
    selectBlocks(editor, { from: 0, to: view.state.doc.child(0).nodeSize, depth: 0 })
    view.dragging = { slice: view.state.doc.slice(view.state.selection.from, view.state.selection.to), move: true }
    editor.storage.blockDrop.active = true
    const event = new Event('drop', { bubbles: true, cancelable: true })
    Object.assign(event, { clientX: 300, clientY: 100 })
    document.dispatchEvent(event)
    await settle()
    expect(calls).toEqual([])
  })
})

describe('selection box', () => {
  const bands = [
    { from: 0, to: 3, top: 0, bottom: 40 },
    { from: 3, to: 6, top: 48, bottom: 88 },
    { from: 6, to: 9, top: 96, bottom: 136 },
  ]
  it('selects every top-level block the box crosses, whichever way it is drawn', () => {
    expect(bandsInBox(bands, 30, 100)).toEqual({ from: 0, to: 9, depth: 0 })
    expect(bandsInBox(bands, 100, 30)).toEqual({ from: 0, to: 9, depth: 0 })
    expect(bandsInBox(bands, 50, 60)).toEqual({ from: 3, to: 6, depth: 0 })
  })
  it('a box in a gap or past the end selects nothing', () => {
    expect(bandsInBox(bands, 41, 47)).toBeNull()
    expect(bandsInBox(bands, 140, 300)).toBeNull()
  })

  it('a drag on the page background beside the editor selects the blocks it crosses', () => {
    const page = document.createElement('div')
    document.body.append(page)
    const element = document.createElement('div')
    page.append(element)
    const editor = new Editor({ element, content: { type: 'doc', content: [p('A'), p('B'), p('C')] }, extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
    editors.push(editor)
    const { view } = editor
    view.dom.getBoundingClientRect = () => new DOMRect(100, 0, 600, 120)
    Array.from(view.dom.children).forEach((child, i) => {
      ;(child as HTMLElement).getBoundingClientRect = () => new DOMRect(100, i * 40, 600, 40)
    })
    page.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 750, clientY: 10, bubbles: true }))
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 740, clientY: 60, bubbles: true }))
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 740, clientY: 60, bubbles: true }))
    const sel = view.state.selection
    expect(sel).toBeInstanceOf(NodeRangeSelection)
    expect([sel.from, sel.to]).toEqual([0, view.state.doc.child(0).nodeSize + view.state.doc.child(1).nodeSize])
  })

  it('a press inside the text or on a control does not start a box', () => {
    const page = document.createElement('div')
    document.body.append(page)
    const button = document.createElement('button')
    page.append(button)
    const element = document.createElement('div')
    page.append(element)
    const editor = new Editor({ element, content: { type: 'doc', content: [p('A'), p('B')] }, extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
    editors.push(editor)
    editor.view.dom.getBoundingClientRect = () => new DOMRect(100, 0, 600, 80)
    button.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 750, clientY: 10, bubbles: true }))
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 740, clientY: 60, bubbles: true }))
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    expect(editor.state.selection).not.toBeInstanceOf(NodeRangeSelection)
  })
})

describe('column widths by drag', () => {
  it('only the two columns around the gap change', () => {
    expect(resizedRatios([300, 300], 0, 60)).toEqual([0.6, 0.4])
    expect(resizedRatios([200, 200, 200], 1, -50)).toEqual([0.3333, 0.25, 0.4167])
  })
  it('no column gets narrower than the minimum', () => {
    expect(resizedRatios([300, 300], 0, 1000)).toEqual([1 - MIN_RATIO, MIN_RATIO])
    expect(resizedRatios([300, 300], 0, -1000)).toEqual([MIN_RATIO, 1 - MIN_RATIO])
  })
})

describe('appendToDocument', () => {
  it('adds the blocks after what the document holds, as one transaction with the origin', () => {
    const editor = mount([p('x')])
    const doc = new Y.Doc()
    fillDocument(doc, { type: 'doc', content: [p('first')] }, editor.schema)
    const origins: unknown[] = []
    doc.on('afterTransaction', tr => origins.push(tr.origin))
    const callout: JSONContent = { type: 'callout', content: [p('inside')] }
    appendToDocument(doc, [p('moved'), callout], editor.schema, 'default', 'move')
    expect(origins).toEqual(['move'])
    const content = documentToJSON(doc).content!
    expect(content.map(n => n.type)).toEqual(['paragraph', 'paragraph', 'callout'])
    expect(content[1]!.content![0]!.text).toBe('moved')
    expect(content[2]!.content![0]!.content![0]!.text).toBe('inside')
  })
})
