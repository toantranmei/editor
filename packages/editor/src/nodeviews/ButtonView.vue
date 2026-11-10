<script setup lang="ts">
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import type { JSONContent } from '@tiptap/core'
import { computed, ref } from 'vue'
import { useEditable } from '../composables/useEditable'
import { type ButtonAction, type ButtonOptions, runButtonActions, validButtonActions } from '../extensions/button'

const props = defineProps(nodeViewProps)
const editable = useEditable(props.editor)
const m = computed(() => props.editor.storage.meiConfig.messages.button)
const actions = computed(() => validButtonActions(props.node.attrs.actions))
// A new (unlabelled, empty) button opens its settings.
const editing = ref(editable.value && !props.node.attrs.label && !actions.value.length)
const running = ref(false)

async function run() {
  const pos = props.getPos()
  if (typeof pos !== 'number' || running.value) return
  running.value = true
  try {
    await runButtonActions(props.editor, pos, props.extension.options as ButtonOptions)
  }
  catch (error) {
    console.warn('[MeiEditor] Button action failed:', error)
  }
  finally {
    running.value = false
  }
}

const setActions = (next: ButtonAction[]) => props.updateAttributes({ actions: next })
const setAction = (index: number, action: ButtonAction) => setActions(actions.value.map((a, i) => (i === index ? action : a)))

/** Text of `insert_blocks` made of plain paragraphs, one per line; null when its blocks say more than that. */
function plainText(blocks: JSONContent[]): string | null {
  const lines: string[] = []
  for (const block of blocks) {
    if (block.type !== 'paragraph' || (block.content ?? []).some(c => c.type !== 'text' || c.marks?.length)) return null
    lines.push((block.content ?? []).map(c => c.text ?? '').join(''))
  }
  return lines.join('\n')
}
const paragraphs = (text: string): JSONContent[] =>
  text.split('\n').map(line => (line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' }))

const actionLabel = (action: ButtonAction) => m.value.types[action.type]
</script>

<template>
  <NodeViewWrapper class="me-button-block" :class="{ 'is-selected': selected }" data-type="button" contenteditable="false">
    <div class="me-button-row">
      <button type="button" class="me-btn me-button-run" :disabled="running" @click="run">
        {{ node.attrs.label || m.placeholder }}
      </button>
      <button v-if="editable" type="button" class="me-tool-btn me-button-edit" :aria-expanded="editing" @click="editing = !editing">
        {{ m.edit }}
      </button>
    </div>
    <div v-if="editable && editing" class="me-button-settings" @keydown.stop>
      <label class="me-button-field">
        <span class="me-hint">{{ m.label }}</span>
        <input class="me-input" :value="node.attrs.label" :placeholder="m.placeholder" @input="updateAttributes({ label: ($event.target as HTMLInputElement).value })">
      </label>
      <p v-if="!actions.length" class="me-hint">
        {{ m.noActions }}
      </p>
      <div v-for="(action, index) in actions" :key="index" class="me-button-action">
        <span class="me-button-action-type">{{ actionLabel(action) }}</span>
        <template v-if="action.type === 'insert_blocks' && plainText(action.blocks) !== null">
          <textarea
            class="me-input me-button-text"
            :value="plainText(action.blocks) ?? ''"
            :placeholder="m.insertContent"
            rows="3"
            @input="setAction(index, { ...action, blocks: paragraphs(($event.target as HTMLTextAreaElement).value) })"
          />
        </template>
        <template v-else-if="action.type === 'open_url'">
          <input class="me-input" :value="action.url" :placeholder="m.url" @input="setAction(index, { ...action, url: ($event.target as HTMLInputElement).value })">
        </template>
        <span v-else class="me-hint">{{ m.managed }}</span>
        <button type="button" class="me-tool-btn" @click="setActions(actions.filter((_, i) => i !== index))">
          {{ m.remove }}
        </button>
      </div>
      <div class="me-button-add">
        <button type="button" class="me-btn" @click="setActions([...actions, { type: 'insert_blocks', blocks: [] }])">
          {{ m.addInsert }}
        </button>
        <button type="button" class="me-btn" @click="setActions([...actions, { type: 'open_url', url: '' }])">
          {{ m.addOpenUrl }}
        </button>
        <button type="button" class="me-btn me-btn--primary" @click="editing = false">
          {{ m.done }}
        </button>
      </div>
    </div>
  </NodeViewWrapper>
</template>
