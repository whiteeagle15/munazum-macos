export type Priority = 'low' | 'medium' | 'high' | 'critical'
export type View = 'board' | 'calendar' | 'settings' | 'notebook'
export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly'

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Task {
  id: string
  title: string
  description: string
  dueDate: string | null
  startDate: string | null
  completedAt: string | null
  groupId: string | null
  priority: Priority
  isComplete: boolean
  createdAt: string
  updatedAt: string
  reminder: { enabled: boolean; time: string | null }
  color: string | null
  tags: string[]
  recurrence?: { freq: RecurrenceFreq } | null
  subtasks?: Subtask[]
  order?: number
  dueTime?: string | null      // "HH:mm" when the due date has a specific time
  focusMinutes?: number        // total time logged with the focus timer
}

export interface Sticky {
  id: string
  text: string
  color: string
  x: number
  y: number
  w: number
  h: number
}

export interface TaskGroup {
  id: string
  name: string
  color: string | null
  order: number
  isCollapsed: boolean
  // Freeform board position/size (optional; defaults derived from order)
  x?: number
  y?: number
  w?: number
  h?: number
}

export interface ColorScheme {
  id: string
  name: string
  background: string
  surface: string
  surface2: string
  surface3: string
  border: string
  primary: string
  primaryDark: string
  primaryLight: string
  text: string
  textSecondary: string
  textMuted: string
}

export interface AppSettings {
  colorSchemeId: string
  customColorSchemes: ColorScheme[]
  showFutureTasks: boolean
  notifications: { enabled: boolean; defaultReminderMinutesBefore: number }
  startOfWeek: 0 | 1
  boardZoom?: number
  minimizeToTray?: boolean
  mobileEnabled?: boolean
  mobileKey?: string
  lastReviewWeek?: string      // "YYYY-MM-DD" of the Sunday the review was last shown
}

// A section now holds its rich-text content directly (no separate pages layer).
export interface NotebookSection {
  id: string
  name: string
  color: string
  content: string
  order: number
  createdAt: string
  updatedAt: string
}

export interface Notebook {
  id: string
  name: string
  sections: NotebookSection[]
  createdAt: string
  fontFamily?: string
}

export interface AppData {
  tasks: Task[]
  groups: TaskGroup[]
  settings: AppSettings
  notebooks: Notebook[]
  stickies?: Sticky[]
}
