import { useEffect, useRef, useCallback, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Placeholder from '@tiptap/extension-placeholder'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { createLowlight, common } from 'lowlight'
import { useStore } from '../../store/useStore'
import { isModKey, modShortcut, REDO_SHORTCUT } from '../../platform'
import type { NotebookSection } from '../../types'

const lowlight = createLowlight(common)

/** Read an image file and downscale it (max 1600px wide) so notes stay light. */
function imageToDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const src = reader.result as string
      if (file.type === 'image/gif' || file.type === 'image/svg+xml') return resolve(src) // keep animation / vectors
      const img = new window.Image()
      img.onerror = () => resolve(src)
      img.onload = () => {
        const MAX = 1600
        if (img.width <= MAX && file.size < 400_000) return resolve(src)
        const scale = Math.min(1, MAX / img.width)
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
        const ctx = c.getContext('2d')!
        ctx.drawImage(img, 0, 0, c.width, c.height)
        // PNG screenshots with transparency stay PNG; everything else → JPEG
        resolve(file.type === 'image/png' && scale === 1 ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85))
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}

const imageFiles = (list: FileList | null | undefined) => Array.from(list || []).filter(f => f.type.startsWith('image/'))

interface Props {
  notebookId: string
  section: NotebookSection
  fontFamily: string
  onFontChange: (font: string) => void
}

const NOTEBOOK_FONTS = [
  { label: 'Default', value: '' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: "'Times New Roman', serif" },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
  { label: 'Courier New', value: "'Courier New', monospace" },
  { label: 'Trebuchet MS', value: "'Trebuchet MS', sans-serif" },
]

const ToolBtn = ({ active, onClick, title, children }: { active?: boolean; onClick: () => void; title: string; children: React.ReactNode }) => (
  <button className={`editor-tool-btn ${active ? 'active' : ''}`} onClick={onClick} title={title} type="button">{children}</button>
)

const Sep = () => <div className="editor-tool-sep" />

const TEXT_COLORS = ['#f0f0f0', '#4BAB62', '#F5A623', '#E07B39', '#E53E3E', '#4A90D9', '#9B72CF', '#00B4D8']
const HIGHLIGHT_COLORS = ['#4BAB6244', '#F5A62344', '#E53E3E44', '#4A90D944', '#9B72CF44', '#00B4D844']

export default function NoteEditor({ notebookId, section, fontFamily, onFontChange }: Props) {
  const { updateSection } = useStore()
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [saved, setSaved] = useState(false)

  const debouncedSave = useCallback((content: string) => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      updateSection(notebookId, section.id, { content })
    }, 800)
  }, [notebookId, section.id])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      CodeBlockLowlight.configure({ lowlight }),
      Underline,
      Link.configure({ openOnClick: false }),
      Image.configure({ inline: false }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      Placeholder.configure({ placeholder: 'Start writing…' }),
    ],
    content: section.content || '',
    onUpdate: ({ editor }) => debouncedSave(editor.getHTML()),
    editorProps: {
      // Paste a screenshot / copied image straight into the note
      handlePaste: (view, event) => {
        const files = imageFiles(event.clipboardData?.files)
        if (!files.length) return false
        event.preventDefault()
        files.forEach(f => imageToDataURL(f).then(src => {
          const node = view.state.schema.nodes.image.create({ src })
          view.dispatch(view.state.tr.replaceSelectionWith(node))
        }))
        return true
      },
      // Drag image files from Explorer / the desktop into the note, at the drop point
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false
        const files = imageFiles(event.dataTransfer?.files)
        if (!files.length) return false
        event.preventDefault()
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })
        files.forEach(f => imageToDataURL(f).then(src => {
          const node = view.state.schema.nodes.image.create({ src })
          const pos = at ? Math.min(at.pos, view.state.doc.content.size) : view.state.selection.from
          view.dispatch(view.state.tr.insert(pos, node))
        }))
        return true
      }
    }
  })

  useEffect(() => {
    if (editor && section.content !== editor.getHTML()) {
      editor.commands.setContent(section.content || '', false)
    }
  }, [section.id])

  // Ctrl+S / Cmd+S: immediate save
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isModKey(e) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!editor) return
        if (saveTimer.current) clearTimeout(saveTimer.current)
        updateSection(notebookId, section.id, { content: editor.getHTML() })
        setSaved(true)
        setTimeout(() => setSaved(false), 1500)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [editor, notebookId, section.id])

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current) }, [])

  if (!editor) return null

  const insertImage = () => {
    const input = document.createElement('input')
    input.type = 'file'; input.accept = 'image/*'
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      imageToDataURL(file).then(src => editor.chain().focus().setImage({ src }).run())
    }
    input.click()
  }

  const setLink = () => {
    const prev = editor.getAttributes('link').href
    const url = prompt('Enter URL:', prev || 'https://')
    if (url === null) return
    if (url === '') { editor.chain().focus().unsetLink().run(); return }
    editor.chain().focus().setLink({ href: url }).run()
  }

  const insertTable = () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()

  return (
    <div className="note-editor">
      <div className="editor-toolbar">
        {/* Font selector */}
        <select
          className="editor-font-select"
          value={fontFamily}
          onChange={e => onFontChange(e.target.value)}
          title="Font"
        >
          {NOTEBOOK_FONTS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
        <Sep />
        <ToolBtn onClick={() => editor.chain().focus().undo().run()} title={`Undo (${modShortcut('Z')})`}>↩</ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().redo().run()} title={`Redo (${REDO_SHORTCUT})`}>↪</ToolBtn>
        <Sep />
        <ToolBtn active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold"><b>B</b></ToolBtn>
        <ToolBtn active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic"><i>I</i></ToolBtn>
        <ToolBtn active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Underline"><u>U</u></ToolBtn>
        <ToolBtn active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough"><s>S</s></ToolBtn>
        <Sep />
        {[1,2,3].map(n => (
          <ToolBtn key={n} active={editor.isActive('heading', { level: n })} onClick={() => editor.chain().focus().toggleHeading({ level: n as any }).run()} title={`Heading ${n}`}>H{n}</ToolBtn>
        ))}
        <ToolBtn active={editor.isActive('paragraph')} onClick={() => editor.chain().focus().setParagraph().run()} title="Normal text">¶</ToolBtn>
        <Sep />
        <ToolBtn active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} title="Bullet list">• ≡</ToolBtn>
        <ToolBtn active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} title="Numbered list">1≡</ToolBtn>
        <ToolBtn active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()} title="Checklist">☐</ToolBtn>
        <Sep />
        <ToolBtn active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()} title="Quote">"</ToolBtn>
        <ToolBtn active={editor.isActive('code')} onClick={() => editor.chain().focus().toggleCode().run()} title="Inline code">{`</>`}</ToolBtn>
        <ToolBtn active={editor.isActive('codeBlock')} onClick={() => editor.chain().focus().toggleCodeBlock().run()} title="Code block">[ ]</ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Horizontal rule">—</ToolBtn>
        <Sep />
        <ToolBtn active={editor.isActive('link')} onClick={setLink} title="Link">🔗</ToolBtn>
        <ToolBtn onClick={insertImage} title="Insert image">🖼</ToolBtn>
        <ToolBtn onClick={insertTable} title="Insert table">⊞</ToolBtn>
        <Sep />
        <ToolBtn active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()} title="Align left">⬅</ToolBtn>
        <ToolBtn active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()} title="Center">⬛</ToolBtn>
        <ToolBtn active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()} title="Align right">➡</ToolBtn>
        <Sep />
        <div className="color-palette-group" title="Text color">
          {TEXT_COLORS.map(c => (
            <button key={c} className="color-chip" style={{ background: c, outline: editor.isActive('textStyle', { color: c }) ? '2px solid var(--color-primary)' : undefined }}
              onClick={() => editor.chain().focus().setColor(c).run()} />
          ))}
        </div>
        <div className="color-palette-group" title="Highlight">
          {HIGHLIGHT_COLORS.map(c => (
            <button key={c} className="color-chip highlight-chip" style={{ background: c, outline: editor.isActive('highlight', { color: c }) ? '2px solid var(--color-primary)' : undefined }}
              onClick={() => editor.chain().focus().toggleHighlight({ color: c }).run()} />
          ))}
        </div>
        {saved && <span className="editor-saved-flash">Saved ✓</span>}
      </div>

      <EditorContent editor={editor} className="editor-content" />
    </div>
  )
}
