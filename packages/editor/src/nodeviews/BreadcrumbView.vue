<script setup lang="ts">
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { computed } from 'vue'
import type { BreadcrumbOptions } from '../extensions/breadcrumb'
import { safeUrl } from '../safe-url'
import { iconImageSrc } from '../render/html'

const props = defineProps(nodeViewProps)
const options = computed(() => props.extension.options as BreadcrumbOptions)
const m = computed(() => props.editor.storage.meiConfig.messages.breadcrumb)
const items = computed(() => (options.value.path?.() ?? []).map(item => ({ ...item, href: safeUrl(item.href ?? null) })))

function open(event: MouseEvent, id: string) {
  if (!options.value.open) return
  event.preventDefault()
  options.value.open(id)
}
</script>

<template>
  <NodeViewWrapper class="me-breadcrumb" :class="{ 'is-selected': selected }" data-type="breadcrumb" contenteditable="false">
    <span v-if="!items.length" class="me-breadcrumb-empty">{{ m.empty }}</span>
    <template v-for="(item, index) in items" :key="item.id">
      <span v-if="index" class="me-breadcrumb-sep" aria-hidden="true">/</span>
      <a v-if="item.href || options.open" class="me-breadcrumb-item" :href="item.href ?? undefined" :aria-current="index === items.length - 1 ? 'page' : undefined" @click="open($event, item.id)">
        <span v-if="item.icon" class="me-breadcrumb-icon"><img v-if="iconImageSrc(item.icon)" class="me-breadcrumb-icon-image" :src="iconImageSrc(item.icon)!" alt=""><template v-else>{{ item.icon }}</template></span>{{ item.title || m.untitled }}
      </a>
      <span v-else class="me-breadcrumb-item">
        <span v-if="item.icon" class="me-breadcrumb-icon"><img v-if="iconImageSrc(item.icon)" class="me-breadcrumb-icon-image" :src="iconImageSrc(item.icon)!" alt=""><template v-else>{{ item.icon }}</template></span>{{ item.title || m.untitled }}
      </span>
    </template>
  </NodeViewWrapper>
</template>
