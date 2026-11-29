// Callout colors as Notion keeps them (the Notion import sets them): one color, a background (`color`) that fills
// the box, or a text color (`blockColor`) on a box with no fill (`color: 'default'`, Notion's default callout).
import { Editor } from '@tiptap/vue-3'
import { afterEach, describe, expect, it } from 'vitest'
import { text } from '../src/blocks/basic'
import { defaultBlocks } from '../src/blocks'
import { createExtensions } from '../src/extensions'
import { renderHTML } from '../src/render'

const editors: Editor[] = []
afterEach(() => {
  for (const e of editors.splice(0)) e.destroy()
  document.body.innerHTML = ''
})

const p = (t: string) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })
const doc = (attrs: Record<string, unknown>) => ({ type: 'doc', content: [{ type: 'callout', attrs, content: [p('Hi')] }] })

function mount(content: object | string) {
  const element = document.createElement('div')
  document.body.append(element)
  const editor = new Editor({ element, content, extensions: createExtensions({ blocks: [text, ...defaultBlocks] }) })
  editors.push(editor)
  return { editor, element }
}

describe('callout colors', () => {
  it('a text color colors the text and keeps through JSON and HTML', () => {
    const { editor, element } = mount(doc({ icon: '💡', color: 'default', blockColor: 'green' }))
    const box = element.querySelector<HTMLElement>('[data-type="callout"]')!
    expect(box.dataset.color).toBe('default')
    expect(box.getAttribute('data-text-color')).toBe('green')
    expect(editor.getJSON().content![0]!.attrs).toMatchObject({ color: 'default', blockColor: 'green' })
    const copy = mount(editor.getHTML()).editor
    expect(copy.getJSON().content![0]!.attrs).toMatchObject({ color: 'default', blockColor: 'green' })
  })

  it('the static renderer draws the same', () => {
    const html = renderHTML(doc({ icon: '💡', color: 'default', blockColor: 'green' }), { wrap: false })
    expect(html).toContain('data-color="default"')
    expect(html).toContain('data-text-color="green"')
    expect(renderHTML(doc({ icon: '💡', color: 'green' }), { wrap: false })).not.toContain('data-text-color')
  })
})

describe('callout image icons', () => {
  const src = '/api/v1/files/0192f0c0-0000-7000-8000-000000000000'
  it('an icon that is an image URL (Notion uploaded icons) shows as an image, in the editor and the static renderer', () => {
    const html = renderHTML(doc({ icon: src, color: 'gray' }), { wrap: false })
    expect(html).toContain(`<img class="me-callout-icon-image" src="${src}" alt="">`)
    expect(renderHTML(doc({ icon: 'https://example.com/i.png' }), { wrap: false })).toContain('src="https://example.com/i.png"')
    // Anything else stays text (escaped), unsafe URLs too.
    expect(renderHTML(doc({ icon: 'javascript:alert(1)' }), { wrap: false })).not.toContain('<img')
    const { editor } = mount(doc({ icon: src, color: 'gray' }))
    expect(editor.getJSON().content![0]!.attrs?.icon).toBe(src)
  })
})
