// A page that starts with a block that is no text opens without that block selected (Planner's first page link,
// "Work", was painted with the selection highlight beside its gray neighbours): ProseMirror's start-of-document
// selection is a node selection there; until the reader touches the page it becomes the first text position.
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { Editor } from '@tiptap/vue-3'
import { afterEach, describe, expect, it } from 'vitest'
import { text } from '../src/blocks/basic'
import { defaultBlocks } from '../src/blocks'
import { createExtensions } from '../src/extensions'

const editors: Editor[] = []
afterEach(() => {
  for (const e of editors.splice(0)) e.destroy()
  document.body.innerHTML = ''
})
const make = (content: object) => {
  const editor = new Editor({ element: document.body.appendChild(document.createElement('div')), content, extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
  editors.push(editor)
  return editor
}
const hrFirst = { type: 'doc', content: [{ type: 'horizontalRule' }, { type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }] }
const tick = () => new Promise(r => setTimeout(r, 0))

describe('initial caret', () => {
  it('a document given at creation does not open with its first block selected', async () => {
    const editor = make(hrFirst)
    await tick()
    expect(editor.state.selection).toBeInstanceOf(TextSelection)
    expect(editor.state.selection.from).toBe(2)
  })

  it('nor a document that arrives later (a synced page loading)', async () => {
    const editor = make({ type: 'doc', content: [{ type: 'paragraph' }] })
    await tick()
    editor.commands.setContent(hrFirst)
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)))
    expect(editor.state.selection).toBeInstanceOf(TextSelection)
  })

  it('once the reader has touched the page, a node selection stays', async () => {
    const editor = make(hrFirst)
    await tick()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)))
    expect(editor.state.selection).toBeInstanceOf(NodeSelection)
  })

  it('a document of blocks only keeps its selection', async () => {
    const editor = make({ type: 'doc', content: [{ type: 'horizontalRule' }] })
    await tick()
    expect(editor.state.selection).toBeInstanceOf(NodeSelection)
  })
})
