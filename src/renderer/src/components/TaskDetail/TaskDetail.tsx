import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { v4 as uuidv4 } from 'uuid'
import { useStore } from '../../store/useStore'
import { PRIORITY_COLORS, PRIORITY_LABELS } from '../../constants'
import { format } from 'date-fns'
import type { Priority, RecurrenceFreq, Subtask } from '../../types'
import { localDateStr, dueISO, formatTime } from '../../dates'
import { parseQuickAdd, hasTokens } from '../../quickAdd'
import { toastUndo } from '../UndoToast'

interface Props { taskId: string; onClose: () => void }

const IconTimer = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/></svg>

/** ISO → value for <input type="datetime-local"> in LOCAL time */
const toLocalDT = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${localDateStr(iso)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const fmtMinutes = (m: number) => m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`

const IconX = () => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
const IconTrash = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
const IconBell = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
const IconClock = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 16 14"/></svg>

export default function TaskDetail({ taskId, onClose }: Props) {
  const { tasks, updateTask, deleteTask, restoreTask, startFocus, stopFocus, focus } = useStore()
  const task = tasks.find(t => t.id === taskId)

  const [title, setTitle] = useState(task?.title || '')
  const [description, setDescription] = useState(task?.description || '')
  const [dueDate, setDueDate] = useState(localDateStr(task?.dueDate))
  const [dueTime, setDueTime] = useState(task?.dueTime || '')
  const [priority, setPriority] = useState<Priority>(task?.priority || 'medium')
  const [reminderEnabled, setReminderEnabled] = useState(task?.reminder?.enabled || false)
  const [reminderTime, setReminderTime] = useState(toLocalDT(task?.reminder?.time))
  const [color, setColor] = useState(task?.color || '')
  const [futureTask, setFutureTask] = useState(!!task?.startDate)
  const [startDate, setStartDate] = useState(localDateStr(task?.startDate))
  const [recurFreq, setRecurFreq] = useState<RecurrenceFreq | ''>(task?.recurrence?.freq || '')
  const [newSubtask, setNewSubtask] = useState('')
  const [showDone, setShowDone] = useState(false)

  const subtasks: Subtask[] = task?.subtasks || []
  const openSubs = subtasks.filter(s => !s.done)
  const doneSubs = subtasks.filter(s => s.done)

  useEffect(() => {
    if (!task) return
    setTitle(task.title)
    setDescription(task.description)
    setDueDate(localDateStr(task.dueDate))
    setDueTime(task.dueTime || '')
    setPriority(task.priority)
    setReminderEnabled(task.reminder?.enabled || false)
    setReminderTime(toLocalDT(task.reminder?.time))
    setColor(task.color || '')
    setFutureTask(!!task.startDate)
    setStartDate(localDateStr(task.startDate))
    setRecurFreq(task.recurrence?.freq || '')
    setNewSubtask('')
    setShowDone(false)
  }, [taskId])

  // Stay in sync when the date/time changes elsewhere (calendar drag, mobile, weekly review)
  useEffect(() => {
    if (!task) return
    setDueDate(localDateStr(task.dueDate))
    setDueTime(task.dueTime || '')
  }, [task?.dueDate, task?.dueTime])

  if (!task) return null

  // Natural-language tokens typed into a NEW/changed title ("Call Sam fri 3pm !high")
  const parsed = title !== task.title ? parseQuickAdd(title) : null
  const quick = parsed && hasTokens(parsed) && parsed.title ? parsed : null

  const save = () => {
    let t = title.trim(), d = dueDate, tm = dueTime, p = priority, r = recurFreq
    if (quick) {
      t = quick.title
      if (quick.date) d = quick.date
      if (quick.time) tm = quick.time
      if (quick.priority) p = quick.priority
      if (quick.recurrence) r = quick.recurrence
      setTitle(t); setDueDate(d); setDueTime(tm); setPriority(p); setRecurFreq(r)
    }
    updateTask(taskId, {
      title: t,
      description,
      dueDate: d ? dueISO(d, tm || null) : null,
      dueTime: d && tm ? tm : null,
      startDate: futureTask && startDate ? dueISO(startDate) : null,
      priority: p,
      reminder: { enabled: reminderEnabled, time: reminderEnabled && reminderTime ? new Date(reminderTime).toISOString() : null },
      color: color || null,
      recurrence: r ? { freq: r } : null
    })
  }

  const removeTask = () => {
    const snap = JSON.parse(JSON.stringify(task))
    if (focus?.taskId === taskId) stopFocus(false)
    deleteTask(taskId)
    onClose()
    toastUndo(`Deleted “${snap.title || 'New Task'}”`, () => restoreTask(snap))
  }

  const focusingThis = focus?.taskId === taskId

  const addSubtask = () => {
    const v = newSubtask.trim()
    if (!v) return
    updateTask(taskId, { subtasks: [...subtasks, { id: uuidv4(), title: v, done: false }] })
    setNewSubtask('')
  }
  const toggleSubtask = (sid: string) => {
    updateTask(taskId, { subtasks: subtasks.map(st => st.id === sid ? { ...st, done: !st.done } : st) })
  }
  const removeSubtask = (sid: string) => {
    updateTask(taskId, { subtasks: subtasks.filter(st => st.id !== sid) })
  }

  const saveAndClose = () => { save(); onClose() }

  return (
    <>
      {/* Click off the panel = save & close */}
      <div className="task-detail-backdrop" onClick={saveAndClose} />
      <motion.aside className="task-detail" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 28, stiffness: 320 }}>
        <div className="detail-header">
          <h2 className="detail-heading">Task Details</h2>
          <div className="detail-header-actions">
            <button className="icon-btn danger" onClick={removeTask} title="Delete task"><IconTrash /></button>
            <button className="icon-btn" onClick={saveAndClose}><IconX /></button>
          </div>
        </div>

        <div className="detail-body">
          <div className="detail-field">
            <label className="field-label">Title</label>
            <input className="detail-input" value={title} onChange={e => setTitle(e.target.value)} onBlur={save}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveAndClose() } }}
              placeholder="New Task — try “Call Sam fri 3pm !high”" autoFocus />
            {quick && (
              <div className="quick-chips">
                {quick.date && <span className="quick-chip">📅 {format(new Date(quick.date + 'T12:00:00'), 'EEE, MMM d')}</span>}
                {quick.time && <span className="quick-chip">🕒 {formatTime(quick.time)}</span>}
                {quick.priority && <span className="quick-chip" style={{ color: PRIORITY_COLORS[quick.priority] }}>● {PRIORITY_LABELS[quick.priority]}</span>}
                {quick.recurrence && <span className="quick-chip">↻ {quick.recurrence}</span>}
                <span className="quick-chip-hint">Enter to apply</span>
              </div>
            )}
          </div>

          <div className="detail-row">
            <div className="detail-field flex-1">
              <label className="field-label">Due Date</label>
              <input type="date" className="detail-input" value={dueDate} onChange={e => { setDueDate(e.target.value); if (!e.target.value) setDueTime('') }} onBlur={save} />
            </div>
            <div className="detail-field" style={{ width: 118 }}>
              <label className="field-label">Time</label>
              <input type="time" className="detail-input" value={dueTime} disabled={!dueDate} title={dueDate ? 'Optional time' : 'Pick a date first'}
                onChange={e => setDueTime(e.target.value)} onBlur={save} />
            </div>
          </div>

          <div className="detail-row">
            <div className="detail-field flex-1">
              <label className="field-label">Repeat</label>
              <select className="detail-select" value={recurFreq}
                onChange={e => { const v = e.target.value as RecurrenceFreq | ''; setRecurFreq(v); updateTask(taskId, { recurrence: v ? { freq: v } : null }) }}>
                <option value="">Never</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div className="detail-field flex-1">
              <label className="field-label">Focus {!!task.focusMinutes && <span className="field-hint">({fmtMinutes(task.focusMinutes)} logged)</span>}</label>
              {focusingThis
                ? <button className="focus-start running" onClick={() => stopFocus(false)}><IconTimer /> Stop &amp; log</button>
                : <button className="focus-start" onClick={() => { save(); startFocus(taskId, 25) }} title={focus ? 'Replaces the running timer' : 'Start a 25-minute focus session'}><IconTimer /> Focus 25 min</button>}
            </div>
          </div>
          {recurFreq && !dueDate && <p className="field-hint" style={{ marginTop: -8, fontSize: 11.5, color: 'var(--color-text-muted)' }}>Set a due date so the repeat has an anchor — completing it will roll it to the next {recurFreq === 'daily' ? 'day' : recurFreq === 'weekly' ? 'week' : recurFreq === 'monthly' ? 'month' : 'year'}.</p>}

          <div className="detail-field">
            <label className="field-label">Priority</label>
            <div className="priority-picker">
              {(['low', 'medium', 'high', 'critical'] as Priority[]).map(p => (
                <button key={p} className={`priority-btn ${priority === p ? 'active' : ''}`}
                  style={{ '--p-color': PRIORITY_COLORS[p] } as React.CSSProperties}
                  onClick={() => { setPriority(p); updateTask(taskId, { priority: p }) }}>
                  {PRIORITY_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          <div className="detail-field">
            <label className="field-label">Description / Notes</label>
            <textarea className="detail-textarea" value={description} onChange={e => setDescription(e.target.value)} onBlur={save} placeholder="Add notes, details, links..." rows={5} />
          </div>

          <div className="detail-field">
            <label className="field-label">Checklist {subtasks.length > 0 && <span className="field-hint">({subtasks.filter(s => s.done).length}/{subtasks.length})</span>}</label>
            <div className="subtask-list">
              {[...openSubs, ...(showDone ? doneSubs : [])].map(st => (
                <div key={st.id} className={`subtask-row ${st.done ? 'done' : ''}`}>
                  <button className={`subtask-check ${st.done ? 'checked' : ''}`} onClick={() => toggleSubtask(st.id)}>
                    {st.done && <svg width="9" height="9" viewBox="0 0 12 12"><polyline points="2,6 5,9 10,3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                  </button>
                  <span className="subtask-title">{st.title}</span>
                  <button className="subtask-remove" onClick={() => removeSubtask(st.id)} title="Remove">×</button>
                </div>
              ))}
              {doneSubs.length > 0 && (
                <button className="subtask-done-toggle" onClick={() => setShowDone(v => !v)}>
                  <span style={{ display: 'inline-block', transform: showDone ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }}>▸</span>
                  {showDone ? 'Hide' : 'Show'} {doneSubs.length} completed
                </button>
              )}
              <input className="detail-input subtask-add" value={newSubtask} placeholder="+ Add a step, press Enter"
                onChange={e => setNewSubtask(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addSubtask() } }} />
            </div>
          </div>

          <div className="detail-field">
            <label className="field-label">Custom Color</label>
            <div className="color-row">
              <input type="color" className="color-picker" value={color || PRIORITY_COLORS[priority]} onChange={e => setColor(e.target.value)} onBlur={save} />
              {color && <button className="btn-ghost small" onClick={() => { setColor(''); updateTask(taskId, { color: null }) }}>Reset</button>}
            </div>
          </div>

          <div className="detail-field">
            <div className="reminder-header">
              <span className="field-label"><IconBell /> Reminder</span>
              <label className="toggle"><input type="checkbox" checked={reminderEnabled} onChange={e => { setReminderEnabled(e.target.checked); if (!e.target.checked) save() }} /><span className="toggle-track" /></label>
            </div>
            {reminderEnabled && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}>
                <input type="datetime-local" className="detail-input" value={reminderTime} onChange={e => setReminderTime(e.target.value)} onBlur={save} style={{ marginTop: 8 }} />
              </motion.div>
            )}
          </div>

          <div className="detail-field">
            <div className="reminder-header">
              <span className="field-label"><IconClock /> Future task</span>
              <label className="toggle"><input type="checkbox" checked={futureTask} onChange={e => {
                const on = e.target.checked
                setFutureTask(on)
                if (on) { if (!startDate) setStartDate(localDateStr(new Date().toISOString())) }
                else { setStartDate(''); updateTask(taskId, { startDate: null }) }
              }} /><span className="toggle-track" /></label>
            </div>
            {futureTask && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}>
                <label className="field-label" style={{ marginTop: 10, marginBottom: 5, display: 'block' }}>Begins on <span className="field-hint">(hidden until then unless "show future tasks" is on)</span></label>
                <input type="date" className="detail-input" value={startDate} onChange={e => setStartDate(e.target.value)} onBlur={save} />
              </motion.div>
            )}
          </div>
        </div>

        <div className="detail-footer">
          <button className="btn-primary" onClick={saveAndClose}>Save &amp; Close</button>
        </div>
      </motion.aside>
    </>
  )
}
