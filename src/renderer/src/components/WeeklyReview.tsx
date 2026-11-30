import { useEffect } from 'react'
import { create } from 'zustand'
import { motion, AnimatePresence } from 'framer-motion'
import { format } from 'date-fns'
import { useStore } from '../store/useStore'
import { isOverdue, localDateStr, dueISO } from '../dates'
import { PRIORITY_COLORS } from '../constants'

export const useReview = create<{ open: boolean; setOpen: (v: boolean) => void }>(set => ({
  open: false,
  setOpen: (open) => set({ open })
}))

const DAY = 86400000

/** Local date string of this week's Sunday. */
const thisSunday = () => { const d = new Date(); d.setDate(d.getDate() - d.getDay()); return localDateStr(d.toISOString()) }

export default function WeeklyReview() {
  const { open, setOpen } = useReview()
  const { tasks, groups, settings, updateSettings, updateTask, selectTask, setView, isLoaded } = useStore()

  // Auto-show once every Sunday
  useEffect(() => {
    if (!isLoaded) return
    if (new Date().getDay() === 0 && settings.lastReviewWeek !== thisSunday()) {
      const t = setTimeout(() => setOpen(true), 1200)
      return () => clearTimeout(t)
    }
    return undefined
  }, [isLoaded])

  const close = () => {
    setOpen(false)
    if (new Date().getDay() === 0) updateSettings({ lastReviewWeek: thisSunday() })
  }

  const now = Date.now()
  const groupName = (id: string | null) => groups.find(g => g.id === id)?.name || ''
  const finished = tasks.filter(t => t.isComplete && t.completedAt && now - new Date(t.completedAt).getTime() < 7 * DAY)
    .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!))
  const slipped = tasks.filter(t => isOverdue(t)).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
  const todayStr = localDateStr(new Date().toISOString())
  const weekEnd = localDateStr(new Date(now + 7 * DAY).toISOString())
  const upcoming = tasks.filter(t => !t.isComplete && t.dueDate && !isOverdue(t) && localDateStr(t.dueDate) <= weekEnd)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
  const focusTotal = tasks.reduce((m, t) => m + (t.focusMinutes || 0), 0)

  const tomorrowStr = localDateStr(new Date(now + DAY).toISOString())
  const moveToTomorrow = (id: string) => {
    const t = tasks.find(x => x.id === id)
    if (t) updateTask(id, { dueDate: dueISO(tomorrowStr, t.dueTime) })
  }
  const moveAll = () => slipped.forEach(t => moveToTomorrow(t.id))
  const open_ = (id: string) => { close(); setView('board'); setTimeout(() => selectTask(id), 50) }

  const Row = ({ t, action }: { t: typeof tasks[number]; action?: React.ReactNode }) => (
    <div className="review-row">
      <span className="priority-dot" style={{ background: t.color || PRIORITY_COLORS[t.priority] }} />
      <button className="review-title" onClick={() => open_(t.id)}>{t.title || 'Untitled'}</button>
      <span className="review-sub">{groupName(t.groupId)}</span>
      {t.dueDate && <span className="review-date">{format(new Date(t.dueDate), 'EEE MMM d')}</span>}
      {action}
    </div>
  )

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
          <motion.div className="review-modal" initial={{ y: 24, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 16, opacity: 0 }}>
            <div className="review-head">
              <div>
                <h2>Weekly review</h2>
                <p>{format(new Date(now - 6 * DAY), 'MMM d')} – {format(new Date(), 'MMM d')}</p>
              </div>
              <button className="icon-btn" onClick={close} title="Close">×</button>
            </div>

            <div className="review-stats">
              <div><b>{finished.length}</b><span>finished</span></div>
              <div className={slipped.length ? 'bad' : ''}><b>{slipped.length}</b><span>overdue</span></div>
              <div><b>{upcoming.length}</b><span>due this week</span></div>
              <div><b>{Math.round(focusTotal / 6) / 10}h</b><span>focused (all time)</span></div>
            </div>

            <div className="review-body">
              <section>
                <h3>Finished this week</h3>
                {finished.length ? finished.slice(0, 40).map(t => <Row key={t.id} t={t} />) : <p className="review-empty">Nothing finished yet. Next week!</p>}
              </section>
              <section>
                <h3>
                  Slipped
                  {slipped.length > 1 && <button className="review-link" onClick={moveAll}>Move all to tomorrow</button>}
                </h3>
                {slipped.length ? slipped.map(t => <Row key={t.id} t={t} action={<button className="review-btn" onClick={() => moveToTomorrow(t.id)}>→ Tomorrow</button>} />) : <p className="review-empty">Nothing overdue. Nice.</p>}
              </section>
              <section>
                <h3>Coming up</h3>
                {upcoming.length ? upcoming.map(t => <Row key={t.id} t={t} />) : <p className="review-empty">No due dates in the next 7 days.</p>}
              </section>
            </div>
            <div className="review-foot">
              <span>{todayStr === thisSunday() ? 'Shown every Sunday.' : 'Opens on its own every Sunday.'}</span>
              <button className="btn-primary" onClick={close}>Done</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
