import { AudioLines, AtSign, ChevronsRight, CodeXml, File, Film, MousePointerClick, Radical, Sigma, TableOfContents, Workflow } from '@lucide/vue'
import { type BlockType, isNode } from '../block-items'
import { defineBlock } from '../define-block'
import { Breadcrumb, type BreadcrumbOptions } from '../extensions/breadcrumb'
import { Button, type ButtonOptions } from '../extensions/button'
import { CodeBlock } from '../extensions/code-block'
import { EmojiSuggestion } from '../extensions/emoji'
import { FileBlock, type FileBlockOptions, type FileKind } from '../extensions/file-block'
import { HtmlBlock, type HtmlBlockOptions } from '../extensions/html-block'
import { MathBlock, MathInline } from '../extensions/math'
import { MentionNode, type MentionOptions } from '../extensions/mention'
import { MermaidPreview, SAMPLE_MERMAID } from '../extensions/mermaid'
import { TableOfContents as TocNode } from '../extensions/toc'

/** Table of contents from the document's headings. */
export const toc = defineBlock({
  name: 'toc',
  nodes: ['tableOfContents'],
  extensions: () => [TocNode],
  items: () => [{
    id: 'toc',
    icon: TableOfContents,
    group: 'advanced',
    keywords: ['toc', 'table of contents', 'outline', 'muc luc', '目录'],
    insert: c => c.insertTableOfContents(),
    matches: isNode('tableOfContents'),
  }],
})

/**
 * Equations with KaTeX (peer dependency `katex`, loaded on first use). `$$ ` → block, `$$x$$` → inline.
 * Vue apps also import 'katex/dist/katex.min.css' (the Nuxt module adds it automatically).
 */
export const math = defineBlock({
  name: 'math',
  nodes: ['mathBlock'],
  extensions: () => [MathBlock, MathInline],
  items: () => [
    { id: 'mathBlock', icon: Sigma, group: 'advanced', keywords: ['math', 'equation', 'latex', 'katex', 'cong thuc', 'toan', '公式', '数学'], shortcut: '$$', insert: c => c.insertMathBlock(), matches: isNode('mathBlock') },
    { id: 'mathInline', icon: Radical, group: 'advanced', keywords: ['inline math', 'equation', 'latex', 'cong thuc', '行内公式', '公式'], insert: c => c.insertMathInline() },
  ],
})

/** Mermaid diagrams: code blocks in `mermaid` with a live preview (peer dependency `mermaid`). */
export const mermaid = defineBlock({
  name: 'mermaid',
  nodes: ['codeBlock'],
  extensions: () => [CodeBlock, MermaidPreview],
  items: () => [{
    id: 'mermaid',
    icon: Workflow,
    group: 'advanced',
    keywords: ['mermaid', 'diagram', 'flowchart', 'chart', 'so do', '图表', '流程图'],
    insert: c => c.setCodeBlock({ language: 'mermaid' }).insertContent(SAMPLE_MERMAID),
    matches: n => n.type.name === 'codeBlock' && n.attrs.language === 'mermaid',
  }],
})

/** `:` emoji picker (inserts unicode text). */
export const emoji = defineBlock({
  name: 'emoji',
  extensions: () => [EmojiSuggestion],
})

const FILE_ICONS = { file: File, audio: AudioLines, video: Film } as const

/** File attachments, audio and video. `file.configure({ upload, maxSize })`. */
export const file = defineBlock<FileBlockOptions>({
  name: 'file',
  defaults: { upload: null, maxSize: 10 },
  nodes: ['fileBlock'],
  extensions: o => [FileBlock.configure(o)],
  items: () => (['file', 'audio', 'video'] as FileKind[]).map((kind): BlockType => ({
    id: `file-${kind}`,
    icon: FILE_ICONS[kind],
    group: 'media',
    keywords: kind === 'file' ? ['file', 'attachment', 'upload', 'tep', 'dinh kem', '文件', '附件'] : kind === 'audio' ? ['audio', 'sound', 'music', 'am thanh', '音频', '音乐'] : ['video', 'upload', 'mp4', 'tai len', '视频', '上传'],
    insert: c => c.insertFileBlock(kind),
    matches: n => n.type.name === 'fileBlock' && n.attrs.kind === kind,
  })),
})

/** `@` mentions: dates built in; people/pages via `mention.configure({ search })`. */
export const mention = defineBlock<MentionOptions>({
  name: 'mention',
  defaults: { search: null, onClick: null, onRemind: null, reminderHelpUrl: null, pageIcon: null },
  extensions: o => [MentionNode.configure(o)],
  items: () => [{
    id: 'mention',
    icon: AtSign,
    group: 'basic',
    keywords: ['mention', 'person', 'page', 'date', 'nhac', 'ngay', '提及', '日期', '成员'],
    insert: c => c.insertContent('@'),
  }],
})


/**
 * Notion-style HTML block: HTML/CSS/JS in a sandboxed frame (edit in place or upload a
 * file). Network access is off by default; `html.configure({ network: ['https://cdn.jsdelivr.net'] })`.
 */
export const html = defineBlock<HtmlBlockOptions>({
  name: 'html',
  defaults: { network: false, maxSize: 1024, defaultHeight: 400 },
  nodes: ['htmlBlock'],
  extensions: o => [HtmlBlock.configure(o)],
  items: () => [{
    id: 'html',
    icon: CodeXml,
    group: 'advanced',
    keywords: ['html', 'code', 'widget', 'interactive', 'prototype', 'nhung', 'tuong tac', '网页', '交互'],
    insert: c => c.insertHtmlBlock(),
    matches: isNode('htmlBlock'),
  }],
})

/** The path of parent pages. `breadcrumb.configure({ path, open })`: the host gives the path and opens pages. */
export const breadcrumb = defineBlock<BreadcrumbOptions>({
  name: 'breadcrumb',
  defaults: { path: null, open: null },
  nodes: ['breadcrumb'],
  extensions: o => [Breadcrumb.configure(o)],
  items: () => [{
    id: 'breadcrumb',
    icon: ChevronsRight,
    group: 'advanced',
    keywords: ['breadcrumb', 'path', 'parent', 'duong dan', '面包屑', '路径'],
    insert: c => c.setBreadcrumb(),
    matches: isNode('breadcrumb'),
  }],
})

/**
 * Buttons that run actions (insert blocks, open a link; database rows and pages through the host).
 * `button.configure({ onAction })` runs `add_row`, `set_props` and `open_page`.
 */
export const button = defineBlock<ButtonOptions>({
  name: 'button',
  defaults: { onAction: null },
  nodes: ['button'],
  extensions: o => [Button.configure(o)],
  items: () => [{
    id: 'button',
    icon: MousePointerClick,
    group: 'advanced',
    keywords: ['button', 'action', 'nut', 'automation', '按钮'],
    insert: c => c.setButton(),
    matches: isNode('button'),
  }],
})
