import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useStore } from '../store/useStore'

interface Fired { taskId: string; taskTitle: string }

// In-app companion to the system notification: snooze or dismiss a fired reminder.
export default function ReminderToast() {
  const { updateTask, tasks, selectTask, setView } = useStore()
  const [queue, setQueue] = useState<Fired[]>([])

  useEffect(() => {
    window.electronAPI?.onReminder?.((data) => {
      setQueue(q => (q.some(x => x.taskId === data.taskId) ? q : [...q, data]))
    })
    const unsubSnoozed = window.electronAPI?.onReminderSnoozed?.(({ taskId, time }) => {
      const t = useStore.getState().tasks.find(x => x.id === taskId)
      if (t) {
        updateTask(taskId, { reminder: { enabled: true, time } })
      }
      setQueue(q => q.filter(x => x.taskId !== taskId))
    })
    return () => unsubSnoozed?.()
  }, [])

  const dismiss = (taskId: string) => setQueue(q => q.filter(x => x.taskId !== taskId))

  const snooze = (taskId: string, minutes: number) => {
    const t = tasks.find(t => t.id === taskId)
    if (t) {
      updateTask(taskId, { reminder: { enabled: true, time: new Date(Date.now() + minutes * 60000).toISOString() } })
    }
    dismiss(taskId)
  }

  const openTask = (taskId: string) => {
    if (tasks.some(t => t.id === taskId)) {
      setView('board')
      selectTask(taskId)
    }
    dismiss(taskId)
  }

  return (
    <div className="reminder-toasts">
      <AnimatePresence>
        {queue.map(item => (
          <motion.div key={item.taskId} className="reminder-toast" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>
            <div className="reminder-toast-main">
              <span className="reminder-toast-bell">🔔</span>
              <button className="reminder-toast-title" onClick={() => openTask(item.taskId)} title="Open task">{item.taskTitle || 'Task reminder'}</button>
              <button className="reminder-toast-x" onClick={() => dismiss(item.taskId)} title="Dismiss">×</button>
            </div>
            <div className="reminder-toast-actions">
              <span>Snooze:</span>
              <button className="btn-ghost small" onClick={() => snooze(item.taskId, 10)}>10 min</button>
              <button className="btn-ghost small" onClick={() => snooze(item.taskId, 30)}>30 min</button>
              <button className="btn-ghost small" onClick={() => snooze(item.taskId, 60)}>1 hour</button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
