import { useEffect, useCallback, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import loadingVideo from './assets/loading.mp4'
import { useStore } from './store/useStore'
import { DEFAULT_COLOR_SCHEMES } from './constants'
import { isMac, isModKey, isEditableTarget } from './platform'
import Sidebar from './components/Layout/Sidebar'
import TaskBoard from './components/TaskBoard/TaskBoard'
import CalendarView from './components/Calendar/CalendarView'
import Settings from './components/Settings/Settings'
import TaskDetail from './components/TaskDetail/TaskDetail'
import Notebook from './components/Notebook/Notebook'
import QuickSearch from './components/QuickSearch'
import ReminderToast from './components/ReminderToast'
import UndoToast from './components/UndoToast'
import FocusTimer from './components/FocusTimer'
import WeeklyReview from './components/WeeklyReview'
import { initMobileBridge } from './mobileBridge'

export default function App() {
  const { view, setView, selectedTaskId, settings, isLoaded, loadFromDisk, undo, redo, selectTask, addTask, groups } = useStore()
  const [splashDone, setSplashDone] = useState(false)

  useEffect(() => {
    loadFromDisk()
    initMobileBridge()
    const unsubSettings = window.electronAPI?.onOpenSettings?.(() => setView('settings'))
    // Safety cap so a stalled video can never trap the app on the splash
    const cap = setTimeout(() => setSplashDone(true), 4500)
    return () => {
      clearTimeout(cap)
      unsubSettings?.()
    }
  }, [])

  useEffect(() => {
    const all = [...DEFAULT_COLOR_SCHEMES, ...(settings.customColorSchemes || [])]
    const scheme = all.find(s => s.id === settings.colorSchemeId) || all[0]
    if (!scheme) return
    const r = document.documentElement
    r.style.setProperty('--color-background', scheme.background)
    r.style.setProperty('--color-surface', scheme.surface)
    r.style.setProperty('--color-surface-2', scheme.surface2)
    r.style.setProperty('--color-surface-3', scheme.surface3)
    r.style.setProperty('--color-border', scheme.border)
    r.style.setProperty('--color-primary', scheme.primary)
    r.style.setProperty('--color-primary-dark', scheme.primaryDark)
    r.style.setProperty('--color-primary-light', scheme.primaryLight)
    r.style.setProperty('--color-text', scheme.text)
    r.style.setProperty('--color-text-secondary', scheme.textSecondary)
    r.style.setProperty('--color-text-muted', scheme.textMuted)
  }, [settings.colorSchemeId, settings.customColorSchemes])

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const mod = isModKey(e)
    const key = e.key.toLowerCase()
    if (mod && key === 'z' && !e.shiftKey) {
      if (isEditableTarget(e.target)) return
      e.preventDefault()
      undo()
    }
    else if (mod && (key === 'y' || (e.shiftKey && key === 'z'))) {
      if (isEditableTarget(e.target)) return
      e.preventDefault()
      redo()
    }
    else if (mod && key === 'n') { e.preventDefault(); addTask(groups[0]?.id || null); if (useStore.getState().view !== 'board') setView('board') }
    else if (mod && e.key >= '1' && e.key <= '4') {
      e.preventDefault()
      const views = ['board', 'calendar', 'notebook', 'settings'] as const
      setView(views[Number(e.key) - 1])
    }
    else if (e.key === 'Escape' && selectedTaskId) selectTask(null)
  }, [undo, redo, selectedTaskId, selectTask, addTask, groups, setView])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  if (!isLoaded || !splashDone) {
    return (
      <div className={`loading-screen ${isMac ? 'is-mac' : ''}`}>
        <video
          className="loading-video"
          src={loadingVideo}
          autoPlay
          muted
          playsInline
          onEnded={() => setSplashDone(true)}
          onError={() => setSplashDone(true)}
        />
      </div>
    )
  }

  return (
    <div className={`app ${isMac ? 'is-mac' : ''}`}>
      <Sidebar />
      <main className={`main-content ${view === 'notebook' ? 'notebook-mode' : ''}`}>
        {view === 'board' && <TaskBoard />}
        {view === 'calendar' && <CalendarView />}
        {view === 'settings' && <Settings />}
        {view === 'notebook' && <Notebook />}
      </main>
      <AnimatePresence>
        {selectedTaskId && view !== 'notebook' && (
          <TaskDetail taskId={selectedTaskId} onClose={() => selectTask(null)} />
        )}
      </AnimatePresence>
      <QuickSearch />
      <ReminderToast />
      <UndoToast />
      <FocusTimer />
      <WeeklyReview />
    </div>
  )
}
