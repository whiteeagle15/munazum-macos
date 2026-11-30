import { create } from 'zustand'
import { motion, AnimatePresence } from 'framer-motion'

interface ToastState {
  id: number
  message: string
  undo: (() => void) | null
  show: (message: string, undo?: () => void) => void
  hide: () => void
}

let timer: ReturnType<typeof setTimeout> | null = null

// Plain zustand (no immer) — it holds a callback.
export const useToast = create<ToastState>((set) => ({
  id: 0,
  message: '',
  undo: null,
  show: (message, undo) => {
    if (timer) clearTimeout(timer)
    set(s => ({ id: s.id + 1, message, undo: undo || null }))
    timer = setTimeout(() => set({ message: '', undo: null }), 5000)
  },
  hide: () => { if (timer) clearTimeout(timer); set({ message: '', undo: null }) }
}))

/** Show "<message> · Undo" for 5 seconds. */
export const toastUndo = (message: string, undo: () => void) => useToast.getState().show(message, undo)

export default function UndoToast() {
  const { id, message, undo, hide } = useToast()
  return (
    <div className="undo-toast-wrap">
      <AnimatePresence>
        {message && (
          <motion.div key={id} className="undo-toast" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}>
            <span>{message}</span>
            {undo && <button onClick={() => { undo(); hide() }}>Undo</button>}
            <button className="undo-toast-x" onClick={hide}>×</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
