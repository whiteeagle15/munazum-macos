import { useEffect, useRef, useState } from 'react'
import { motion, useAnimationControls } from 'framer-motion'
import { useStore } from '../../store/useStore'
import { resolveCollisions, overlapsAny } from '../../boardCollision'
import ContextMenu from '../ContextMenu'
import { toastUndo } from '../UndoToast'
import type { Sticky } from '../../types'

export const STICKY_COLORS = ['#F5D76E', '#F2A65A', '#EF8A8A', '#9ED39B', '#8EC5F0', '#C3A6EE', '#E8E3D9']

const MIN_W = 150
const MIN_H = 110

interface Props { sticky: Sticky; onGesture?: () => void; autoFocus?: boolean }

export default function StickyNote({ sticky, onGesture, autoFocus }: Props) {
  const { updateSticky, deleteSticky, restoreSticky, settings } = useStore()
  const zoom = settings.boardZoom ?? 1
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: sticky.x, y: sticky.y })
  const [size, setSize] = useState({ w: sticky.w, h: sticky.h })
  const [text, setText] = useState(sticky.text)
  const [active, setActive] = useState(false)
  const [snapping, setSnapping] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [crumpling, setCrumpling] = useState(false)
  const controls = useAnimationControls()
  const creaseControls = useAnimationControls()
  const displaceRef = useRef<SVGFEDisplacementMapElement>(null)

  // A note created on top of something slides to the nearest free spot
  useEffect(() => {
    const t = setTimeout(() => {
      const s = useStore.getState().stickies.find(x => x.id === sticky.id)
      if (s && ref.current && overlapsAny(ref.current, s.x, s.y)) snap(s.x, s.y)
    }, 60)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => { if (!active) setPos({ x: sticky.x, y: sticky.y }) }, [sticky.x, sticky.y])
  useEffect(() => { if (!active) setSize({ w: sticky.w, h: sticky.h }) }, [sticky.w, sticky.h])
  useEffect(() => { setText(sticky.text) }, [sticky.text])

  // Debounced text save
  useEffect(() => {
    if (text === sticky.text) return
    const t = setTimeout(() => updateSticky(sticky.id, { text }), 400)
    return () => clearTimeout(t)
  }, [text])

  const snap = (x: number, y: number, extra?: Partial<Sticky>) => {
    const p = resolveCollisions(ref.current, Math.max(0, x), Math.max(0, y))
    setSnapping(true); setPos(p)
    setTimeout(() => setSnapping(false), 240)
    updateSticky(sticky.id, { x: p.x, y: p.y, ...(extra || {}) })
  }

  const startMove = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    const sx = e.clientX, sy = e.clientY, ox = pos.x, oy = pos.y
    let moved = false
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 4) return
      if (!moved) { moved = true; setActive(true) }
      setPos({ x: Math.max(0, ox + (ev.clientX - sx) / zoom), y: Math.max(0, oy + (ev.clientY - sy) / zoom) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      if (!moved) return
      setActive(false)
      snap(ox + (ev.clientX - sx) / zoom, oy + (ev.clientY - sy) / zoom)
      onGesture?.()
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation()
    const sx = e.clientX, sy = e.clientY, o = { ...size }
    const latest = { ...o }
    setActive(true)
    const move = (ev: PointerEvent) => {
      latest.w = Math.max(MIN_W, o.w + (ev.clientX - sx) / zoom)
      latest.h = Math.max(MIN_H, o.h + (ev.clientY - sy) / zoom)
      setSize({ ...latest })
    }
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      setActive(false)
      snap(pos.x, pos.y, { w: latest.w, h: latest.h })
      onGesture?.()
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  // Scrunch the note into a paper ball, toss it, then delete (with undo)
  const remove = async () => {
    if (crumpling) return
    const snapshot = { ...useStore.getState().stickies.find(s => s.id === sticky.id)!, text }
    setCrumpling(true)
    ;(document.activeElement as HTMLElement | null)?.blur?.()

    // Ramp the wrinkle distortion up while the paper balls up
    const DUR = 1000
    const t0 = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / DUR)
      const wrinkle = p < 0.55 ? (p / 0.55) * 26 : 26
      displaceRef.current?.setAttribute('scale', String(wrinkle))
      if (p < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)

    const times = [0, 0.08, 0.2, 0.32, 0.45, 0.56, 0.68, 0.84, 1]
    const ease = [0.36, 0.66, 0.04, 1] as const
    await Promise.all([
      controls.start({
        scaleX: [1, 0.93, 0.78, 0.6, 0.4, 0.26, 0.24, 0.16, 0],
        scaleY: [1, 0.97, 0.72, 0.54, 0.37, 0.26, 0.24, 0.16, 0],
        rotate: [-0.6, 3, -7, 11, -16, 26, 45, 90, 150],
        borderRadius: ['4px', '6px', '16px', '26px', '36%', '50%', '50%', '50%', '50%'],
        x: [0, 0, 2, -3, 2, 0, 18, 46, 80],
        y: [0, 0, 4, 8, 12, 12, -34, 30, 150],
        opacity: [1, 1, 1, 1, 1, 1, 1, 0.85, 0],
        transition: { duration: DUR / 1000, ease, times }
      }),
      creaseControls.start({
        opacity: [0, 0.35, 0.6, 0.8, 0.95, 1, 1, 1, 1],
        transition: { duration: DUR / 1000, times }
      })
    ])
    deleteSticky(sticky.id)
    toastUndo('Sticky note deleted', () => restoreSticky(snapshot))
  }

  return (
    <div
      ref={ref}
      className={`sticky-pos ${snapping ? 'snapping' : ''} ${active ? 'active' : ''} ${crumpling ? 'crumpling' : ''}`}
      style={{ left: pos.x, top: pos.y, width: size.w, height: size.h, zIndex: active || crumpling ? 50 : 2 }}
      onContextMenu={e => { e.preventDefault(); e.stopPropagation(); if (!crumpling) setMenu({ x: e.clientX, y: e.clientY }) }}
    >
      <svg style={{ position: 'absolute', width: 0, height: 0 }} aria-hidden>
        <defs>
          <filter id={`scrunch-${sticky.id}`} x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="3" seed="7" result="noise" />
            <feDisplacementMap ref={displaceRef} in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      <motion.div
        className="sticky"
        animate={controls}
        style={{ background: sticky.color, filter: crumpling ? `url(#scrunch-${sticky.id})` : undefined }}
      >
        <motion.div className="sticky-creases" initial={{ opacity: 0 }} animate={creaseControls} />
        <div className="sticky-bar" onPointerDown={startMove} title="Drag to move · right-click for options">
          <span className="sticky-pin" />
          <button className="sticky-x" onClick={remove} title="Delete note">×</button>
        </div>
        <textarea
          className="sticky-text"
          value={text}
          autoFocus={autoFocus}
          placeholder="Write a note…"
          onChange={e => setText(e.target.value)}
          onBlur={() => { if (text !== sticky.text) updateSticky(sticky.id, { text }) }}
          onKeyDown={e => { if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur(); e.stopPropagation() }}
        />
        <div className="sticky-rz" onPointerDown={startResize} />
      </motion.div>

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
          { heading: 'Sticky note' },
          { swatches: STICKY_COLORS, current: sticky.color, onPick: c => updateSticky(sticky.id, { color: c || STICKY_COLORS[0] }) },
          { separator: true },
          { label: 'Delete note', danger: true, onClick: remove }
        ]} />
      )}
    </div>
  )
}
