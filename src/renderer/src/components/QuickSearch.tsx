import { useState, useEffect, useMemo, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useStore } from '../store/useStore'
import { PRIORITY_COLORS } from '../constants'
import { isModKey } from '../platform'

type Result =
  | { kind: 'task'; id: string; title: string; sub: string; color: string; done: boolean }
  | { kind: 'section'; nbId: string; secId: string; title: string; sub: string; color: string }

const stripHtml = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

// Ctrl+K palette: find tasks and notebook sections, jump straight to them.
export default function QuickSearch() {
  const { tasks, groups, notebooks, setView, selectTask, selectNotebook, selectSection } = useStore()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isModKey(e) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(o => !o)
        setQuery('')
        setIndex(0)
      } else if (e.key === 'Escape' && open) {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 30) }, [open])

  const results: Result[] = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const out: Result[] = []
    for (const t of tasks) {
      if (out.filter(r => r.kind === 'task').length >= 8) break
      if (!t.isComplete && (t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))) {
        const g = groups.find(g => g.id === t.groupId)
        out.push({ kind: 'task', id: t.id, title: t.title || 'Untitled', sub: g?.name || 'No group', color: t.color || PRIORITY_COLORS[t.priority], done: false })
      }
    }
    for (const nb of notebooks) {
      for (const sec of nb.sections) {
        if (out.filter(r => r.kind === 'section').length >= 6) break
        if (sec.name.toLowerCase().includes(q) || stripHtml(sec.content).toLowerCase().includes(q)) {
          out.push({ kind: 'section', nbId: nb.id, secId: sec.id, title: sec.name, sub: `Notebook · ${nb.name}`, color: sec.color })
        }
      }
    }
    return out
  }, [query, tasks, groups, notebooks])

  useEffect(() => { setIndex(0) }, [query])

  const pick = (r: Result) => {
    if (r.kind === 'task') {
      setView('board')
      selectTask(r.id)
    } else {
      selectNotebook(r.nbId)
      selectSection(r.secId)
      setView('notebook')
    }
    setOpen(false)
  }

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(i + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter' && results[index]) { e.preventDefault(); pick(results[index]) }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="qs-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
          <motion.div className="qs-box" initial={{ y: -14, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -10, opacity: 0 }} onClick={e => e.stopPropagation()}>
            <input
              ref={inputRef}
              className="qs-input"
              placeholder="Search tasks and notes…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={onInputKey}
            />
            {results.length > 0 && (
              <div className="qs-results">
                {results.map((r, i) => (
                  <button
                    key={r.kind === 'task' ? `t-${r.id}` : `s-${r.secId}`}
                    className={`qs-result ${i === index ? 'active' : ''}`}
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => pick(r)}
                  >
                    <span className="qs-dot" style={{ background: r.color }} />
                    <span className={`qs-title ${r.kind === 'task' && r.done ? 'done' : ''}`}>{r.title}</span>
                    <span className="qs-sub">{r.sub}</span>
                  </button>
                ))}
              </div>
            )}
            {query.trim() && results.length === 0 && <div className="qs-empty">No matches</div>}
            <div className="qs-footer"><kbd>↑↓</kbd> navigate &nbsp; <kbd>Enter</kbd> open &nbsp; <kbd>Esc</kbd> close</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
