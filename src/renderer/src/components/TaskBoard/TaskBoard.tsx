import { useRef, useState, useEffect, useLayoutEffect } from 'react'
import { useStore } from '../../store/useStore'
import { isMac } from '../../platform'
import TaskGroup from './TaskGroup'
import StickyNote from './StickyNote'
import ContextMenu, { type MenuItem } from '../ContextMenu'
import { useReview } from '../WeeklyReview'

const IconNote = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3z"/><polyline points="15 3 15 9 21 9"/></svg>
const IconReview = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>

const IconMinus = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
const IconPlus = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>

const clampZoom = (z: number) => Math.min(1.5, Math.max(0.4, Math.round(z * 100) / 100))

export default function TaskBoard() {
  const { groups, addGroup, settings, updateSettings, stickies, addSticky } = useStore()
  const innerRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const lastGesture = useRef(0)
  // Groups that existed when the board opened — only groups added after this may auto-slide
  const initialGroupIds = useRef<Set<string> | null>(null)
  if (!initialGroupIds.current && useStore.getState().isLoaded) initialGroupIds.current = new Set(groups.map(g => g.id))
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [newStickyId, setNewStickyId] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const openReview = useReview(s => s.setOpen)

  /** Convert a viewport point to canvas coordinates. */
  const toCanvas = (cx: number, cy: number) => {
    const rect = innerRef.current!.getBoundingClientRect()
    return { x: Math.max(0, (cx - rect.left) / zoom - 12), y: Math.max(0, (cy - rect.top) / zoom - 12) }
  }

  /** A spot in the currently visible part of the board. */
  const visibleSpot = () => {
    const el = scrollRef.current
    if (!el) return { x: 40, y: 40 }
    return { x: el.scrollLeft / zoom + 60, y: el.scrollTop / zoom + 40 }
  }

  const newSticky = (p: { x: number; y: number }) => {
    const st = addSticky(p)
    setNewStickyId(st.id)
  }

  const onCanvasContext = (e: React.MouseEvent) => {
    if (e.target !== e.currentTarget) return
    e.preventDefault()
    if (pendingId) setPendingId(null)
    const p = toCanvas(e.clientX, e.clientY)
    const items: MenuItem[] = [
      { label: 'New group here', onClick: () => { const g = addGroup('', p); setPendingId(g.id) } },
      { label: 'New sticky note here', onClick: () => newSticky(p) }
    ]
    setMenu({ x: e.clientX, y: e.clientY, items })
  }

  const zoom = settings.boardZoom ?? 1
  const setZoom = (z: number) => updateSettings({ boardZoom: clampZoom(z) })

  const sorted = [...groups].sort((a, b) => a.order - b.order)

  // Click empty canvas space → create a new group there, ready to be named.
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (e.target !== e.currentTarget) return
    if (Date.now() - lastGesture.current < 250) return
    if (pendingId) { setPendingId(null); return }
    if (document.activeElement instanceof HTMLTextAreaElement && document.activeElement.closest('.sticky')) {
      document.activeElement.blur(); return
    }
    const g = addGroup('', toCanvas(e.clientX, e.clientY))
    setPendingId(g.id)
  }

  // Plain wheel scrolls the board; Ctrl/Cmd + wheel (or trackpad pinch) zooms toward the cursor
  const pendingFocal = useRef<{ mx: number; my: number; cx: number; cy: number } | null>(null)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !(isMac && e.metaKey)) return
      e.preventDefault()
      const z = settings.boardZoom ?? 1
      const nz = clampZoom(z + (e.deltaY < 0 ? 0.1 : -0.1))
      if (nz === z) return
      const rect = el.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      pendingFocal.current = { mx, my, cx: (el.scrollLeft + mx) / z, cy: (el.scrollTop + my) / z }
      setZoom(nz)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [settings.boardZoom])

  // After a zoom change, keep the point under the cursor stationary
  useLayoutEffect(() => {
    const el = scrollRef.current
    const f = pendingFocal.current
    if (!el || !f) return
    pendingFocal.current = null
    el.scrollLeft = f.cx * zoom - f.mx
    el.scrollTop = f.cy * zoom - f.my
  }, [zoom])

  const maxRight = Math.max(
    sorted.reduce((m, g) => Math.max(m, (g.x ?? 0) + (g.w ?? 380)), 0),
    stickies.reduce((m, s) => Math.max(m, s.x + s.w), 0))
  const maxBottom = Math.max(
    sorted.reduce((m, g) => Math.max(m, (g.y ?? 0) + (g.h ?? 260)), 0),
    stickies.reduce((m, s) => Math.max(m, s.y + s.h), 0))
  // Extra bottom room: groups auto-grow taller than their stored height to fit tasks
  const canvasW = Math.max(1100, maxRight + 400)
  const canvasH = Math.max(650, maxBottom + 450)

  return (
    <div className="task-board-wrap">
      <div className="board-header">
        <h1 className="board-title">Task Board</h1>
        <span className="board-hint-msg">Click anywhere to create a new group!</span>
        <div className="board-tools">
          <button className="board-tool" onClick={() => newSticky(visibleSpot())} title="Add a sticky note"><IconNote /> Note</button>          <button className="board-tool" onClick={() => openReview(true)} title="Weekly review"><IconReview /> Review</button>
        </div>
      </div>

      <div ref={scrollRef} className="board-scroll">
        <div className="board-canvas" style={{ width: canvasW * zoom, height: canvasH * zoom }}>
          <div
            ref={innerRef}
            className="board-canvas-inner"
            style={{ width: canvasW, height: canvasH, transform: `scale(${zoom})` }}
            onClick={handleCanvasClick}
            onContextMenu={onCanvasContext}
          >
            {sorted.map(group => (
              <TaskGroup
                key={group.id}
                group={group}
                autoEdit={group.id === pendingId}
                isNew={!!initialGroupIds.current && !initialGroupIds.current.has(group.id)}
                onResolve={() => setPendingId(null)}
                onGesture={() => { lastGesture.current = Date.now() }}
              />
            ))}
            {stickies.map(st => (
              <StickyNote key={st.id} sticky={st} autoFocus={st.id === newStickyId}
                onGesture={() => { lastGesture.current = Date.now() }} />
            ))}
            {sorted.length === 0 && stickies.length === 0 && (
              <div className="board-canvas-hint">Click anywhere to create a group</div>
            )}
          </div>
        </div>
      </div>

      <div className="board-zoom">
        <button className="board-zoom-btn" onClick={() => setZoom(zoom - 0.1)} title="Zoom out"><IconMinus /></button>
        <button className="board-zoom-pct" onClick={() => setZoom(1)} title="Reset zoom">{Math.round(zoom * 100)}%</button>
        <button className="board-zoom-btn" onClick={() => setZoom(zoom + 0.1)} title="Zoom in"><IconPlus /></button>
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
    </div>
  )
}
