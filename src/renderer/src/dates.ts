import type { Task } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date "YYYY-MM-DD" of an ISO timestamp (NOT the UTC slice). */
export function localDateStr(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Build the stored dueDate ISO: noon local for date-only, exact local time when timed. */
export function dueISO(dateStr: string, time?: string | null): string {
  return new Date(`${dateStr}T${time || '12:00'}:00`).toISOString()
}

/** "3:00 PM" from "15:00" */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  return `${((h + 11) % 12) + 1}:${pad(m)} ${ap}`
}

/** Overdue: date-only tasks after their day ends; timed tasks once their time passes. */
export function isOverdue(t: Pick<Task, 'dueDate' | 'dueTime' | 'isComplete'>): boolean {
  if (!t.dueDate || t.isComplete) return false
  if (t.dueTime) return new Date(t.dueDate).getTime() < Date.now()
  return localDateStr(t.dueDate) < localDateStr(new Date().toISOString())
}
