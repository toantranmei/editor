// Board columns like Notion's: every option is a column (empty ones too) in the option order, and a value of the
// database the view's filter leaves out is still a column (empty). "Hide empty groups" hides the groups no row of
// the database is in (`Group.total`), not the ones the filter empties.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createMemorySource } from '../src/memory-source'
import { RowStore } from '../src/row-store'
import type { DatabaseSource, Group } from '../src/types'

const flush = () => new Promise(r => setTimeout(r, 0))

function stub(groups: Group[]): DatabaseSource {
  return { groups: async () => groups, rowsInGroup: async () => ({ rows: [], total: 0 }) } as unknown as DatabaseSource
}

describe('board groups', () => {
  it('hide empty keeps groups the filter emptied (total > 0), drops the ones no row has', async () => {
    const store = new RowStore({
      source: stub([
        { key: 'Monday', label: 'Monday', count: 0, total: 4 },
        { key: 'Tuesday', label: 'Tuesday', count: 2, total: 4 },
        { key: 'x', label: 'x', count: 0, total: 0 },
        { key: 'y', label: 'y', count: 0 },
      ]),
      viewId: 'v',
      grouping: { hideEmpty: true },
      throttle: 0,
    })
    await flush()
    expect(store.segments.value.map(s => s.key)).toEqual(['Monday', 'Tuesday'])
    store.destroy()
  })

  it('the memory source gives every option and every value of the database, filtered or not', async () => {
    const source = createMemorySource({
      databaseId: 'db',
      meta: { title: 'Habits' },
      props: [
        { id: 'name', name: 'Name', type: 'title', position: 'a0' },
        { id: 'day', name: 'Day', type: 'text', position: 'a1' },
        { id: 'st', name: 'Status', type: 'select', position: 'a2', config: { options: [{ id: 'o1', name: 'Todo', color: 'gray' }, { id: 'o2', name: 'Done', color: 'green' }] } },
      ],
      views: [
        { id: 'v', name: 'Board', type: 'board', position: 'a0', config: { group_by: { prop: 'day' }, filter: { and: [{ prop: 'name', op: 'equals', value: 'b' }] } } },
        { id: 'w', name: 'By status', type: 'board', position: 'a1', config: { group_by: { prop: 'st' } } },
      ],
      rows: [
        { id: 'r1', position: 'a0', values: { name: 'a', day: 'Monday', st: 'o2' } },
        { id: 'r2', position: 'a1', values: { name: 'b', day: 'Tuesday' } },
      ],
    })
    const byDay = await source.groups('v')
    expect(byDay.map(g => [g.key, g.count, g.total])).toEqual(expect.arrayContaining([['Monday', 0, 1], ['Tuesday', 1, 1]]))
    const byStatus = await source.groups('w')
    expect(byStatus.filter(g => g.key !== null).map(g => [g.key, g.count])).toEqual([['o1', 0], ['o2', 1]])
  })
})

describe('board colors (Notion)', () => {
  // jsdom has no cascade of custom properties: the rules are pinned.
  const css = readFileSync(resolve(__dirname, '../src/styles/database.css'), 'utf8')
  const rule = (selector: string) => {
    const at = css.indexOf(`  ${selector} {`)
    expect(at, selector).toBeGreaterThan(-1)
    return css.slice(at, css.indexOf('}', at))
  }
  it('option tags take the tag colors; a colored column tints its cards; a default tag stays default inside it', () => {
    expect(rule('.me-db-tag')).toContain('background: var(--me-tint-tag-bg, var(--me-database-default-tag-bg))')
    expect(rule('.me-db-tag')).toContain('color: var(--me-tint-tag-text, var(--me-database-default-tag-text))')
    expect(rule('.me-db-tag:not([data-color])')).toContain('background: var(--me-database-default-tag-bg)')
    expect(rule('.me-db-column.is-colored .me-db-card:not([data-cc])')).toContain('var(--me-tint-bg)')
  })
})

describe('board columns (Notion)', () => {
  it('colored option columns, colored header tags, and "+ New page" in every column (a card box in an empty one)', async () => {
    const { mount } = await import('@vue/test-utils')
    const { h, nextTick } = await import('vue')
    const DatabaseView = (await import('../src/DatabaseView.vue')).default
    const source = createMemorySource({
      databaseId: 'db',
      meta: { title: 'People' },
      props: [
        { id: 'name', name: 'Name', type: 'title', position: 'a0' },
        { id: 'team', name: 'Team', type: 'select', position: 'a1', config: { options: [{ id: 't1', name: 'Product', color: 'blue' }, { id: 't2', name: 'Design', color: 'pink' }, { id: 't3', name: 'Other', color: 'default' }] } },
      ],
      views: [{ id: 'v', name: 'Board', type: 'board', position: 'a0', config: { group_by: { prop: 'team' }, color_columns: true } }],
      rows: [{ id: 'r1', position: 'a0', values: { name: 'Mina', team: 't1' } }],
    })
    const wrapper = mount({ render: () => h(DatabaseView, { source, databaseId: 'db', viewId: 'v', locale: 'en' }) }, { attachTo: document.body })
    for (let i = 0; i < 6; i++) {
      await new Promise(r => setTimeout(r, 0))
      await nextTick()
    }
    const column = (key: string) => wrapper.find(`.me-db-column[data-group="${key}"]`)
    expect(column('t1').classes()).toContain('is-colored')
    expect(column('t1').attributes('data-color')).toBe('blue')
    expect(column('t1').find('.me-db-column-head .me-db-tag').attributes('data-color')).toBe('blue')
    expect(column('t3').classes()).not.toContain('is-colored')
    expect(column('t1').find('[data-new-card]').text()).toBe('New page')
    expect(column('t1').find('[data-new-card]').classes()).not.toContain('is-empty')
    expect(column('t2').find('[data-new-card]').classes()).toContain('is-empty')
    wrapper.unmount()
  })
})
