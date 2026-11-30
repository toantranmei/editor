// Column widths (Notion's `width_ratio`, kept by the Notion import as `widthRatio` on each column): the columns block
// lays its grid out by them, in the editor and in the static renderer.
import { Editor } from '@tiptap/vue-3'
import { afterEach, describe, expect, it } from 'vitest'
import { text } from '../src/blocks/basic'
import { defaultBlocks } from '../src/blocks'
import { createExtensions } from '../src/extensions'
import { columnTracks } from '../src/extensions/column-tracks'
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

describe('columnTracks', () => {
  it('turns ratios into fr tracks; none set: equal columns (null)', () => {
    expect(columnTracks([0.25, 0.75])).toBe('minmax(0, 0.25fr) minmax(0, 0.75fr)')
    expect(columnTracks([null, null])).toBeNull()
    expect(columnTracks([])).toBeNull()
  })
  it('a column without a ratio takes the average of the others; junk is ignored', () => {
    expect(columnTracks([0.2, null, 0.4])).toBe('minmax(0, 0.2fr) minmax(0, 0.3fr) minmax(0, 0.4fr)')
    expect(columnTracks([0.5, '1;color:red', -1])).toBe('minmax(0, 0.5fr) minmax(0, 0.5fr) minmax(0, 0.5fr)')
  })
})

describe('columns with widths', () => {
  it('the editor lays the columns out by their ratios and keeps them', () => {
    const element = document.createElement('div')
    document.body.append(element)
    const editor = new Editor({ element, content: doc([0.25, 0.75]), extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
    editors.push(editor)
    const columns = element.querySelector<HTMLElement>('.me-columns')!
    expect(columns.style.getPropertyValue('--me-cols-template')).toBe('minmax(0, 0.25fr) minmax(0, 0.75fr)')
    expect((editor.getJSON().content![0]!.content as { attrs?: Record<string, unknown> }[]).map(c => c.attrs?.widthRatio)).toEqual([0.25, 0.75])
    // Clipboard HTML reads back.
    const html = editor.getHTML()
    const copy = new Editor({ element: document.createElement('div'), content: html, extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
    editors.push(copy)
    expect((copy.getJSON().content![0]!.content as { attrs?: Record<string, unknown> }[]).map(c => c.attrs?.widthRatio)).toEqual([0.25, 0.75])
  })

  it('equal columns have no template', () => {
    const element = document.createElement('div')
    document.body.append(element)
    editors.push(new Editor({ element, content: doc([null, null]), extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) }))
    const columns = element.querySelector<HTMLElement>('.me-columns')!
    expect(columns.style.getPropertyValue('--cols')).toBe('2')
    expect(columns.style.getPropertyValue('--me-cols-template')).toBe('')
  })

  it('the static renderer lays them out the same way', () => {
    const html = renderHTML(doc([0.25, 0.75]), { wrap: false })
    expect(html).toContain('style="--cols:2;--me-cols-template:minmax(0, 0.25fr) minmax(0, 0.75fr)"')
    expect(renderHTML(doc([null, null]), { wrap: false })).toContain('style="--cols:2"')
  })
})
