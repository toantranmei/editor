import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import DatabaseView from '../src/DatabaseView.vue'
import { createMemorySource } from '../src/memory-source'
import type { DatabaseSource, Row, StyledText } from '../src/types'
import { safeLink } from '../src/util'

vi.mock('@toantranmei/chart-block', () => ({ DatabaseChart: defineComponent({ render: () => h('div', { class: 'stub-chart' }) }) }))

afterEach(() => {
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

/** A source whose formula `f` comes back as styled text (as the Notee host computes it), by row id. */
function source(styles: Record<string, StyledText>): DatabaseSource {
  const base = createMemorySource({
    databaseId: 'db1',
    props: [
      { id: 'title', name: 'Name', type: 'title', position: 'a0' },
      { id: 'f', name: 'Badge', type: 'formula', position: 'a1', config: { expression: '""' } },
    ],
    views: [{ id: 'v', name: 'Table', type: 'table', position: 'a0', config: {} }],
    rows: Object.keys(styles).map((id, i) => ({ id, position: `a${i}`, values: { title: id } })),
  })
  const decorate = (row: Row): Row => {
    const styled = styles[row.id]!
    return { ...row, computed: { ...row.computed, f: styled.text }, styled: { f: styled } }
  }
  return {
    ...base,
    rows: async (...args: Parameters<DatabaseSource['rows']>) => {
      const page = await base.rows(...args)
      return { ...page, rows: page.rows.map(decorate) }
    },
  } as DatabaseSource
}

describe('formula cells with styled text (style(), link())', () => {
  it('draw their styles and open only http(s) / mailto links', async () => {
    const wrapper = mount({
      render: () => h(DatabaseView, {
        source: source({
          r1: { text: 'Xong', b: true, color: 'green', background: 'yellow' },
          r2: { text: 'Mở', link: 'https://notee.vn/x', u: true },
          r3: { text: 'Lạ', link: 'javascript:alert(1)' },
        }),
        databaseId: 'db1',
        viewId: 'v',
        locale: 'en',
      }),
    }, { attachTo: document.body })
    await settle()
    const cells = [...document.querySelectorAll<HTMLElement>('.me-db-styled')]
    expect(cells.map(c => c.textContent)).toEqual(['Xong', 'Mở', 'Lạ'])
    const [done, open, odd] = cells as [HTMLElement, HTMLElement, HTMLElement]
    expect(done.tagName).toBe('SPAN')
    expect(done.classList.contains('is-bold')).toBe(true)
    expect(done.dataset.textColor).toBe('green')
    expect(done.dataset.bgColor).toBe('yellow')
    expect(open.tagName).toBe('A')
    expect(open.getAttribute('href')).toBe('https://notee.vn/x')
    expect(open.getAttribute('rel')).toContain('noopener')
    expect(open.classList.contains('is-underline')).toBe(true)
    expect(odd.tagName).toBe('SPAN')
    expect(odd.getAttribute('href')).toBeNull()
    wrapper.unmount()
  })

  it('safeLink keeps http(s) and mailto URLs only', () => {
    expect(safeLink('https://a.b/c')).toBe('https://a.b/c')
    expect(safeLink(' mailto:a@b.c ')).toBe('mailto:a@b.c')
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', '/relative', 'ftp://x', 'https://', null, 42]) {
      expect(safeLink(bad)).toBeUndefined()
    }
  })
})
