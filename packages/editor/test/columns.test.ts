// Column widths (Notion's `width_ratio`, kept by the Notion import as `widthRatio` on each column): the columns block
// lays its columns out by them, in the editor and in the static renderer.
import { Editor } from '@tiptap/vue-3'
import { afterEach, describe, expect, it } from 'vitest'
import { text } from '../src/blocks/basic'
import { defaultBlocks } from '../src/blocks'
import { createExtensions } from '../src/extensions'
import { columnRatio, columnRatios } from '../src/extensions/column-tracks'
import { renderHTML } from '../src/render'

const editors: Editor[] = []
afterEach(() => {
  for (const e of editors.splice(0)) e.destroy()
  document.body.innerHTML = ''
})

const p = (t: string) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })
const doc = (ratios: (number | null)[]) => ({
  type: 'doc',
  content: [{ type: 'columns', content: ratios.map((r, i) => ({ type: 'column', attrs: { widthRatio: r }, content: [p(`c${i}`)] })) }],
})

describe('column ratios', () => {
  it('keeps positive numbers (4 decimals); none set: equal columns (null)', () => {
    expect(columnRatios([0.25, 0.75])).toEqual([0.25, 0.75])
    expect(columnRatios([null, null])).toBeNull()
    expect(columnRatios([])).toBeNull()
    expect(columnRatio(0.123456)).toBe(0.1235)
  })
  it('a column without a ratio takes the average of the others; junk is ignored', () => {
    expect(columnRatios([0.2, null, 0.4])).toEqual([0.2, 0.3, 0.4])
    expect(columnRatios([0.5, '1;color:red', -1])).toEqual([0.5, 0.5, 0.5])
  })
})

const ratioStyles = (root: Element) => Array.from(root.querySelectorAll<HTMLElement>('.me-column')).map(c => c.style.getPropertyValue('--me-col-ratio'))

describe('columns with widths', () => {
  it('each column lays out by its ratio, kept in the document and in clipboard HTML', () => {
    const element = document.createElement('div')
    document.body.append(element)
    const editor = new Editor({ element, content: doc([0.25, 0.75]), extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
    editors.push(editor)
    expect(ratioStyles(element)).toEqual(['0.25', '0.75'])
    expect((editor.getJSON().content![0]!.content as { attrs?: Record<string, unknown> }[]).map(c => c.attrs?.widthRatio)).toEqual([0.25, 0.75])
    const copy = new Editor({ element: document.createElement('div'), content: editor.getHTML(), extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
    editors.push(copy)
    expect((copy.getJSON().content![0]!.content as { attrs?: Record<string, unknown> }[]).map(c => c.attrs?.widthRatio)).toEqual([0.25, 0.75])
  })

  it('changing a ratio redraws that column at once', () => {
    const element = document.createElement('div')
    document.body.append(element)
    const editor = new Editor({ element, content: doc([null, null]), extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
    editors.push(editor)
    expect(ratioStyles(element)).toEqual(['', ''])
    const first = editor.state.doc.child(0).child(0)
    editor.view.dispatch(editor.state.tr
      .setNodeMarkup(1, undefined, { ...first.attrs, widthRatio: 0.3 })
      .setNodeMarkup(1 + first.nodeSize, undefined, { ...editor.state.doc.child(0).child(1).attrs, widthRatio: 0.7 }))
    expect(ratioStyles(element)).toEqual(['0.3', '0.7'])
  })

  it('the static renderer lays them out the same way', () => {
    const html = renderHTML(doc([0.25, null]), { wrap: false })
    expect(html).toContain('style="--cols:2"')
    expect(html).toContain('<div class="me-column" data-type="column" style="--me-col-ratio:0.25">')
    expect(html.match(/--me-col-ratio:0.25/g)).toHaveLength(2)
    expect(renderHTML(doc([null, null]), { wrap: false })).not.toContain('--me-col-ratio')
  })
})
