import { useMemo, useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Calendar, dateFnsLocalizer } from 'react-big-calendar'
import withDragAndDrop from 'react-big-calendar/lib/addons/dragAndDrop'
import 'react-big-calendar/lib/addons/dragAndDrop/styles.css'
import { format, parse, startOfWeek, getDay, addMonths, addDays, endOfWeek } from 'date-fns'
import { enUS } from 'date-fns/locale'
import { useStore } from '../../store/useStore'
import { PRIORITY_COLORS } from '../../constants'
import AddTaskModal from './AddTaskModal'
import { localDateStr, dueISO, formatTime, isOverdue } from '../../dates'
import type { Task } from '../../types'

const locales = { 'en-US': enUS }
const localizer = dateFnsLocalizer({ format, parse, startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 1 }), getDay, locales })
const DnDCalendar = withDragAndDrop(Calendar as any) as any

function parseToLocalNoon(iso: string): Date {
  return new Date(localDateStr(iso) + 'T12:00:00')
}

function heptagonPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = []
  for (let i = 0; i < 7; i++) {
    const a = (2 * Math.PI * i / 7) - Math.PI / 2
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`)
  }
  return pts.join(' ')
}
const HEPT_PTS = heptagonPoints(12, 12, 9.5)

interface CalEvent {
  id: string
  title: string
  start: Date
  end: Date
  allDay: boolean
  resource: { priority: string; color: string | null; isComplete: boolean; task: Task }
}

function EventComponent({ event }: { event: CalEvent }) {
  const { completeTask, selectTask } = useStore()
  const [hovered, setHovered] = useState(false)
  const [completing, setCompleting] = useState(false)

  const color = event.resource.color || PRIORITY_COLORS[event.resource.priority]

  const handleHeptagonClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (completing || event.resource.isComplete) return
    setCompleting(true)
    setTimeout(() => completeTask(event.id), 720)
  }

  return (
    <div
      className={`cal-event-inner ${isOverdue(event.resource.task) ? 'cal-event-overdue' : ''} ${event.resource.isComplete ? 'cal-event-done' : ''} ${hovered ? 'cal-event-hovered' : ''} ${completing ? 'cal-event-completing' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => selectTask(event.id)}
      style={{ background: color }}
    >
      <AnimatePresence>
        {hovered && !event.resource.isComplete && (
          <motion.button
            className={`heptagon-btn ${completing ? 'heptagon-completing' : ''}`}
            initial={{ opacity: 0, scale: 0.4, rotate: -200 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.3 }}
            transition={{ type: 'spring', damping: 14, stiffness: 280 }}
            onClick={handleHeptagonClick}
            title="Complete task"
          >
            <svg viewBox="0 0 24 24" width="16" height="16">
              <polygon points={HEPT_PTS} fill="rgba(0,0,0,0.35)" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
              {completing && (
                <motion.path d="M7.5,12 L10.5,15.5 L16.5,8.5" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.1, ease: 'easeOut' }} />
              )}
            </svg>
          </motion.button>
        )}
      </AnimatePresence>
      <span className="cal-event-title">
        {event.resource.task.dueTime && <span className="cal-event-time">{formatTime(event.resource.task.dueTime).replace(':00', '').replace(' ', '').toLowerCase()}</span>}
        {event.title}
      </span>
    </div>
  )
}

export default function CalendarView() {
  const { tasks, updateTask } = useStore()
  const [currentDate, setCurrentDate] = useState(new Date())
  const [calView, setCalView] = useState<'month' | 'week' | 'day'>('month')
  const [addModal, setAddModal] = useState<{ date: Date; time: string | null } | null>(null)

  // Timed tasks sit at their hour in Week/Day (45-min blocks); date-only tasks stay all-day
  const events: CalEvent[] = useMemo(() => tasks
    .filter(t => t.dueDate)
    .map(t => {
      const resource = { priority: t.priority, color: t.color, isComplete: t.isComplete, task: t }
      if (t.dueTime) {
        const start = new Date(t.dueDate!)
        return { id: t.id, title: t.title, start, end: new Date(start.getTime() + 45 * 60000), allDay: false, resource }
      }
      const d = parseToLocalNoon(t.dueDate!)
      return { id: t.id, title: t.title, start: d, end: d, allDay: true, resource }
    }), [tasks])

  const eventStyleGetter = (event: CalEvent) => {
    return {
      style: {
        backgroundColor: 'transparent',
        border: 'none',
        padding: 0,
        opacity: event.resource.isComplete ? 0.4 : 1
      }
    }
  }

  const handleSelectSlot = ({ start }: { start: Date }) => {
    // In Week/Day, a click inside the time grid (not the all-day row) carries a time
    const timed = calView !== 'month' && (start.getHours() !== 0 || start.getMinutes() !== 0)
    setAddModal({ date: start, time: timed ? format(start, 'HH:mm') : null })
  }

  const onEventDrop = ({ event, start, isAllDay }: { event: CalEvent; start: Date; isAllDay?: boolean }) => {
    const day = format(start, 'yyyy-MM-dd')
    const t = event.resource.task
    if (calView === 'month') {
      // Month cells have no time — keep the task's time (if any), change only the day
      updateTask(event.id, { dueDate: dueISO(day, t.dueTime || null) })
    } else if (isAllDay) {
      updateTask(event.id, { dueDate: dueISO(day), dueTime: null })
    } else {
      const tm = format(start, 'HH:mm')
      updateTask(event.id, { dueDate: dueISO(day, tm), dueTime: tm })
    }
  }

  const step = (dir: 1 | -1) => {
    setCurrentDate(d => {
      if (calView === 'month') return addMonths(d, dir)
      if (calView === 'week') return addDays(d, dir * 7)
      return addDays(d, dir)
    })
  }

  // Arrow keys navigate to the previous/next unit (month/week/day)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [calView])

  const periodLabel = (() => {
    if (calView === 'month') return format(currentDate, 'MMMM yyyy')
    if (calView === 'day') return format(currentDate, 'EEEE, MMMM d, yyyy')
    const ws = startOfWeek(currentDate, { weekStartsOn: 1 })
    const we = endOfWeek(currentDate, { weekStartsOn: 1 })
    const sameMonth = ws.getMonth() === we.getMonth()
    return sameMonth
      ? `${format(ws, 'MMM d')} – ${format(we, 'd, yyyy')}`
      : `${format(ws, 'MMM d')} – ${format(we, 'MMM d, yyyy')}`
  })()

  return (
    <div className="calendar-view">
      <div className="board-header">
        <h1 className="board-title">Calendar</h1>
        <div className="cal-view-toggle">
          {(['month', 'week', 'day'] as const).map(v => (
            <button key={v} className={`btn-ghost ${calView === v ? 'active' : ''}`} onClick={() => setCalView(v)}>
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="cal-nav-row">
        <button className="cal-nav-arrow" onClick={() => step(-1)} title="Previous">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <span className="cal-period-label">{periodLabel}</span>
        <button className="cal-nav-arrow" onClick={() => step(1)} title="Next">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>
      <div className="calendar-container">
        <DnDCalendar
          localizer={localizer}
          events={events}
          startAccessor="start"
          endAccessor="end"
          view={calView}
          onView={(v: string) => setCalView(v as any)}
          date={currentDate}
          onNavigate={setCurrentDate}
          eventPropGetter={eventStyleGetter}
          components={{ event: EventComponent as any }}
          toolbar={false}
          selectable
          onSelectSlot={handleSelectSlot}
          draggableAccessor={() => true}
          resizableAccessor={() => false}
          onEventDrop={onEventDrop}
          scrollToTime={new Date(1970, 0, 1, 7, 0)}
          culture="en-US"
        />
      </div>

      <AnimatePresence>
        {addModal && <AddTaskModal date={addModal.date} time={addModal.time} onClose={() => setAddModal(null)} />}
      </AnimatePresence>
    </div>
  )
}
