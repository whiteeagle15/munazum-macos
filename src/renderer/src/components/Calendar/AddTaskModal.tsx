import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { format } from 'date-fns'
import { useStore } from '../../store/useStore'
import { PRIORITY_COLORS, PRIORITY_LABELS } from '../../constants'
import type { Priority } from '../../types'

import { dueISO as buildDue, formatTime } from '../../dates'
import { parseQuickAdd } from '../../quickAdd'

interface Props {
  date: Date
  time?: string | null   // "HH:mm" when a Week/Day time slot was picked
  onClose: () => void
}

const IconX = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>

export default function AddTaskModal({ date, time, onClose }: Props) {
  const { groups, addTask, selectTask, setView } = useStore()
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [groupId, setGroupId] = useState(groups[0]?.id || '')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleSubmit = () => {
    if (!title.trim()) return
    const q = parseQuickAdd(title)
    const day = q.date || format(date, 'yyyy-MM-dd')
    const tm = q.time || time || null
    const task = addTask(groupId || null, {
      title: q.title || title.trim(),
      description: notes,
      dueDate: buildDue(day, tm),
      dueTime: tm,
      priority: q.priority || priority,
      recurrence: q.recurrence ? { freq: q.recurrence } : null
    })
    setView('calendar')
    selectTask(task.id)
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <motion.div className="modal-box" initial={{ opacity: 0, scale: 0.94, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ type: 'spring', damping: 26, stiffness: 340 }}
        onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">New Task</h3>
            <p className="modal-date">{format(date, 'EEEE, MMMM d, yyyy')}{time ? ` · ${formatTime(time)}` : ''}</p>
          </div>
          <button className="icon-btn" onClick={onClose}><IconX /></button>
        </div>

        <div className="modal-body">
          <input autoFocus className="detail-input modal-title-input" placeholder="Task title..." value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleSubmit() }} />

          <div className="detail-field" style={{ marginTop: 12 }}>
            <label className="field-label">Priority</label>
            <div className="priority-picker">
              {(['low', 'medium', 'high', 'critical'] as Priority[]).map(p => (
                <button key={p} className={`priority-btn ${priority === p ? 'active' : ''}`}
                  style={{ '--p-color': PRIORITY_COLORS[p] } as React.CSSProperties}
                  onClick={() => setPriority(p)}>
                  {PRIORITY_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          {groups.length > 0 && (
            <div className="detail-field" style={{ marginTop: 12 }}>
              <label className="field-label">Group</label>
              <select className="detail-select" value={groupId} onChange={e => setGroupId(e.target.value)}>
                <option value="">— No group —</option>
                {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
          )}

          <div className="detail-field" style={{ marginTop: 12 }}>
            <label className="field-label">Notes</label>
            <textarea className="detail-textarea" placeholder="Optional notes..." value={notes} onChange={e => setNotes(e.target.value)} rows={3} />
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit} disabled={!title.trim()}>Add Task</button>
        </div>
      </motion.div>
    </div>
  )
}
