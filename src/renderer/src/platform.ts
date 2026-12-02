/**
 * Cross-platform UI helpers for keyboard modifiers and native labels.
 */
export const isMac: boolean =
  typeof window !== 'undefined' &&
  (window.electronAPI?.isMac ?? /Mac|iPhone|iPad|iPod/i.test(navigator.platform))

/** Format a keyboard shortcut for display (e.g. "⌘K" on macOS, "Ctrl+K" on Windows/Linux). */
export function modShortcut(key: string): string {
  return isMac ? `⌘${key}` : `Ctrl+${key}`
}

/** Format the redo shortcut for display ("⇧⌘Z" on macOS, "Ctrl+Y" on Windows/Linux). */
export const REDO_SHORTCUT = isMac ? '⇧⌘Z' : 'Ctrl+Y'

/** Check whether the primary platform modifier (Cmd on macOS, Ctrl elsewhere) is pressed. */
export function isModKey(e: KeyboardEvent | WheelEvent | MouseEvent): boolean {
  return isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
}

/** Return true if focus is currently inside a text input, textarea, or contentEditable element. */
export function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable
}
