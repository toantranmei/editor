<script setup lang="ts">
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { computed, ref, watch } from 'vue'
import { useEditable } from '../composables/useEditable'
import { loadBookmarkMeta } from '../extensions/bookmark'
import { EMBED_SANDBOX, type EmbedOptions, embedHostAllowed, embedKindOf, resolvedFrame, storedResolution, toEmbedUrl } from '../extensions/embed'
import { safeUrl } from '../safe-url'
import BookmarkCard from './BookmarkCard.vue'

const props = defineProps(nodeViewProps)
const editable = useEditable(props.editor)

const m = computed(() => props.editor.storage.meiConfig.messages.embed)
const options = computed(() => props.extension.options as EmbedOptions)
const hosts = computed(() => options.value.hosts)
/** The app's answer (`resolve`) for the link `url` (an iframe of another host's page, or null: a card). */
const resolution = ref<{ url: string, frame: { src: string, height: number | null } | null } | null>(null)
const link = ref('')
const error = ref('')
const resizing = ref(false)
const kind = computed(() => props.node.attrs.kind ?? 'iframe')
/** What the block shows: a player, an allowed iframe (a PDF too), a page the app says may be framed, or a bookmark
 * card. A PDF frame runs with scripts and same-origin like any embed, so it gets the allowlist too (review
 * Important-1). */
const view = computed(() => {
  const raw = props.node.attrs.src
  if (!raw) return null
  if (kind.value === 'video' || kind.value === 'audio') {
    const src = safeUrl(raw)
    return src ? { as: kind.value as 'video' | 'audio', src } : null
  }
  if (kind.value === 'pdf') {
    const src = safeUrl(raw)
    if (!src) return null
    return embedHostAllowed(src, hosts.value) ? { as: 'iframe' as const, src } : { as: 'bookmark' as const, src }
  }
  const src = toEmbedUrl(raw)
  if (!src) return null
  if (embedHostAllowed(src, hosts.value)) return { as: 'iframe' as const, src }
  // this session's answer, else the one kept with the block (shown at once, nothing asked)
  const stored = storedResolution(props.node.attrs)
  const frame = resolution.value?.url === raw ? resolution.value?.frame ?? null : resolvedFrame(stored)
  // the provider's height, unless the block was resized
  if (frame) return { as: 'iframe' as const, src: frame.src, height: props.node.attrs.height === 400 ? frame.height : null }
  return { as: 'bookmark' as const, src: raw as string }
})
const frameHeight = computed(() => (view.value && 'height' in view.value && view.value.height) || props.node.attrs.height)

/**
 * Asks the app once per link about a page of another host (the card shows meanwhile), unless the block keeps an
 * answer for that link. An editable block keeps the answer (`frame`), so the page and its published copy show it at
 * once from then on.
 */
async function ask() {
  const raw = props.node.attrs.src
  const resolve = options.value.resolve
  if (!resolve || typeof raw !== 'string' || (props.node.attrs.kind ?? 'iframe') !== 'iframe') return
  const src = toEmbedUrl(raw)
  if (!src || embedHostAllowed(src, hosts.value) || resolution.value?.url === raw || storedResolution(props.node.attrs)) return
  const answer = await resolve(raw).catch(() => null)
  if (props.node.attrs.src !== raw) return
  resolution.value = { url: raw, frame: resolvedFrame(answer) }
  if (answer && editable.value && props.editor.isEditable) {
    const frame = resolvedFrame(answer)
    props.updateAttributes({ frame: frame ? { url: raw, kind: 'iframe', src: frame.src, ...(frame.height ? { height: frame.height } : {}) } : { url: raw, kind: 'card' } })
  }
}
watch(() => [props.node.attrs.src, props.node.attrs.kind], () => void ask(), { immediate: true })
const width = computed(() => (props.node.attrs.width ? `${props.node.attrs.width}px` : undefined))

function submit() {
  const src = toEmbedUrl(link.value)
  if (!src) {
    error.value = m.value.invalid
    return
  }
  const fileKind = embedKindOf(src)
  // players need no allowlist; a PDF is framed only on an allowed host, a page also when the app says so (`resolve`)
  if (fileKind === 'video' || fileKind === 'audio' || embedHostAllowed(src, hosts.value) || (fileKind === 'iframe' && options.value.resolve)) {
    props.updateAttributes({ src, kind: fileKind })
    return
  }
  // Another host: a bookmark card (when the editor has bookmarks), with its preview.
  const pos = props.getPos()
  const url = link.value.trim()
  if (!props.editor.schema.nodes.bookmark || typeof pos !== 'number') {
    error.value = m.value.notAllowed
    return
  }
  props.editor.chain().insertContentAt({ from: pos, to: pos + props.node.nodeSize }, { type: 'bookmark', attrs: { url } }).run()
  void loadBookmarkMeta(props.editor, url)
}

function startResize(e: PointerEvent) {
  e.preventDefault()
  resizing.value = true
  const startY = e.clientY
  const startH = Number(frameHeight.value) || 400
  const move = (ev: PointerEvent) => {
    props.updateAttributes({ height: Math.round(Math.min(1200, Math.max(160, startH + ev.clientY - startY))) })
  }
  const up = () => {
    resizing.value = false
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}
</script>

<template>
  <NodeViewWrapper class="me-media" :class="{ 'is-readonly-empty': !editable && !view }" :data-kind="kind">
    <form v-if="!view" class="me-media-empty" contenteditable="false" @submit.prevent="submit">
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
    <BookmarkCard v-else-if="view.as === 'bookmark'" :class="{ 'is-selected': selected }" :url="view.src" />
    <div v-else-if="view.as === 'video' || view.as === 'audio'" class="me-embed" :class="{ 'is-selected': selected }" :style="{ maxWidth: width }" contenteditable="false">
      <video v-if="view.as === 'video'" class="me-file-player" :src="view.src" controls preload="metadata" />
      <audio v-else class="me-file-player" :src="view.src" controls preload="metadata" />
    </div>
    <div v-else class="me-embed" :class="{ 'is-selected': selected }" :style="{ maxWidth: width }" contenteditable="false">
      <iframe
        :src="view.src"
        :height="frameHeight"
        class="me-embed-frame"
        allowfullscreen
        :sandbox="EMBED_SANDBOX"
        loading="lazy"
        referrerpolicy="strict-origin-when-cross-origin"
      />
      <!-- Iframes swallow pointer events; cover them while resizing. -->
      <div v-if="resizing" class="me-embed-overlay" />
      <span v-if="editable" class="me-embed-resize" @pointerdown="startResize" />
    </div>
  </NodeViewWrapper>
</template>
