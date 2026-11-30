import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export const SWATCHES = ['#5B8DEF', '#4CAF7D', '#E5A93B', '#E5675B', '#A57BE0', '#3FB8C4', '#E37BB0', '#8A939B']

export type MenuItem =
  | { label: string; onClick: () => void; danger?: boolean; hint?: string; disabled?: boolean }
  | { swatches: string[]; current?: string | null; onPick: (c: string | null) => void }
  | { separator: true }
  | { heading: string }

interface Props { x: number; y: number; items: MenuItem[]; onClose: () => void }

/** Floating menu at (x, y) in viewport coords; closes on outside click / Escape / scroll. */
export default function ContextMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x, y })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPos({
      x: Math.max(6, Math.min(x, window.innerWidth - r.width - 6)),
      y: Math.max(6, Math.min(y, window.innerHeight - r.height - 6))
    })
  }, [x, y])

  useEffect(() => {
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    const t = setTimeout(() => {
      window.addEventListener('mousedown', down, true)
      window.addEventListener('contextmenu', down, true)
    }, 0)
    window.addEventListener('keydown', key)
    window.addEventListener('blur', onClose)
    window.addEventListener('wheel', onClose, { passive: true })
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousedown', down, true)
      window.removeEventListener('contextmenu', down, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', onClose)
      window.removeEventListener('wheel', onClose)
    }
  }, [onClose])

  return createPortal(
    <div ref={ref} className="ctx-menu" style={{ left: pos.x, top: pos.y }} 
      onContextMenu={e => { e.preventDefault(); e.stopPropagation() }}
      onClick={e => e.stopPropagation()}
      onPointerDown={e => e.stopPropagation()}
      onDoubleClick={e => e.stopPropagation()}>
      {items.map((it, i) => {
        if ('separator' in it) return <div key={i} className="ctx-sep" />
        if ('heading' in it) return <div key={i} className="ctx-heading">{it.heading}</div>
        if ('swatches' in it) return (
          <div key={i} className="ctx-swatches">
            {it.swatches.map(c => (
              <button key={c} className={`ctx-swatch ${it.current === c ? 'active' : ''}`} style={{ background: c }}
                onClick={() => { it.onPick(c); onClose() }} title={c} />
            ))}
            <button className={`ctx-swatch none ${!it.current ? 'active' : ''}`} onClick={() => { it.onPick(null); onClose() }} title="Default">×</button>
          </div>
        )
        return (
          <button key={i} className={`ctx-item ${it.danger ? 'danger' : ''}`} disabled={it.disabled}
            onClick={() => { onClose(); it.onClick() }}>
            <span>{it.label}</span>
            {it.hint && <span className="ctx-hint">{it.hint}</span>}
          </button>
        )
      })}
    </div>,
    document.body
  )
}
