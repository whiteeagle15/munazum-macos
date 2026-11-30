import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useStore } from '../../store/useStore'

const IconBoard = () => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
const IconCalendar = () => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
const IconNotebook = () => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
const IconSettings = () => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
const IconPlus = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
const IconChevron = ({ open }: { open: boolean }) => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ transform: open ? 'rotate(90deg)' : 'rotate(0)', transition: 'transform 0.2s' }}><polyline points="9 18 15 12 9 6"/></svg>
const IconEye = ({ show }: { show: boolean }) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{show ? <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></> : <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></>}</svg>

const LogoIcon = () => (
  <svg width="38" height="32" viewBox="0 0 38 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* Shelf */}
    <rect x="0.5" y="26.5" width="37" height="2.5" rx="1.2" fill="currentColor"/>
    {/* Shelf legs */}
    <rect x="0.5" y="27" width="1.5" height="3.5" rx="0.75" fill="currentColor" opacity="0.45"/>
    <rect x="36" y="27" width="1.5" height="3.5" rx="0.75" fill="currentColor" opacity="0.45"/>
    {/* Book 1 — textbook (tallest, left) */}
    <rect x="2.5" y="9" width="7" height="17.5" rx="1.5" fill="currentColor" opacity="0.9"/>
    <rect x="4" y="9" width="1.5" height="17.5" rx="0.75" fill="currentColor"/>
    {/* Book 2 — notebook (medium, ruled lines) */}
    <rect x="11" y="12.5" width="6" height="14" rx="1.5" fill="currentColor" opacity="0.6"/>
    <line x1="12.2" y1="16" x2="16" y2="16" stroke="var(--color-surface)" strokeWidth="1" opacity="0.75"/>
    <line x1="12.2" y1="18.2" x2="16" y2="18.2" stroke="var(--color-surface)" strokeWidth="1" opacity="0.75"/>
    <line x1="12.2" y1="20.4" x2="16" y2="20.4" stroke="var(--color-surface)" strokeWidth="1" opacity="0.75"/>
    {/* Book 3 — calendar (header band + ring clips + day grid) */}
    <rect x="18.5" y="10.5" width="8.5" height="16" rx="1.5" fill="currentColor" opacity="0.8"/>
    <rect x="18.5" y="10.5" width="8.5" height="4" rx="1.5" fill="currentColor"/>
    <rect x="21" y="9" width="1.2" height="3" rx="0.6" fill="currentColor"/>
    <rect x="23.8" y="9" width="1.2" height="3" rx="0.6" fill="currentColor"/>
    <circle cx="21.5" cy="18.5" r="1.05" fill="var(--color-surface)" opacity="0.65"/>
    <circle cx="24.5" cy="18.5" r="1.05" fill="var(--color-surface)" opacity="0.65"/>
    <circle cx="21.5" cy="22" r="1.05" fill="var(--color-surface)" opacity="0.65"/>
    <circle cx="24.5" cy="22" r="1.05" fill="var(--color-surface)" opacity="0.65"/>
    {/* Pen (right, leaning vertical) */}
    <rect x="30" y="8" width="2.8" height="18.5" rx="1.4" fill="currentColor" opacity="0.78"/>
    <rect x="30.9" y="9" width="1" height="9" rx="0.5" fill="currentColor" opacity="0.35"/>
    <path d="M30 26.5 L32.8 26.5 L31.4 30.5 Z" fill="currentColor" opacity="0.78"/>
  </svg>
)

export default function Sidebar() {
  const { view, setView, groups, addGroup, addTask, settings, updateSettings } = useStore()
  const [groupsOpen, setGroupsOpen] = useState(true)
  const [addingGroup, setAddingGroup] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')

  const handleAddGroup = () => {
    if (newGroupName.trim()) { addGroup(newGroupName.trim()); setNewGroupName(''); setAddingGroup(false) }
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <span className="logo-icon"><LogoIcon /></span>
        <div className="logo-text-wrap">
          <span className="logo-name">Munazum</span>
          <span className="logo-sub">Organize Everything</span>
        </div>
      </div>

      <button className="btn-add-task" onClick={() => { addTask(groups[0]?.id || null); if (view !== 'board') setView('board') }}>
        <IconPlus /> New Task
      </button>

      <nav className="sidebar-nav">
        {([['board', 'Board', <IconBoard />], ['calendar', 'Calendar', <IconCalendar />], ['notebook', 'Notebook', <IconNotebook />], ['settings', 'Settings', <IconSettings />]] as const).map(([v, label, icon]) => (
          <button key={v} className={`nav-item ${view === v ? 'active' : ''}`} onClick={() => setView(v as any)}>
            {icon} {label}
          </button>
        ))}
      </nav>

      <div className="sidebar-section">
        <div className="sidebar-section-header">
          <button className="sidebar-section-header-main" onClick={() => setGroupsOpen(o => !o)}>
            <IconChevron open={groupsOpen} />
            <span>Groups</span>
          </button>
          <button className="icon-btn" onClick={e => { e.stopPropagation(); setAddingGroup(true) }}><IconPlus /></button>
        </div>
        <AnimatePresence>
          {groupsOpen && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
              {[...groups].sort((a, b) => a.order - b.order).map(g => (
                <button key={g.id} className="sidebar-group-item" onClick={() => setView('board')}>
                  <span className="group-dot" style={{ background: g.color || 'var(--color-primary)' }} />
                  {g.name}
                </button>
              ))}
              {addingGroup && (
                <div className="sidebar-add-group">
                  <input autoFocus className="sidebar-input" value={newGroupName} onChange={e => setNewGroupName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleAddGroup(); if (e.key === 'Escape') { setAddingGroup(false); setNewGroupName('') } }}
                    placeholder="Group name..." />
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="sidebar-bottom">
        <button className={`toggle-future ${settings.showFutureTasks ? 'active' : ''}`} onClick={() => updateSettings({ showFutureTasks: !settings.showFutureTasks })}>
          <IconEye show={settings.showFutureTasks} />
          <span>{settings.showFutureTasks ? 'Showing future' : 'Hiding future'}</span>
        </button>
      </div>
    </aside>
  )
}
