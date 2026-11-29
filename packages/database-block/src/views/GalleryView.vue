<script setup lang="ts">
/**
 * Gallery view: cards in a responsive grid (virtualized by card rows), cover from a files property. Like Notion, a card
 * is as tall as what it shows (the title wraps, it never collapses) and the cards of a line share the tallest's height.
 * Inline, the gallery lies in the page flow (no scroll box of its own) and shows `load_limit` cards (default 50) with
 * "Load more", as Notion's inline views do; a full page keeps its scroll area.
 */
import { Plus } from '@lucide/vue'
import { useVirtualizer } from '@tanstack/vue-virtual'
import { componentTokens } from '@toantranmei/editor'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CardCover from '../components/CardCover.vue'
import CellValue from '../components/CellValue.vue'
import RowIcon from '../components/RowIcon.vue'
import { useDb } from '../context'
import { useCardPreview } from '../preview'
import { rectWithFallback } from '../virtual'
import type { Row } from '../types'
import { useRowStore } from '../use-rows'
import { cellValue, cssPx, isEmptyValue } from '../util'

const props = defineProps<{ full?: boolean }>()
const db = useDb()
const m = computed(() => db.m.value)
const store = useRowStore(db, { grouped: () => false })
/** "+ New" card after the last one (a slot in the grid). */
const canAdd = computed(() => db.canEditContent.value)
const scroller = ref<HTMLElement | null>(null)
const T = componentTokens.database
const size = computed(() => db.view.value?.config.size ?? 'm')
const cardW = ref(Number.parseFloat(T.galleryMedium))
const coverH = ref(Number.parseFloat(T.coverHeight))
const gap = 12
const width = ref(800)
function measure() {
  const el = scroller.value
  if (!el) return
  const token = size.value === 's' ? 'small' : size.value === 'l' ? 'large' : 'medium'
  cardW.value = cssPx(el, `--me-database-gallery-${token}`, size.value === 's' ? T.gallerySmall : size.value === 'l' ? T.galleryLarge : T.galleryMedium)
  coverH.value = cssPx(el, '--me-database-cover-height', T.coverHeight)
  width.value = el.clientWidth || 800
}
let ro: ResizeObserver | null = null
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && scroller.value) {
    ro = new ResizeObserver(measure)
    ro.observe(scroller.value)
  }
})
onBeforeUnmount(() => ro?.disconnect())
watch(size, measure)

const preview = useCardPreview(db, () => db.view.value?.config.cover)
const compact = computed(() => db.view.value?.config.card?.layout === 'compact')
const title = computed(() => db.props.value.find(p => p.type === 'title'))
const shown = computed(() => (db.view.value?.config.card?.props ?? []).map(id => db.props.value.find(p => p.id === id)).filter(p => !!p))
const lanes = computed(() => Math.max(1, Math.floor((width.value + gap) / (cardW.value + gap))))
/** Property lines: one per property, or about three per line when compact. */
const propLines = computed(() => (compact.value ? Math.ceil(shown.value.length / 3) : shown.value.length))
/** A card's estimated height (until its line is measured; a card not loaded yet keeps it as its minimum). */
const cardH = computed(() => (preview.mode.value ? coverH.value : 0) + 40 + propLines.value * 26)
const total = computed(() => {
  void store.value?.tick.value
  return store.value?.segments.value[0]?.count ?? 0
})
/** Load limit (inline): `load_limit` cards (default 50; 0 = no limit, the old scroll box), then "Load more". */
const loadLimit = computed(() => (props.full ? 0 : (db.view.value?.config.load_limit ?? 50)))
const flow = computed(() => loadLimit.value > 0)
const shownCards = ref(0)
watch(() => [db.view.value?.id, loadLimit.value], () => (shownCards.value = loadLimit.value), { immediate: true })
const limited = computed(() => flow.value && total.value > shownCards.value)
const cards = computed(() => (limited.value ? shownCards.value : total.value))
const remaining = computed(() => Math.max(0, total.value - cards.value))
const slotsTotal = computed(() => cards.value + (canAdd.value && !limited.value ? 1 : 0))
const virtualizer = useVirtualizer(computed(() => ({
  count: Math.ceil(slotsTotal.value / lanes.value),
  getScrollElement: () => scroller.value,
  estimateSize: () => cardH.value + gap,
  // A line is as tall as its tallest card (the title wraps): measured once rendered (0 in a DOM without layout).
  measureElement: (el: Element) => (el as HTMLElement).getBoundingClientRect().height + gap || cardH.value + gap,
  overscan: 3,
  observeElementRect: rectWithFallback(800, 520),
  initialRect: { width: 800, height: 520 },
})))
watch([cardH, lanes], () => virtualizer.value.measure())
const measureLine = (el: unknown) => {
  if (el instanceof Element) virtualizer.value.measureElement(el)
}
watch(() => {
  const list = virtualizer.value.getVirtualItems()
  return list.length ? `${list[0]!.index}:${list[list.length - 1]!.index}:${lanes.value}` : ''
}, (r) => {
  if (!r || !store.value) return
  const [a, b, l] = r.split(':').map(Number)
  store.value.ensure(0, a! * l!, (b! + 1) * l! - 1)
})
const rowsOf = (line: number) => {
  void store.value?.tick.value
  const out: Array<Row | null | 'add'> = []
  for (let i = line * lanes.value; i < Math.min(slotsTotal.value, (line + 1) * lanes.value); i++) out.push(i === cards.value ? 'add' : store.value?.rowAt(0, i) ?? null)
  return out
}
const fit = computed(() => !!db.view.value?.config.fit_image)
function newCard(e: MouseEvent) {
  const id = db.createRow({})
  db.openRow(id, e)
}
</script>

<template>
  <div class="me-db-gallery-wrap">
  <div ref="scroller" class="me-db-scroll me-db-gallery" :class="{ 'is-full': full, 'is-fit': fit, 'is-flow': flow }" :style="{ height: `${virtualizer.getTotalSize()}px` }" :data-size="size">
    <div class="me-db-virtual" :style="{ height: `${virtualizer.getTotalSize()}px` }">
      <div
        v-for="v in virtualizer.getVirtualItems()"
        :key="v.index"
        :ref="measureLine"
        :data-index="v.index"
        class="me-db-gallery-line"
        :style="{ transform: `translateY(${v.start}px)`, gridTemplateColumns: `repeat(${lanes}, ${cardW}px)`, '--me-db-card-min': `${cardH}px` }"
      >
        <template v-for="(row, i) in rowsOf(v.index)" :key="row === 'add' ? 'add' : row?.id ?? `p${i}`">
          <button v-if="row === 'add'" type="button" class="me-db-card is-new" data-new-card @click="newCard($event)">
            <Plus />{{ m.newPage }}
          </button>
          <button v-else-if="row" type="button" class="me-db-card" :data-row-id="row.id" :data-cc="db.colors(row).row" @click="db.openRow(row.id, $event)">
            <CardCover v-if="preview.mode.value" :cover="preview.coverOf(row)!" />
            <span class="me-db-card-title"><RowIcon v-if="db.rowIcon(row)" :icon="db.rowIcon(row)!" />{{ title ? String(cellValue(row, title) ?? '') || m.untitled : m.untitled }}</span>
            <span v-if="shown.length" class="me-db-card-props" :class="{ 'is-compact': compact }">
              <template v-for="p in shown" :key="p!.id">
                <CellValue v-if="p!.type === 'button' || !isEmptyValue(cellValue(row, p!))" :prop="p!" :value="cellValue(row, p!)" :row="row" compact />
              </template>
            </span>
          </button>
          <span v-else class="me-db-card is-placeholder"><span class="me-db-skeleton" /></span>
        </template>
      </div>
    </div>
  </div>
  <button v-if="limited" type="button" class="me-db-text-button me-db-load-more" data-load-more @click="shownCards += loadLimit">
    {{ m.loadMore }} <span class="me-db-hint">({{ remaining }})</span>
  </button>
  </div>
</template>
