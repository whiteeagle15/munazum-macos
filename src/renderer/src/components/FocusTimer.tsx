import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useStore } from '../store/useStore'

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function chime() {
  try {
    const ctx = new AudioContext()
    ;[0, 0.22, 0.44].forEach((t, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = [660, 880, 990][i]
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.5)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.55)
    })
  } catch { /* no audio */ }
}

/** Floating focus-timer pill (bottom right) while a focus session is running. */
export default function FocusTimer() {
  const { focus, tasks, pauseFocus, resumeFocus, stopFocus, selectTask, setView } = useStore()
  const [, tick] = useState(0)

  useEffect(() => {
    if (!focus?.endsAt) return
    const iv = setInterval(() => {
      tick(n => n + 1)
      const f = useStore.getState().focus
      if (f?.endsAt && f.endsAt <= Date.now()) {
        const t = useStore.getState().tasks.find(x => x.id === f.taskId)
        stopFocus(true)
        chime()
        try { new Notification('Focus session done', { body: `${Math.round(f.durationMs / 60000)} minutes on “${t?.title || 'task'}”. Take a break!`, silent: true }) } catch { /* ignore */ }
      }
    }, 500)
    return () => clearInterval(iv)
  }, [focus?.endsAt])

  const task = focus ? tasks.find(t => t.id === focus.taskId) : null
  const remaining = focus ? (focus.endsAt ? focus.endsAt - Date.now() : focus.remainingMs) : 0
  const pct = focus ? 1 - remaining / focus.durationMs : 0
  const R = 15, C = 2 * Math.PI * R

  return (
    <AnimatePresence>
      {focus && (
        <motion.div className={`focus-pill ${focus.endsAt ? '' : 'paused'}`} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>
          <svg width="38" height="38" viewBox="0 0 38 38" className="focus-ring">
            <circle cx="19" cy="19" r={R} fill="none" stroke="var(--color-border)" strokeWidth="3" />
            <circle cx="19" cy="19" r={R} fill="none" stroke="var(--color-primary)" strokeWidth="3" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 19 19)" />
          </svg>
          <div className="focus-info" onClick={() => { setView('board'); selectTask(focus.taskId) }} title="Open task">
            <span className="focus-time">{fmt(remaining)}</span>
            <span className="focus-task">{task?.title || 'Task'}</span>
          </div>
          {focus.endsAt
            ? <button className="focus-btn" onClick={pauseFocus} title="Pause">❚❚</button>
            : <button className="focus-btn" onClick={resumeFocus} title="Resume">▶</button>}
          <button className="focus-btn" onClick={() => stopFocus(false)} title="Stop and log time">■</button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
