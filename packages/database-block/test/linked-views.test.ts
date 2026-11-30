// Linked database blocks (Notion's linked databases, imported by Notee): a `databaseView` node listing its own views
// (`views`) shows only those as tabs; the database's other blocks and its full page show the views not `linked`.
import { renderHTML } from '@toantranmei/editor/render'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import DatabaseView from '../src/DatabaseView.vue'
import { createMemorySource, sampleDatabase } from '../src/memory-source'
import { databaseBlockRender, type StaticDatabase } from '../src/render-entry'
import type { View } from '../src/types'
import { blockViews, groupableTypes } from '../src/util'

vi.mock('@toantranmei/chart-block', () => ({ DatabaseChart: defineComponent({ render: () => h('div', { class: 'stub-chart' }) }) }))

const wrappers: VueWrapper[] = []
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount()
  document.body.innerHTML = ''
  localStorage.clear()
})
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await flushPromises()
    await new Promise(r => setTimeout(r, 0))
    await nextTick()
  }
}

const view = (id: string, position: string, config: View['config'] = {}): View => ({ id, name: id, type: 'table', position, config })
const own = view('own', 'a0')
const lateOwn = view('own2', 'a3')
const linkedA = view('la', 'a1', { linked: true })
const linkedB = view('lb', 'a2', { linked: true, show_title: false })
const all = [lateOwn, linkedB, own, linkedA]

describe('blockViews', () => {
  it('a block without a list shows the database\'s own views, by position', () => {
    expect(blockViews(all).map(v => v.id)).toEqual(['own', 'own2'])
    expect(blockViews(all, []).map(v => v.id)).toEqual(['own', 'own2'])
  })
  it('a linked block shows the views it lists, by position', () => {
    expect(blockViews(all, ['lb', 'la']).map(v => v.id)).toEqual(['la', 'lb'])
  })
  it('falls back to the own views when none listed is left, then to every view', () => {
    expect(blockViews(all, ['gone']).map(v => v.id)).toEqual(['own', 'own2'])
    expect(blockViews([linkedA, linkedB]).map(v => v.id)).toEqual(['la', 'lb'])
  })
  it('a board can group by a formula', () => {
    expect(groupableTypes('board')).toContain('formula')
  })
})

describe('DatabaseView with a linked block\'s views', () => {
  async function setup(views: string[] | null) {
    const init = sampleDatabase(20, { databaseId: 'db1' })
    init.views = [
      ...init.views.slice(0, 2),
      { id: 'v-linked', name: 'New tickets', type: 'list', position: 'b0', config: { linked: true, show_title: false } },
    ]
    const source = createMemorySource(init)
    const updates: string[][] = []
    const wrapper = mount({
      render: () => h(DatabaseView, { 'source': source, 'databaseId': 'db1', 'views': views, 'locale': 'en', 'onUpdate:views': (ids: string[]) => updates.push(ids) }),
    }, { attachTo: document.body })
    wrappers.push(wrapper)
    await settle()
    return { source, wrapper, updates }
  }
  const tabs = (w: VueWrapper) => w.findAll('.me-db-tab[data-view-id]').map(t => t.attributes('data-view-id'))

  it('shows only its views, opens the first, and hides the title as the view says', async () => {
    const { wrapper } = await setup(['v-linked'])
    expect(tabs(wrapper)).toEqual(['v-linked'])
    expect(wrapper.find('.me-db').attributes('data-view-type')).toBe('list')
    expect(wrapper.find('[data-db-title]').exists()).toBe(false)
  })

  it('a block of the database itself leaves the linked views out', async () => {
    const { wrapper } = await setup(null)
    expect(tabs(wrapper)).toEqual(['v-table', 'v-board'])
    expect(wrapper.find('[data-db-title]').exists()).toBe(true)
  })

  it('a view added from a linked block\'s tabs is linked and joins its list', async () => {
    const { wrapper, source, updates } = await setup(['v-linked'])
    await wrapper.find('[data-add-view]').trigger('click')
    await settle()
    document.body.querySelector<HTMLElement>('[data-view-type="board"]')!.click()
    await settle()
    const added = source.views.value.find(v => !['v-table', 'v-board', 'v-linked'].includes(v.id))!
    expect(added.config.linked).toBe(true)
    expect(updates.at(-1)).toEqual(['v-linked', added.id])
    expect(tabs(wrapper)).toEqual(['v-linked', added.id])
  })
})

describe('static render of a linked block', () => {
  const sample = sampleDatabase(5, { databaseId: 'db1' })
  const db: StaticDatabase = {
    meta: sample.meta,
    props: sample.props,
    views: [...sample.views.slice(0, 1), { id: 'v-linked', name: 'New tickets', type: 'table', position: 'b0', config: { linked: true, show_title: false } }],
    rows: sample.rows!,
  }
  const render = (attrs: Record<string, unknown>) => renderHTML(
    { type: 'doc', content: [{ type: 'databaseView', attrs: { id: 'b1', databaseId: 'db1', ...attrs } }] },
    { blocks: [databaseBlockRender], data: { databases: { db1: db } }, locale: 'en', wrap: false },
  )

  it('renders the first view it lists, without the title when the view hides it', () => {
    const html = render({ views: ['v-linked'] })
    expect(html).toContain('New tickets')
    expect(html).not.toContain('me-db-static-title')
  })

  it('a block of the database itself renders its first own view with the title', () => {
    const html = render({})
    expect(html).toContain('me-db-static-title')
    expect(html).not.toContain('New tickets')
  })
})
