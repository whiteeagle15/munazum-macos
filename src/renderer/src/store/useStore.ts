import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { v4 as uuidv4 } from 'uuid'
import { addDays, addWeeks, addMonths, addYears } from 'date-fns'
import type { Task, TaskGroup, AppSettings, View, AppData, Notebook, NotebookSection, RecurrenceFreq, Sticky } from '../types'

export interface FocusState {
  taskId: string
  durationMs: number
  endsAt: number | null       // set while running
  remainingMs: number         // authoritative while paused
  startedAt: number
}
import { DEFAULT_SETTINGS } from '../constants'

// Next occurrence of a recurring date, always landing in the future
function nextOccurrence(iso: string, freq: RecurrenceFreq): string {
  let d = new Date(iso)
  const now = new Date()
  for (let i = 0; i < 1000; i++) {
    d = freq === 'daily' ? addDays(d, 1) : freq === 'weekly' ? addWeeks(d, 1) : freq === 'monthly' ? addMonths(d, 1) : addYears(d, 1)
    if (d > now) break
  }
  return d.toISOString()
}

interface HistoryEntry { tasks: Task[]; groups: TaskGroup[] }

interface Store {
  tasks: Task[]
  groups: TaskGroup[]
  settings: AppSettings
  notebooks: Notebook[]
  view: View
  selectedTaskId: string | null
  isLoaded: boolean
  history: HistoryEntry[]
  future: HistoryEntry[]
  selectedNotebookId: string | null
  selectedSectionId: string | null
  notebookSearch: string

  loadFromDisk: () => Promise<void>
  saveToDisk: () => void
  undo: () => void
  redo: () => void
  pushHistory: () => void

  addTask: (groupId: string | null, partial?: Partial<Task>) => Task
  updateTask: (id: string, updates: Partial<Task>) => void
  deleteTask: (id: string) => void
  completeTask: (id: string) => void
  uncompleteTask: (id: string) => void

  moveTask: (taskId: string, destGroupId: string, orderedIds: string[]) => void
  clearCompleted: () => void

  addGroup: (name: string, partial?: Partial<TaskGroup>) => TaskGroup
  updateGroup: (id: string, updates: Partial<TaskGroup>) => void
  deleteGroup: (id: string) => void
  completeGroup: (id: string) => void
  reorderGroups: (ids: string[]) => void

  updateSettings: (updates: Partial<AppSettings>) => void
  setView: (view: View) => void
  selectTask: (id: string | null) => void

  addNotebook: (name: string, id?: string) => Notebook
  updateNotebook: (id: string, updates: Partial<Omit<Notebook, 'sections'>>) => void
  deleteNotebook: (id: string) => void
  addSection: (notebookId: string, name: string, color: string, id?: string) => NotebookSection
  updateSection: (notebookId: string, sectionId: string, updates: Partial<NotebookSection>) => void
  deleteSection: (notebookId: string, sectionId: string) => void
  selectNotebook: (id: string | null) => void
  selectSection: (id: string | null) => void
  setNotebookSearch: (q: string) => void

  // Undo-toast restores
  restoreTask: (task: Task) => void
  restoreGroup: (group: TaskGroup, tasks: Task[]) => void
  restoreSection: (notebookId: string, section: NotebookSection) => void

  duplicateGroup: (id: string) => TaskGroup | null

  // Sticky notes on the board
  stickies: Sticky[]
  addSticky: (partial: Partial<Sticky>) => Sticky
  updateSticky: (id: string, updates: Partial<Sticky>) => void
  deleteSticky: (id: string) => void
  restoreSticky: (sticky: Sticky) => void


  // Focus timer (transient)
  focus: FocusState | null
  startFocus: (taskId: string, minutes: number) => void
  pauseFocus: () => void
  resumeFocus: () => void
  stopFocus: (finished: boolean) => void
}

const saveDelay = (() => {
  let timer: ReturnType<typeof setTimeout> | null = null
  return (fn: () => void) => { if (timer) clearTimeout(timer); timer = setTimeout(fn, 500) }
})()

export const useStore = create<Store>()(
  immer((set, get) => ({
    tasks: [], groups: [], settings: DEFAULT_SETTINGS, notebooks: [],
    view: 'board', selectedTaskId: null, isLoaded: false,
    history: [], future: [],
    selectedNotebookId: null, selectedSectionId: null,
    notebookSearch: '',
    stickies: [],
    focus: null,

    loadFromDisk: async () => {
      if (typeof window === 'undefined' || !window.electronAPI) { set(s => { s.isLoaded = true }); return }
      try {
      const data = await window.electronAPI.loadData()
      if (data) {
        set(s => {
          s.tasks = (data as AppData).tasks || []
          s.groups = (data as AppData).groups || []
          s.settings = { ...DEFAULT_SETTINGS, ...(data as AppData).settings }
          s.notebooks = (data as AppData).notebooks || []
          s.stickies = (data as AppData).stickies || []
          // Migrate old page-based sections → section.content (flatten pages)
          s.notebooks.forEach(nb => {
            (nb.sections || []).forEach(sec => {
              const anySec = sec as unknown as { content?: string; pages?: Array<{ content: string; updatedAt?: string }>; createdAt?: string; updatedAt?: string }
              if (anySec.content === undefined) {
                const pages = anySec.pages
                anySec.content = Array.isArray(pages) ? pages.map(p => p.content).filter(Boolean).join('<hr>') : ''
                anySec.createdAt = anySec.createdAt || new Date().toISOString()
                anySec.updatedAt = (Array.isArray(pages) && pages[0]?.updatedAt) || new Date().toISOString()
                delete anySec.pages
              }
            })
          })
          // Assign in-group task order where missing (stable: current array order)
          const counters: Record<string, number> = {}
          s.tasks.forEach(t => {
            const k = t.groupId || 'none'
            if (t.order === undefined) t.order = counters[k] ?? 0
            counters[k] = Math.max(counters[k] ?? 0, (t.order ?? 0) + 1)
          })
          s.isLoaded = true
          if (s.notebooks.length > 0) {
            s.selectedNotebookId = s.notebooks[0].id
            if (s.notebooks[0].sections.length > 0) s.selectedSectionId = s.notebooks[0].sections[0].id
          }
        })
      } else {
        const defaultGroup: TaskGroup = { id: uuidv4(), name: 'My Tasks', color: null, order: 0, isCollapsed: false }
        const now = new Date().toISOString()
        const defaultSecId = uuidv4()
        const defaultSection: NotebookSection = { id: defaultSecId, name: 'General', color: '#4BAB62', content: '', order: 0, createdAt: now, updatedAt: now }
        const defaultNb: Notebook = { id: uuidv4(), name: 'My Notebook', sections: [defaultSection], createdAt: now }
        set(s => {
          s.groups = [defaultGroup]
          s.notebooks = [defaultNb]
          s.selectedNotebookId = defaultNb.id
          s.selectedSectionId = defaultSecId
          s.isLoaded = true
        })
        get().saveToDisk()
      }
      } catch {
        // Load failed — show a usable UI but NEVER overwrite the saved file here,
        // so a transient error can't destroy the user's data. The file is left
        // intact for the next launch / manual recovery.
        set(s => {
          s.isLoaded = true
          if (s.groups.length === 0) s.groups = [{ id: uuidv4(), name: 'My Tasks', color: null, order: 0, isCollapsed: false }]
        })
      }
    },

    saveToDisk: () => {
      const { tasks, groups, settings, notebooks, stickies } = get()
      if (!window.electronAPI) return
      saveDelay(() => { window.electronAPI.saveData({ tasks, groups, settings, notebooks, stickies } as AppData) })
    },

    pushHistory: () => {
      const { tasks, groups } = get()
      set(s => {
        s.history.push({ tasks: JSON.parse(JSON.stringify(tasks)), groups: JSON.parse(JSON.stringify(groups)) })
        if (s.history.length > 50) s.history.shift()
        s.future = []
      })
    },

    undo: () => {
      const { history, tasks, groups } = get()
      if (!history.length) return
      const prev = history[history.length - 1]
      set(s => { s.future.unshift({ tasks: JSON.parse(JSON.stringify(tasks)), groups: JSON.parse(JSON.stringify(groups)) }); s.history.pop(); s.tasks = prev.tasks; s.groups = prev.groups })
      get().saveToDisk()
    },

    redo: () => {
      const { future, tasks, groups } = get()
      if (!future.length) return
      const next = future[0]
      set(s => { s.history.push({ tasks: JSON.parse(JSON.stringify(tasks)), groups: JSON.parse(JSON.stringify(groups)) }); s.future.shift(); s.tasks = next.tasks; s.groups = next.groups })
      get().saveToDisk()
    },

    addTask: (groupId, partial = {}) => {
      get().pushHistory()
      const maxOrder = get().tasks.filter(t => t.groupId === groupId).reduce((m, t) => Math.max(m, t.order ?? 0), -1)
      const task: Task = { id: uuidv4(), title: '', description: '', dueDate: null, startDate: null, completedAt: null, groupId, priority: 'medium', isComplete: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), reminder: { enabled: false, time: null }, color: null, tags: [], subtasks: [], order: maxOrder + 1, ...partial }
      set(s => { s.tasks.push(task); s.selectedTaskId = task.id })
      get().saveToDisk()
      return task
    },

    updateTask: (id, updates) => {
      get().pushHistory()
      set(s => { const t = s.tasks.find(t => t.id === id); if (t) Object.assign(t, { ...updates, updatedAt: new Date().toISOString() }) })
      get().saveToDisk()
      const task = get().tasks.find(t => t.id === id)
      if (task?.reminder?.enabled && task.reminder.time && window.electronAPI) {
        window.electronAPI.scheduleNotification({ taskId: id, title: 'Task Reminder', body: task.title, time: task.reminder.time })
      } else if (!task?.reminder?.enabled && window.electronAPI) {
        window.electronAPI.cancelNotification(id)
      }
    },

    deleteTask: (id) => {
      get().pushHistory()
      set(s => { s.tasks = s.tasks.filter(t => t.id !== id) })
      if (get().selectedTaskId === id) set(s => { s.selectedTaskId = null })
      get().saveToDisk()
      window.electronAPI?.cancelNotification(id)
    },

    completeTask: (id) => {
      get().pushHistory()
      let rescheduled: Task | null = null
      set(s => {
        const t = s.tasks.find(t => t.id === id)
        if (!t) return
        const now = new Date().toISOString()
        if (t.recurrence && t.dueDate) {
          // Archive a completed snapshot, then roll the live task to its next occurrence
          const snapshot: Task = { ...JSON.parse(JSON.stringify(t)), id: uuidv4(), isComplete: true, completedAt: now, updatedAt: now, recurrence: null, reminder: { enabled: false, time: null } }
          s.tasks.push(snapshot)
          const oldDue = new Date(t.dueDate).getTime()
          t.dueDate = nextOccurrence(t.dueDate, t.recurrence.freq)
          const delta = new Date(t.dueDate).getTime() - oldDue
          if (t.reminder?.enabled && t.reminder.time) t.reminder.time = new Date(new Date(t.reminder.time).getTime() + delta).toISOString()
          if (t.subtasks?.length) t.subtasks.forEach(st => { st.done = false })
          t.updatedAt = now
          rescheduled = JSON.parse(JSON.stringify(t))
        } else {
          t.isComplete = true
          t.completedAt = now
          t.updatedAt = now
        }
      })
      get().saveToDisk()
      const r = rescheduled as Task | null
      if (r?.reminder?.enabled && r.reminder.time && window.electronAPI) {
        window.electronAPI.scheduleNotification({ taskId: id, title: 'Task Reminder', body: r.title, time: r.reminder.time })
      } else {
        window.electronAPI?.cancelNotification(id)
      }
    },

    moveTask: (taskId, destGroupId, orderedIds) => {
      get().pushHistory()
      set(s => {
        const t = s.tasks.find(t => t.id === taskId)
        if (!t) return
        t.groupId = destGroupId
        t.updatedAt = new Date().toISOString()
        orderedIds.forEach((oid, idx) => { const x = s.tasks.find(t => t.id === oid); if (x) x.order = idx })
      })
      get().saveToDisk()
    },

    clearCompleted: () => {
      get().pushHistory()
      set(s => { s.tasks = s.tasks.filter(t => !t.isComplete) })
      get().saveToDisk()
    },

    uncompleteTask: (id) => {
      get().pushHistory()
      set(s => { const t = s.tasks.find(t => t.id === id); if (t) { t.isComplete = false; t.completedAt = null; t.updatedAt = new Date().toISOString() } })
      get().saveToDisk()
    },

    addGroup: (name, partial = {}) => {
      get().pushHistory()
      const n = get().groups.length
      const group: TaskGroup = {
        id: uuidv4(), name, color: null, order: n, isCollapsed: false,
        x: 24 + (n % 3) * 404, y: 24 + Math.floor(n / 3) * 280, w: 380, h: 260,
        ...partial
      }
      set(s => { s.groups.push(group) })
      get().saveToDisk()
      return group
    },

    updateGroup: (id, updates) => {
      get().pushHistory()
      set(s => { const g = s.groups.find(g => g.id === id); if (g) Object.assign(g, updates) })
      get().saveToDisk()
    },

    deleteGroup: (id) => {
      get().pushHistory()
      set(s => { s.groups = s.groups.filter(g => g.id !== id); s.tasks = s.tasks.filter(t => t.groupId !== id) })
      get().saveToDisk()
    },

    completeGroup: (id) => {
      get().pushHistory()
      set(s => { const now = new Date().toISOString(); s.tasks.forEach(t => { if (t.groupId === id && !t.isComplete) { t.isComplete = true; t.completedAt = now; t.updatedAt = now } }) })
      get().saveToDisk()
    },

    reorderGroups: (ids) => {
      set(s => { ids.forEach((id, idx) => { const g = s.groups.find(g => g.id === id); if (g) g.order = idx }) })
      get().saveToDisk()
    },

    updateSettings: (updates) => { set(s => { Object.assign(s.settings, updates) }); get().saveToDisk() },
    setView: (view) => set(s => { s.view = view }),
    selectTask: (id) => set(s => { s.selectedTaskId = id }),

    addNotebook: (name, id?) => {
      const { notebooks } = get()
      const now = new Date().toISOString()
      const actualName = name.trim() || `Untitled Notebook ${notebooks.length + 1}`
      const secId = uuidv4()
      const defaultSection: NotebookSection = { id: secId, name: 'General', color: '#4BAB62', content: '', order: 0, createdAt: now, updatedAt: now }
      const nb: Notebook = { id: id || uuidv4(), name: actualName, sections: [defaultSection], createdAt: now }
      set(s => {
        s.notebooks.push(nb)
        s.selectedNotebookId = nb.id
        s.selectedSectionId = secId
      })
      get().saveToDisk()
      return nb
    },

    updateNotebook: (id, updates) => {
      set(s => { const nb = s.notebooks.find(n => n.id === id); if (nb) Object.assign(nb, updates) })
      get().saveToDisk()
    },

    deleteNotebook: (id) => {
      set(s => {
        s.notebooks = s.notebooks.filter(n => n.id !== id)
        if (s.selectedNotebookId === id) { s.selectedNotebookId = s.notebooks[0]?.id || null; s.selectedSectionId = s.notebooks[0]?.sections[0]?.id || null }
      })
      get().saveToDisk()
    },

    addSection: (notebookId, name, color, id?) => {
      const now = new Date().toISOString()
      const sec: NotebookSection = { id: id || uuidv4(), name, color, content: '', order: 0, createdAt: now, updatedAt: now }
      set(s => {
        const nb = s.notebooks.find(n => n.id === notebookId)
        if (nb) { sec.order = nb.sections.length; nb.sections.push(sec); s.selectedSectionId = sec.id }
      })
      get().saveToDisk()
      return sec
    },

    updateSection: (notebookId, sectionId, updates) => {
      set(s => { const nb = s.notebooks.find(n => n.id === notebookId); const sec = nb?.sections.find(s => s.id === sectionId); if (sec) Object.assign(sec, { ...updates, updatedAt: new Date().toISOString() }) })
      get().saveToDisk()
    },

    deleteSection: (notebookId, sectionId) => {
      set(s => {
        const nb = s.notebooks.find(n => n.id === notebookId)
        if (nb) { nb.sections = nb.sections.filter(s => s.id !== sectionId); if (s.selectedSectionId === sectionId) s.selectedSectionId = nb.sections[0]?.id || null }
      })
      get().saveToDisk()
    },

    selectNotebook: (id) => set(s => {
      s.selectedNotebookId = id
      if (id) {
        const nb = s.notebooks.find(n => n.id === id)
        s.selectedSectionId = nb?.sections[0]?.id || null
      } else {
        s.selectedSectionId = null
      }
    }),
    selectSection: (id) => set(s => { s.selectedSectionId = id }),
    setNotebookSearch: (q) => set(s => { s.notebookSearch = q }),

    /* ─── Undo-toast restores ─── */
    restoreTask: (task) => {
      get().pushHistory()
      set(s => { if (!s.tasks.some(t => t.id === task.id)) s.tasks.push(JSON.parse(JSON.stringify(task))) })
      get().saveToDisk()
      if (task.reminder?.enabled && task.reminder.time && !task.isComplete) {
        window.electronAPI?.scheduleNotification({ taskId: task.id, title: 'Task Reminder', body: task.title, time: task.reminder.time })
      }
    },
    restoreGroup: (group, tasks) => {
      get().pushHistory()
      set(s => {
        if (!s.groups.some(g => g.id === group.id)) s.groups.push(JSON.parse(JSON.stringify(group)))
        tasks.forEach(t => { if (!s.tasks.some(x => x.id === t.id)) s.tasks.push(JSON.parse(JSON.stringify(t))) })
      })
      get().saveToDisk()
    },
    restoreSection: (notebookId, section) => {
      set(s => {
        const nb = s.notebooks.find(n => n.id === notebookId)
        if (nb && !nb.sections.some(x => x.id === section.id)) {
          nb.sections.push(JSON.parse(JSON.stringify(section)))
          s.selectedSectionId = section.id
        }
      })
      get().saveToDisk()
    },

    duplicateGroup: (id) => {
      const src = get().groups.find(g => g.id === id)
      if (!src) return null
      get().pushHistory()
      const now = new Date().toISOString()
      const copy: TaskGroup = {
        ...JSON.parse(JSON.stringify(src)), id: uuidv4(), name: `${src.name} (copy)`,
        order: get().groups.length, x: (src.x ?? 24) + (src.w ?? 380) + 14, y: src.y ?? 24
      }
      const srcTasks = get().tasks.filter(t => t.groupId === id && !t.isComplete)
      set(s => {
        s.groups.push(copy)
        srcTasks.forEach(t => s.tasks.push({ ...JSON.parse(JSON.stringify(t)), id: uuidv4(), groupId: copy.id, createdAt: now, updatedAt: now,
          reminder: { enabled: false, time: null }, focusMinutes: 0,
          subtasks: (t.subtasks || []).map(st => ({ ...st, id: uuidv4() })) }))
      })
      get().saveToDisk()
      return copy
    },

    /* ─── Sticky notes ─── */
    addSticky: (partial) => {
      const st: Sticky = { id: uuidv4(), text: '', color: '#F5D76E', x: 40, y: 40, w: 220, h: 180, ...partial }
      set(s => { s.stickies.push(st) })
      get().saveToDisk()
      return st
    },
    updateSticky: (id, updates) => {
      set(s => { const st = s.stickies.find(x => x.id === id); if (st) Object.assign(st, updates) })
      get().saveToDisk()
    },
    deleteSticky: (id) => {
      set(s => { s.stickies = s.stickies.filter(x => x.id !== id) })
      get().saveToDisk()
    },
    restoreSticky: (sticky) => {
      set(s => { if (!s.stickies.some(x => x.id === sticky.id)) s.stickies.push({ ...sticky }) })
      get().saveToDisk()
    },

    /* ─── Focus timer ─── */
    startFocus: (taskId, minutes) => {
      const ms = minutes * 60000
      set(s => { s.focus = { taskId, durationMs: ms, endsAt: Date.now() + ms, remainingMs: ms, startedAt: Date.now() } })
    },
    pauseFocus: () => set(s => {
      if (s.focus && s.focus.endsAt) { s.focus.remainingMs = Math.max(0, s.focus.endsAt - Date.now()); s.focus.endsAt = null }
    }),
    resumeFocus: () => set(s => {
      if (s.focus && !s.focus.endsAt) s.focus.endsAt = Date.now() + s.focus.remainingMs
    }),
    stopFocus: (finished) => {
      const f = get().focus
      if (!f) return
      const remaining = f.endsAt ? Math.max(0, f.endsAt - Date.now()) : f.remainingMs
      const spent = finished ? f.durationMs : f.durationMs - remaining
      const mins = Math.round(spent / 60000)
      set(s => { s.focus = null })
      const t = get().tasks.find(x => x.id === f.taskId)
      if (t && mins >= 1) get().updateTask(t.id, { focusMinutes: (t.focusMinutes || 0) + mins })
    },
  }))
)
