import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence, useAnimationControls } from 'framer-motion'
import { useStore } from '../../store/useStore'
import TaskItem from './TaskItem'
import ContextMenu, { SWATCHES } from '../ContextMenu'
import { toastUndo } from '../UndoToast'
import { resolveCollisions, overlapsAny } from '../../boardCollision'
import type { TaskGroup as TaskGroupType } from '../../types'

interface Props { group: TaskGroupType; onGesture?: () => void; autoEdit?: boolean; onResolve?: () => void; isNew?: boolean }

const MIN_W = 240
const MIN_H = 130

const IconGrip = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>
const IconChevron = ({ open }: { open: boolean }) => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ transform: open ? 'rotate(90deg)' : 'rotate(0)', transition: 'transform 0.2s' }}><polyline points="9 18 15 12 9 6"/></svg>
const IconPlus = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
const IconTrash = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
const IconCheck = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>

export default function TaskGroup({ group, onGesture, autoEdit, onResolve, isNew }: Props) {
  const { tasks, addTask, updateGroup, deleteGroup, completeGroup, settings, duplicateGroup, restoreGroup } = useStore()
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [isOpen, setIsOpen] = useState(!group.isCollapsed)
  const [editingName, setEditingName] = useState(!!autoEdit)
  const [nameVal, setNameVal] = useState(autoEdit ? '' : group.name)
  const [crumpling, setCrumpling] = useState(false)
  const [gone, setGone] = useState(false)
  const controls = useAnimationControls()

  const dX = 24 + (group.order % 3) * 404
  const dY = 24 + Math.floor(group.order / 3) * 280
  const [pos, setPos] = useState({ x: group.x ?? dX, y: group.y ?? dY })
  const [size, setSize] = useState({ w: group.w ?? 380, h: group.h ?? 260 })
  const [dragging, setDragging] = useState(false)
  const [resizing, setResizing] = useState(false)
  const [snapping, setSnapping] = useState(false)
  const posRef = useRef<HTMLDivElement>(null)
  const zoom = settings.boardZoom ?? 1

  useEffect(() => { if (!dragging && !resizing) setPos({ x: group.x ?? dX, y: group.y ?? dY }) }, [group.x, group.y])
  useEffect(() => { if (!resizing) setSize({ w: group.w ?? 380, h: group.h ?? 260 }) }, [group.w, group.h])

  const now = new Date()
  const groupTasks = tasks.filter(t =>
    t.groupId === group.id && !t.isComplete &&
    (settings.showFutureTasks || !t.startDate || new Date(t.startDate) <= now)
  ).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.createdAt.localeCompare(b.createdAt))
  const completedCount = tasks.filter(t => t.groupId === group.id && t.isComplete).length
  const totalCount = tasks.filter(t => t.groupId === group.id).length
  const allDone = totalCount > 0 && completedCount === totalCount

  const snapTo = (x: number, y: number, extra?: Partial<{ w: number; h: number }>) => {
    const solved = resolveCollisions(posRef.current, Math.max(0, x), Math.max(0, y))
    setSnapping(true)
    setPos(solved)
    setTimeout(() => setSnapping(false), 240)
    updateGroup(group.id, { x: solved.x, y: solved.y, ...(extra || {}) })
  }

  // A group created on top of something (e.g. a duplicate) slides to a free spot
  // (only for groups created this session — saved positions are never shuffled on load)
  useEffect(() => {
    if (!isNew) return undefined
    const t = setTimeout(() => {
      if (posRef.current && overlapsAny(posRef.current, pos.x, pos.y)) snapTo(pos.x, pos.y)
    }, 60)
    return () => clearTimeout(t)
  }, [])

  // Drag-to-move from the header (ignores buttons/inputs, with a small threshold so
  // plain clicks / double-click-to-rename still work).
  const startMove = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement
    if (t.closest('button, input')) return
    const sx = e.clientX, sy = e.clientY, ox = pos.x, oy = pos.y
    let moved = false
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 4) return
      if (!moved) { moved = true; setDragging(true) }
      setPos({ x: Math.max(0, ox + (ev.clientX - sx) / zoom), y: Math.max(0, oy + (ev.clientY - sy) / zoom) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      if (moved) {
        setDragging(false)
        snapTo(ox + (ev.clientX - sx) / zoom, oy + (ev.clientY - sy) / zoom)
        onGesture?.()
      }
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  // Resize from any edge or corner (dir = combination of n/s/e/w).
  // Southward math starts from the LIVE height so the handle tracks the
  // auto-grown bottom edge, not the smaller stored minimum.
  const startResize = (dir: string) => (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation()
    const sx = e.clientX, sy = e.clientY
    const liveH = posRef.current ? posRef.current.offsetHeight : size.h
    const o = { x: pos.x, y: pos.y, w: size.w, h: liveH }
    const latest = { ...o }
    setResizing(true)
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / zoom, dy = (ev.clientY - sy) / zoom
      let { x, y, w, h } = o
      if (dir.includes('e')) w = Math.max(MIN_W, o.w + dx)
      if (dir.includes('s')) h = Math.max(MIN_H, o.h + dy)
      if (dir.includes('w')) { w = Math.max(MIN_W, o.w - dx); x = o.x + (o.w - w) }
      if (dir.includes('n')) { h = Math.max(MIN_H, o.h - dy); y = o.y + (o.h - h) }
      latest.x = x; latest.y = y; latest.w = w; latest.h = h
      setPos({ x, y }); setSize({ w, h })
    }
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      setResizing(false)
      snapTo(latest.x, latest.y, { w: latest.w, h: latest.h })
      onGesture?.()
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  const handleCrumple = async () => {
    if (crumpling) return
    setCrumpling(true)
    await controls.start({
      scale: [1, 1.03, 1.03, 0.92, 0.78, 0.55, 0.32, 0.12, 0],
      rotate: [0, 0, 1, -4, 7, -12, 16, 22, 30],
      x: [0, 0, 8, 25, 55, 110, 180, 260, 350],
      y: [0, 0, -5, -18, -45, -90, -145, -195, -240],
      borderRadius: ['10px', '10px', '14px', '20px', '30px', '40px', '50%', '50%', '50%'],
      opacity: [1, 1, 1, 0.9, 0.7, 0.5, 0.28, 0.1, 0],
      transition: { duration: 0.85, ease: [0.36, 0.66, 0.04, 1], times: [0, 0.05, 0.15, 0.3, 0.48, 0.65, 0.8, 0.92, 1] }
    })
    completeGroup(group.id)
    setGone(true)
  }

  // Discard a never-named group (created by clicking the canvas, then abandoned)
  const discardUnnamed = () => { deleteGroup(group.id); onResolve?.(); onGesture?.() }

  const saveName = () => {
    const v = nameVal.trim()
    if (v) {
      updateGroup(group.id, { name: v })
      setEditingName(false)
      onResolve?.()
    } else if (group.name === '') {
      discardUnnamed()
    } else {
      setNameVal(group.name)
      setEditingName(false)
    }
  }

  // Delete with a 5-second undo
  const deleteWithUndo = () => {
    const s = useStore.getState()
    const snapGroup = JSON.parse(JSON.stringify(s.groups.find(g => g.id === group.id)))
    const snapTasks = JSON.parse(JSON.stringify(s.tasks.filter(t => t.groupId === group.id)))
    deleteGroup(group.id)
    toastUndo(`Deleted “${group.name || 'Untitled'}”`, () => restoreGroup(snapGroup, snapTasks))
  }

  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation()
    setMenu({ x: e.clientX, y: e.clientY })
  }

  if (gone) return null

  return (
    <div
      ref={posRef}
      className={`task-group-pos ${snapping ? 'snapping' : ''}`}
      data-group-id={group.id}
      style={{ left: pos.x, top: pos.y, width: size.w, zIndex: dragging || resizing ? 50 : 1 }}
    >
      <motion.div
        animate={controls}
        className={`task-group ${dragging ? 'dragging' : ''} ${group.color ? 'tinted' : ''}`}
        style={{
          borderTopColor: group.color || 'var(--color-primary)',
          minHeight: isOpen ? size.h : undefined,
          ['--group-tint' as string]: group.color || 'transparent'
        }}
        onContextMenu={openMenu}
      >
        <svg style={{ position: 'absolute', width: 0, height: 0 }}>
          <defs>
            <filter id={`crumple-${group.id}`}>
              <feTurbulence type="turbulence" baseFrequency="0.04 0.05" numOctaves="4" seed="3" result="noise"/>
              <feDisplacementMap in="SourceGraphic" in2="noise" scale={crumpling ? 18 : 0} xChannelSelector="R" yChannelSelector="G"/>
            </filter>
          </defs>
        </svg>

        <div className="group-header group-header-draggable" style={{ filter: crumpling ? `url(#crumple-${group.id})` : undefined }} onPointerDown={startMove}>
          <span className="group-drag-handle" title="Drag to move"><IconGrip /></span>
          <button className="group-collapse-btn" onClick={() => { setIsOpen(o => !o); updateGroup(group.id, { isCollapsed: isOpen }) }}>
            <IconChevron open={isOpen} />
          </button>
          {editingName
            ? <input autoFocus className="group-name-input" value={nameVal} placeholder="Name this group…"
                onChange={e => setNameVal(e.target.value)}
                onBlur={saveName}
                onKeyDown={e => {
                  if (e.key === 'Enter') saveName()
                  else if (e.key === 'Escape') { group.name === '' ? discardUnnamed() : (setNameVal(group.name), setEditingName(false)) }
                  else if (e.key === 'Backspace' && nameVal === '' && group.name === '') { e.preventDefault(); discardUnnamed() }
                }} />
            : <h3 className="group-name" onDoubleClick={() => setEditingName(true)} title={`${completedCount} of ${totalCount} done — double-click to rename`}>{group.name || 'Untitled'}</h3>
          }
          <div className="group-actions">
            {allDone && (
              <motion.button className="btn-complete-group" onClick={handleCrumple} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
                <IconCheck /> Done!
              </motion.button>
            )}
            <button className="icon-btn" onClick={() => addTask(group.id)} title="Add task"><IconPlus /></button>
            <button className="icon-btn danger" onClick={deleteWithUndo} title="Delete group"><IconTrash /></button>
          </div>
        </div>

        {isOpen && (
          <div className="group-tasks-scroll">
            <AnimatePresence>
              {groupTasks.map(task => <TaskItem key={task.id} task={task} onGesture={onGesture} />)}
            </AnimatePresence>
            <div className="group-add-fill" onClick={() => addTask(group.id)} title="Click to add a task">
              {groupTasks.length === 0
                ? <span>{completedCount > 0 ? '✓ All tasks complete! — click to add another' : 'No tasks yet — click to add one'}</span>
                : <span className="add-hint"><IconPlus /> Add a task</span>}
            </div>
          </div>
        )}
      </motion.div>

      {isOpen && (
        <>
          <div className="rz rz-n" onPointerDown={startResize('n')} />
          <div className="rz rz-s" onPointerDown={startResize('s')} />
          <div className="rz rz-e" onPointerDown={startResize('e')} />
          <div className="rz rz-w" onPointerDown={startResize('w')} />
          <div className="rz rz-ne" onPointerDown={startResize('ne')} />
          <div className="rz rz-nw" onPointerDown={startResize('nw')} />
          <div className="rz rz-se" onPointerDown={startResize('se')} />
          <div className="rz rz-sw" onPointerDown={startResize('sw')} />
        </>
      )}

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
          { heading: group.name || 'Untitled' },
          { label: 'Rename', hint: 'Double-click', onClick: () => { setNameVal(group.name); setEditingName(true) } },
          { label: 'Add task', onClick: () => addTask(group.id) },
          { separator: true },
          { heading: 'Color' },
          { swatches: SWATCHES, current: group.color, onPick: c => updateGroup(group.id, { color: c }) },
          { separator: true },
          { label: 'Duplicate', onClick: () => { duplicateGroup(group.id); onGesture?.() } },
          { label: isOpen ? 'Collapse' : 'Expand', onClick: () => { setIsOpen(o => !o); updateGroup(group.id, { isCollapsed: isOpen }) } },
          { separator: true },
          { label: 'Delete group', danger: true, onClick: deleteWithUndo }
        ]} />
      )}
    </div>
  )
}
