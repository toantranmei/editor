<script setup lang="ts">
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { computed, ref } from 'vue'
import { useEditable } from '../composables/useEditable'
import { bookmarkUrl, loadBookmarkMeta } from '../extensions/bookmark'
import BookmarkCard from './BookmarkCard.vue'

const props = defineProps(nodeViewProps)
const editable = useEditable(props.editor)

const m = computed(() => props.editor.storage.meiConfig.messages.bookmark)
const link = ref('')
const error = ref('')
const loading = ref(false)
const url = computed(() => bookmarkUrl(props.node.attrs.url))

/** Sets the link at once (the card shows it), then fills in the preview in the background. */
function submit() {
  const value = bookmarkUrl(link.value)
  if (!value) {
    error.value = m.value.invalid
    return
  }
  error.value = ''
  props.updateAttributes({ url: value, title: null, description: null, image: null, favicon: null })
  loading.value = true
  void loadBookmarkMeta(props.editor, value).finally(() => (loading.value = false))
}
</script>

<template>
  <NodeViewWrapper class="me-media" :class="{ 'is-readonly-empty': !editable && !url }" data-type="bookmark">
    <form v-if="!url" class="me-media-empty" contenteditable="false" @submit.prevent="submit">
      <div class="me-hint">
        {{ m.hint }}
      </div>
      <div class="me-inline-form">
        <input v-model="link" class="me-input" :placeholder="m.placeholder" @keydown.stop>
        <button type="submit" class="me-btn me-btn--primary">
          {{ m.submit }}
        </button>
      </div>
      <p v-if="error" class="me-error">
        {{ error }}
      </p>
    </form>
    <BookmarkCard
      v-else
      :class="{ 'is-selected': selected }"
      :url="url"
      :title="node.attrs.title"
      :description="node.attrs.description"
      :image="node.attrs.image"
      :favicon="node.attrs.favicon"
      :loading="loading"
    />
  </NodeViewWrapper>
</template>
