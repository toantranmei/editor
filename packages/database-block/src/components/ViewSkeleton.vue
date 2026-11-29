<script setup lang="ts">
/**
 * A loading database drawn as its layout (table lines, board columns, gallery cards, list lines) in grey shapes, at the
 * height it had last time (`layout.ts`), instead of a "Loading…" text: the data takes its place without a jump. The
 * text stays for screen readers.
 */
import { computed } from 'vue'
import type { ViewType } from '../types'

const props = defineProps<{ type?: ViewType | null, text: string, height?: number | null }>()
const kind = computed(() => (props.type === 'board' || props.type === 'gallery' || props.type === 'list' ? props.type : 'table'))
</script>

<template>
  <div
    class="me-db-loading"
    :class="`is-${kind}`"
    :data-skeleton="kind"
    :style="height ? { '--me-db-reserved-height': `${height}px` } : undefined"
    role="status"
    aria-busy="true"
  >
    <span class="me-db-sr-only">{{ text }}</span>
    <template v-if="kind === 'board'">
      <span v-for="c in 3" :key="c" class="me-db-loading-column">
        <span class="me-db-loading-card"><span class="me-db-skeleton" /></span>
        <span class="me-db-loading-card"><span class="me-db-skeleton" /></span>
      </span>
    </template>
    <template v-else-if="kind === 'gallery'">
      <span v-for="c in 3" :key="c" class="me-db-loading-card is-tall"><span class="me-db-skeleton" /></span>
    </template>
    <template v-else>
      <span v-for="r in 4" :key="r" class="me-db-loading-line"><span class="me-db-skeleton" /></span>
    </template>
  </div>
</template>
