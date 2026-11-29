// A table reaches out to its page's edges (Notion's bleed), but never out of a column of a column layout: Company
// Home's "Latest Company Updates" ran under the Onboarding Board column.
import { afterEach, describe, expect, it } from 'vitest'
import { bleedRoot } from '../src/bleed'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('bleed root', () => {
  it('is the page scroller for a table in the page', () => {
    document.body.innerHTML = '<main data-me-bleed-root><div class="me-content"><div id="table"></div></div></main>'
    expect(bleedRoot(document.getElementById('table')!)).toBe(document.querySelector('main'))
  })

  it('is none for a table in a column, so it stays in the column and scrolls there', () => {
    document.body.innerHTML = '<main data-me-bleed-root><div class="me-columns" data-type="columns"><div class="me-column" data-type="column"><div class="notes-db-wrap"><div id="table"></div></div></div></div></main>'
    expect(bleedRoot(document.getElementById('table')!)).toBeNull()
  })

  it('a host can stop it too (data-me-bleed-stop)', () => {
    document.body.innerHTML = '<main data-me-bleed-root><aside data-me-bleed-stop><div id="table"></div></aside></main>'
    expect(bleedRoot(document.getElementById('table')!)).toBeNull()
  })
})
