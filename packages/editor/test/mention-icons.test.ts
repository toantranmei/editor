// Page mentions show the mentioned page's icon, as Notion's do: its image (Notion's uploaded icons), else its emoji,
// else the default page icon. The editor asks the host (`pageIcon`); the static renderer reads `resolveLink`.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import { defaultBlocks } from '../src/blocks'
import { mention } from '../src/blocks/extras'
import MeiEditor from '../src/components/MeiEditor.vue'
import { renderHTML } from '../src/render'

const wrappers: VueWrapper[] = []
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount()
  document.body.innerHTML = ''
})

const file = '/api/v1/files/0192f0c0-0000-7000-8000-000000000000'
const page = (id: string) => ({ type: 'mention', attrs: { id, label: `Page ${id}`, kind: 'page', href: `/notes/${id}` } })
const doc = { type: 'doc', content: [{ type: 'paragraph', content: [page('a'), { type: 'text', text: ' ' }, page('b'), { type: 'text', text: ' ' }, page('c')] }] }

describe('page mention icons', () => {
  it('the editor shows the image, else the emoji, else the page icon, and follows a change', async () => {
    const icons = reactive<Record<string, string | null>>({ a: file, b: '🚀', c: null })
    const blocks = [...defaultBlocks, mention.configure({ pageIcon: (id: string) => icons[id] ?? null })]
    const wrapper = mount(MeiEditor, { props: { modelValue: doc, outline: false, blocks }, attachTo: document.body })
    wrappers.push(wrapper)
    await vi.waitFor(() => expect(wrapper.emitted('ready')).toBeTruthy())
    await flushPromises()
    const element = wrapper.element as HTMLElement
    await vi.waitFor(() => expect(element.querySelectorAll('.me-mention--page .me-mention-icon').length).toBe(3))
    const chips = [...element.querySelectorAll<HTMLElement>('.me-mention--page')]
    expect(chips).toHaveLength(3)
    expect(chips[0]!.querySelector('img.me-mention-icon-image')?.getAttribute('src')).toBe(file)
    expect(chips[1]!.querySelector('.me-mention-emoji')?.textContent).toBe('🚀')
    expect(chips[2]!.querySelector('svg.me-mention-icon')).not.toBeNull()
    icons.c = '📌'
    await nextTick()
    expect(element.querySelectorAll('.me-mention--page')[2]!.querySelector('.me-mention-emoji')?.textContent).toBe('📌')
  })

  it('the static renderer reads the icon from resolveLink', () => {
    const icons: Record<string, string> = { a: file, b: '🚀' }
    const html = renderHTML(doc, { wrap: false, resolveLink: id => ({ href: `/notes/${id}`, title: id, icon: icons[id] ?? null }) })
    expect(html).toContain(`<img class="me-mention-icon me-mention-icon-image" src="${file}"`)
    expect(html).toContain('<span class="me-mention-icon me-mention-emoji" aria-hidden="true">🚀</span>')
    expect(html).toContain('lucide me-mention-icon')
    expect(renderHTML(doc, { wrap: false })).not.toContain('me-mention-emoji')
  })
})
