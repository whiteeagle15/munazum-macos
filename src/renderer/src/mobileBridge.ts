import { useStore } from './store/useStore'
import type { Priority, RecurrenceFreq, Task, TaskGroup, NotebookSection, AppSettings } from './types'

// Handles requests coming from the phone (via main's LAN server). Every op runs
// through the same store actions the desktop UI uses, so recurring rolls,
// completed snapshots, ordering, undo history, and autosave all behave identically.

interface MobileOp {
  type: string
  ops?: MobileOp[]
  id?: string
  groupId?: string | null
  destGroupId?: string
  orderedIds?: string[]
  name?: string
  title?: string
  updates?: Record<string, unknown>
  taskId?: string
  subtaskId?: string
  notebookId?: string
  sectionId?: string
  content?: string
  color?: string
  dueDate?: string | null
  priority?: Priority
  recurrence?: { freq: RecurrenceFreq } | null
  settings?: Partial<AppSettings>
  task?: Partial<Task>
}

// Only these settings may be changed from the phone
const PHONE_SETTINGS: (keyof AppSettings)[] = ['colorSchemeId', 'customColorSchemes', 'showFutureTasks', 'startOfWeek']

function snapshot(): unknown {
  const s = useStore.getState()
  return { tasks: s.tasks, groups: s.groups, settings: s.settings, notebooks: s.notebooks }
}

function applyOp(op: MobileOp): void {
  const s = useStore.getState()
  switch (op.type) {
    case 'batch':
      (op.ops || []).forEach(o => { try { applyOp(o) } catch { /* keep applying the rest */ } })
      break
    case 'addTask': {
      const prevSelected = s.selectedTaskId
      const partial: Partial<Task> = { title: (op.title || '').trim(), dueDate: op.dueDate || null, priority: op.priority || 'medium', ...(op.task || {}) }
      if (op.id) partial.id = op.id // phone pre-assigns ids so offline references stay consistent
      s.addTask(op.groupId ?? s.groups[0]?.id ?? null, partial)
      useStore.getState().selectTask(prevSelected ?? null) // don't pop the desktop drawer for phone adds
      break
    }
    case 'updateTask':
      if (op.id && op.updates) s.updateTask(op.id, op.updates)
      break
    case 'completeTask':
      if (op.id) s.completeTask(op.id)
      break
    case 'uncompleteTask':
      if (op.id) s.uncompleteTask(op.id)
      break
    case 'deleteTask':
      if (op.id) s.deleteTask(op.id)
      break
    case 'moveTask':
      if (op.id && op.destGroupId && op.orderedIds) s.moveTask(op.id, op.destGroupId, op.orderedIds)
      break
    case 'toggleSubtask': {
      const t = s.tasks.find(t => t.id === op.taskId)
      if (t && op.subtaskId) {
        s.updateTask(t.id, { subtasks: (t.subtasks || []).map(st => st.id === op.subtaskId ? { ...st, done: !st.done } : st) })
      }
      break
    }
    case 'clearCompleted':
      s.clearCompleted()
      break
    case 'addGroup': {
      const partial: Partial<TaskGroup> = {}
      if (op.id) partial.id = op.id
      s.addGroup(op.name || 'New Group', partial)
      break
    }
    case 'updateGroup':
      if (op.id && op.updates) s.updateGroup(op.id, op.updates)
      break
    case 'deleteGroup':
      if (op.id) s.deleteGroup(op.id)
      break
    case 'completeGroup':
      if (op.id) s.completeGroup(op.id)
      break
    case 'reorderGroups':
      if (op.orderedIds) s.reorderGroups(op.orderedIds)
      break
    case 'addNotebook':
      s.addNotebook(op.name || '', op.id)
      break
    case 'updateNotebook':
      if (op.id && op.updates) s.updateNotebook(op.id, op.updates)
      break
    case 'deleteNotebook':
      if (op.id) s.deleteNotebook(op.id)
      break
    case 'addSection':
      if (op.notebookId) s.addSection(op.notebookId, op.name || 'New Section', op.color || '#4BAB62', op.sectionId)
      break
    case 'updateSection':
      if (op.notebookId && op.sectionId) {
        const updates: Partial<NotebookSection> = {}
        if (typeof op.content === 'string') updates.content = op.content
        if (op.updates) Object.assign(updates, op.updates)
        s.updateSection(op.notebookId, op.sectionId, updates)
      }
      break
    case 'deleteSection':
      if (op.notebookId && op.sectionId) s.deleteSection(op.notebookId, op.sectionId)
      break
    case 'updateSettings': {
      if (!op.settings) break
      const safe: Partial<AppSettings> = {}
      for (const k of PHONE_SETTINGS) {
        if (k in op.settings) (safe as Record<string, unknown>)[k] = (op.settings as Record<string, unknown>)[k]
      }
      if (Object.keys(safe).length) s.updateSettings(safe)
      break
    }
    default:
      break
  }
}

let initialized = false
export function initMobileBridge(): void {
  if (initialized || !window.electronAPI?.onMobileRequest) return
  initialized = true
  window.electronAPI.onMobileRequest((nonce, kind, payload) => {
    try {
      if (kind === 'op' && payload) applyOp(payload as MobileOp)
    } catch { /* op failure should not break the reply */ }
    window.electronAPI.mobileReply(nonce, snapshot())
  })
}
