import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useStore } from '../../store/useStore'
import { PRIORITY_COLORS } from '../../constants'
import { format, isToday, isTomorrow } from 'date-fns'
import { isOverdue, formatTime } from '../../dates'
import type { Task } from '../../types'

interface Props {
  task: Task
  onGesture?: () => void
}

function DueBadge({ task }: { task: Task }) {
  const d = new Date(task.dueDate!)
  const overdue = isOverdue(task)
  const today = isToday(d)
  const tomorrow = isTomorrow(d)
  const label = (today ? 'Today' : tomorrow ? 'Tomorrow' : format(d, 'MMM d')) + (task.dueTime ? ` · ${formatTime(task.dueTime)}` : '')
  return (
    <span className={`due-badge ${overdue ? 'overdue' : today ? 'today' : ''}`}>
      {label}
    </span>
  )
}

const fmtMinutes = (m: number) => m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ''}`.trim() : `${m}m`

const IconRepeat = () => <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>

export default function TaskItem({ task, onGesture }: Props) {
  const { completeTask, uncompleteTask, selectTask, selectedTaskId, moveTask } = useStore()
  const focusing = useStore(s => s.focus?.taskId === task.id)
  const overdue = isOverdue(task)
  const [completing, setCompleting] = useState(false)
  const [visible, setVisible] = useState(true)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const suppressClick = useRef(false)

  const isSelected = selectedTaskId === task.id
  const priorityColor = task.color || PRIORITY_COLORS[task.priority]
  const isRecurring = !!(task.recurrence && task.dueDate)
  const subDone = task.subtasks?.filter(s => s.done).length ?? 0
  const subTotal = task.subtasks?.length ?? 0

  const handleComplete = () => {
    if (task.isComplete) {
      uncompleteTask(task.id)
      return
    }
    setCompleting(true)
    setTimeout(() => {
      completeTask(task.id)
      if (isRecurring) {
        // The live task rolled to its next occurrence — reappear with the new date
        setTimeout(() => setCompleting(false), 350)
      } else {
        setTimeout(() => setVisible(false), 50)
      }
    }, 500)
  }

  useEffect(() => {
    if (!task.isComplete) {
      setCompleting(false)
      setVisible(true)
    }
  }, [task.isComplete])

  // Drag a task onto another group (or within its own group) to move / reorder it.
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('.task-check')) return
    const sx = e.clientX, sy = e.clientY
    let started = false
    const move = (ev: PointerEvent) => {
      if (!started && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return
      started = true
      setDrag({ x: ev.clientX, y: ev.clientY })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (!started) return
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
      const groupEl = el?.closest('[data-group-id]') as HTMLElement | null
      const destGroupId = groupEl?.getAttribute('data-group-id') || null
      if (destGroupId) {
        // Destination list = incomplete tasks of that group, in visual order, minus the dragged one
        const state = useStore.getState()
        const destTasks = state.tasks
          .filter(t => t.groupId === destGroupId && !t.isComplete && t.id !== task.id)
          .sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.createdAt.localeCompare(b.createdAt))
        const targetEl = el?.closest('[data-task-id]') as HTMLElement | null
        const targetId = targetEl?.getAttribute('data-task-id')
        let insertAt = destTasks.length
        if (targetId && targetId !== task.id) {
          const idx = destTasks.findIndex(t => t.id === targetId)
          if (idx !== -1) {
            const r = targetEl!.getBoundingClientRect()
            insertAt = ev.clientY < r.top + r.height / 2 ? idx : idx + 1
          }
        }
        const orderedIds = destTasks.map(t => t.id)
        orderedIds.splice(insertAt, 0, task.id)
        if (destGroupId !== task.groupId || orderedIds.join() !== [...destTasks.map(t => t.id)].join()) {
          moveTask(task.id, destGroupId, orderedIds)
        }
      }
      setDrag(null)
      suppressClick.current = true
      setTimeout(() => { suppressClick.current = false }, 60)
      onGesture?.()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const onClick = () => {
    if (suppressClick.current) return
    selectTask(isSelected ? null : task.id)
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          layout
          data-task-id={task.id}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: drag ? 0.4 : (completing ? 0 : 1), x: completing ? -20 : 0, height: 'auto' }}
          exit={{ opacity: 0, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }}
          transition={{ duration: completing ? 0.4 : 0.2 }}
          className={`task-item ${isSelected ? 'selected' : ''} ${completing ? 'completing' : ''} ${drag ? 'dragging' : ''} ${overdue && !completing ? 'overdue' : ''} ${focusing ? 'focusing' : ''}`}
          style={{ borderLeftColor: priorityColor }}
          onPointerDown={onPointerDown}
          onClick={onClick}
        >
          <button
            className={`task-check ${task.isComplete ? 'checked' : ''} ${completing ? 'completing' : ''}`}
            onClick={(e) => { e.stopPropagation(); handleComplete() }}
            title={task.isComplete ? 'Mark incomplete' : (isRecurring ? 'Complete — rolls to next occurrence' : 'Complete task')}
          >
            {(task.isComplete || completing) && (
              <motion.svg width="10" height="10" viewBox="0 0 12 12" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
                <polyline points="2,6 5,9 10,3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </motion.svg>
            )}
          </button>

          <div className="task-body">
            <div className="task-title-row">
              <span className={`task-title ${completing || task.isComplete ? 'struck' : ''} ${!task.title ? 'task-title-empty' : ''}`}>
                {task.title || 'New Task'}
              </span>
              {completing && (
                <motion.div
                  className="strike-line"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.35, ease: 'easeInOut' }}
                />
              )}
            </div>
            {(task.dueDate || isRecurring || subTotal > 0 || !!task.focusMinutes || focusing) && (
              <div className="task-meta">
                {task.dueDate && <DueBadge task={task} />}
                {(!!task.focusMinutes || focusing) && <span className={`focus-badge ${focusing ? 'live' : ''}`} title="Time logged with the focus timer">⏱ {fmtMinutes(task.focusMinutes || 0)}</span>}
                {isRecurring && <span className="recur-badge" title={`Repeats ${task.recurrence!.freq}`}><IconRepeat /></span>}
                {subTotal > 0 && <span className={`subtask-badge ${subDone === subTotal ? 'all-done' : ''}`}>{subDone}/{subTotal}</span>}
              </div>
            )}
          </div>

          <span className="priority-dot" style={{ background: priorityColor }} title={task.priority} />
        </motion.div>
      )}

      {drag && createPortal(
        <div className="task-drag-ghost" style={{ left: drag.x + 12, top: drag.y + 8 }}>
          <span className="priority-dot" style={{ background: priorityColor }} />
          <span>{task.title || 'New Task'}</span>
        </div>,
        document.body
      )}
    </AnimatePresence>
  )
}
