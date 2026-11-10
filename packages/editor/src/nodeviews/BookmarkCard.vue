<script setup lang="ts">
import { computed } from 'vue'
import { safeUrl } from '../safe-url'

/** The card of a bookmark (and of an embed whose host is not allowed): the URL until a preview fills it in. */
const props = defineProps<{
  url: string
  title?: string | null
  description?: string | null
  image?: string | null
  favicon?: string | null
  loading?: boolean
}>()

const host = computed(() => {
  try {
    return new URL(props.url).host
  }
  catch {
    return props.url
  }
})
const image = computed(() => safeUrl(props.image ?? null))
const favicon = computed(() => safeUrl(props.favicon ?? null))
</script>

<template>
  <a class="me-bookmark" :class="{ 'is-loading': loading }" :href="url" target="_blank" rel="noopener noreferrer nofollow" contenteditable="false" draggable="false">
    <span class="me-bookmark-body">
      <span class="me-bookmark-title">{{ title || url }}</span>
      <span v-if="description" class="me-bookmark-description">{{ description }}</span>
      <span class="me-bookmark-url">
        <img v-if="favicon" class="me-bookmark-favicon" :src="favicon" alt="" referrerpolicy="no-referrer">
        <span class="me-bookmark-host">{{ title ? host : url }}</span>
      </span>
    </span>
    <span v-if="image" class="me-bookmark-image"><img class="me-bookmark-img" :src="image" alt="" loading="lazy" referrerpolicy="no-referrer"></span>
  </a>
</template>
