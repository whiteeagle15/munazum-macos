import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { HexColorPicker } from 'react-colorful'
import { format } from 'date-fns'
import QRCode from 'qrcode'
import { useStore } from '../../store/useStore'
import { DEFAULT_COLOR_SCHEMES } from '../../constants'
import { isMac, modShortcut, REDO_SHORTCUT } from '../../platform'
import type { ColorScheme } from '../../types'
import { v4 as uuidv4 } from 'uuid'

interface BackupInfo { name: string; mtime: number; size: number }
interface MobileInfo { running: boolean; port: number; key: string; ips: string[]; urls: string[] }

const BLANK_SCHEME: Omit<ColorScheme, 'id' | 'name'> = {
  background: '#0d0d0d', surface: '#1a1a1a', surface2: '#242424', surface3: '#2e2e2e',
  border: '#333333', primary: '#4BAB62', primaryDark: '#3d9050', primaryLight: '#6ec27f',
  text: '#f0f0f0', textSecondary: '#aaaaaa', textMuted: '#666666'
}

const COLOR_FIELDS: { key: keyof Omit<ColorScheme, 'id' | 'name'>; label: string }[] = [
  { key: 'background', label: 'Background' },
  { key: 'surface', label: 'Surface' },
  { key: 'surface2', label: 'Surface 2' },
  { key: 'surface3', label: 'Surface 3' },
  { key: 'border', label: 'Border' },
  { key: 'primary', label: 'Primary Accent' },
  { key: 'primaryDark', label: 'Primary Dark' },
  { key: 'primaryLight', label: 'Primary Light' },
  { key: 'text', label: 'Text' },
  { key: 'textSecondary', label: 'Text Secondary' },
  { key: 'textMuted', label: 'Text Muted' }
]

export default function Settings() {
  const { settings, updateSettings } = useStore()
  const [creating, setCreating] = useState(false)
  const [newScheme, setNewScheme] = useState<ColorScheme>({ id: '', name: 'My Theme', ...BLANK_SCHEME })
  const [activeColorField, setActiveColorField] = useState<string | null>(null)
  const [startup, setStartup] = useState(false)
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [restoreConfirm, setRestoreConfirm] = useState<string | null>(null)
  const [backupFlash, setBackupFlash] = useState(false)

  const refreshBackups = () => { window.electronAPI?.listBackups?.().then(setBackups).catch(() => {}) }

  const [mobile, setMobile] = useState<MobileInfo | null>(null)
  const [qr, setQr] = useState<string>('')

  const refreshMobile = async () => {
    try {
      const info = await window.electronAPI.mobileGetInfo()
      setMobile(info)
      if (info.running && info.urls.length > 0) {
        setQr(await QRCode.toDataURL(info.urls[0], { margin: 1, width: 190, color: { dark: '#0d0d0dff', light: '#f0f0f0ff' } }))
      } else {
        setQr('')
      }
    } catch { /* main not ready */ }
  }

  useEffect(() => {
    window.electronAPI?.getStartup?.().then(setStartup).catch(() => {})
    refreshBackups()
    refreshMobile()
  }, [])

  const toggleMobile = async (enabled: boolean) => {
    updateSettings({ mobileEnabled: enabled })
    await window.electronAPI.mobileSetEnabled(enabled)
    refreshMobile()
  }

  const toggleStartup = async (enabled: boolean) => {
    setStartup(enabled)
    try { setStartup(await window.electronAPI.setStartup(enabled)) } catch { /* keep optimistic value */ }
  }

  const backupNow = async () => {
    await window.electronAPI?.backupNow?.()
    refreshBackups()
    setBackupFlash(true)
    setTimeout(() => setBackupFlash(false), 1500)
  }

  const restoreBackup = async (name: string) => {
    const ok = await window.electronAPI?.restoreBackup?.(name)
    if (ok) window.location.reload()
    else setRestoreConfirm(null)
  }

  const allSchemes = [...DEFAULT_COLOR_SCHEMES, ...(settings.customColorSchemes || [])]

  const handleSaveCustom = () => {
    if (!newScheme.name.trim()) return
    const scheme: ColorScheme = { ...newScheme, id: uuidv4() }
    updateSettings({
      customColorSchemes: [...(settings.customColorSchemes || []), scheme],
      colorSchemeId: scheme.id
    })
    setCreating(false)
    setNewScheme({ id: '', name: 'My Theme', ...BLANK_SCHEME })
  }

  const handleDeleteCustom = (id: string) => {
    const remaining = (settings.customColorSchemes || []).filter((s) => s.id !== id)
    const newId = settings.colorSchemeId === id ? 'forest' : settings.colorSchemeId
    updateSettings({ customColorSchemes: remaining, colorSchemeId: newId })
  }

  return (
    <div className="settings-view">
      <div className="board-header">
        <h1 className="board-title">Settings</h1>
      </div>

      <div className="settings-body">
        {/* Color Schemes */}
        <section className="settings-section">
          <h2 className="settings-section-title">Color Scheme</h2>
          <div className="scheme-grid">
            {allSchemes.map((scheme) => {
              const isCustom = !DEFAULT_COLOR_SCHEMES.find((s) => s.id === scheme.id)
              return (
                <motion.div
                  key={scheme.id}
                  className={`scheme-card ${settings.colorSchemeId === scheme.id ? 'active' : ''}`}
                  onClick={() => updateSettings({ colorSchemeId: scheme.id })}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <div className="scheme-preview" style={{ background: scheme.background }}>
                    <div className="scheme-bar" style={{ background: scheme.surface, borderColor: scheme.border }}>
                      <div className="scheme-dot" style={{ background: scheme.primary }} />
                      <div className="scheme-dot" style={{ background: scheme.textSecondary, opacity: 0.5 }} />
                    </div>
                    <div className="scheme-line" style={{ background: scheme.primary, opacity: 0.8 }} />
                    <div className="scheme-line" style={{ background: scheme.textMuted, opacity: 0.5, width: '65%' }} />
                  </div>
                  <div className="scheme-info">
                    <span className="scheme-name">{scheme.name}</span>
                    {settings.colorSchemeId === scheme.id && <span className="scheme-active-badge">✓</span>}
                  </div>
                  {isCustom && (
                    <button className="scheme-delete" onClick={(e) => { e.stopPropagation(); handleDeleteCustom(scheme.id) }} title="Delete theme">×</button>
                  )}
                </motion.div>
              )
            })}

            <motion.div className="scheme-card create-card" onClick={() => setCreating(true)} whileHover={{ scale: 1.04 }}>
              <div className="scheme-preview create-preview">
                <span className="create-plus">+</span>
              </div>
              <span className="scheme-name">Custom Theme</span>
            </motion.div>
          </div>

          {creating && (
            <motion.div className="custom-theme-builder" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <div className="builder-header">
                <input
                  className="detail-input"
                  value={newScheme.name}
                  onChange={(e) => setNewScheme((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Theme name"
                />
              </div>
              <div className="color-fields">
                {COLOR_FIELDS.map(({ key, label }) => (
                  <div key={key} className="color-field-row">
                    <span className="color-field-label">{label}</span>
                    <div className="color-swatch-btn" style={{ background: newScheme[key] }} onClick={() => setActiveColorField(activeColorField === key ? null : key)} />
                    <span className="color-hex">{newScheme[key]}</span>
                    {activeColorField === key && (
                      <div className="color-picker-popover">
                        <HexColorPicker color={newScheme[key]} onChange={(c) => setNewScheme((s) => ({ ...s, [key]: c }))} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="builder-actions">
                <button className="btn-primary" onClick={handleSaveCustom}>Save Theme</button>
                <button className="btn-ghost" onClick={() => setCreating(false)}>Cancel</button>
              </div>
            </motion.div>
          )}
        </section>

        {/* Notifications */}
        <section className="settings-section">
          <h2 className="settings-section-title">Notifications</h2>
          <div className="settings-row">
            <span className="settings-label">Enable notifications</span>
            <label className="toggle">
              <input type="checkbox" checked={settings.notifications?.enabled ?? true}
                onChange={(e) => updateSettings({ notifications: { ...settings.notifications, enabled: e.target.checked } })} />
              <span className="toggle-track" />
            </label>
          </div>
          <div className="settings-row">
            <span className="settings-label">Default reminder (minutes before due)</span>
            <input
              type="number"
              className="detail-input narrow"
              min={5}
              max={10080}
              value={settings.notifications?.defaultReminderMinutesBefore ?? 60}
              onChange={(e) => updateSettings({ notifications: { ...settings.notifications, defaultReminderMinutesBefore: Number(e.target.value) } })}
            />
          </div>
        </section>

        {/* Calendar */}
        <section className="settings-section">
          <h2 className="settings-section-title">Calendar</h2>
          <div className="settings-row">
            <span className="settings-label">Week starts on</span>
            <select className="detail-select narrow"
              value={settings.startOfWeek}
              onChange={(e) => updateSettings({ startOfWeek: Number(e.target.value) as 0 | 1 })}>
              <option value={0}>Sunday</option>
              <option value={1}>Monday</option>
            </select>
          </div>
        </section>

        {/* App behavior */}
        <section className="settings-section">
          <h2 className="settings-section-title">App</h2>
          <div className="settings-row">
            <div>
              <span className="settings-label">{isMac ? 'Launch when macOS starts' : 'Launch when Windows starts'}</span>
              <p className="settings-hint">{isMac ? 'Starts hidden in the background so reminders always work.' : 'Starts hidden in the tray so reminders always work.'}</p>
            </div>
            <label className="toggle">
              <input type="checkbox" checked={startup} onChange={(e) => toggleStartup(e.target.checked)} />
              <span className="toggle-track" />
            </label>
          </div>
          <div className="settings-row">
            <div>
              <span className="settings-label">{isMac ? 'Keep running in menu bar when closed' : 'Keep running in tray when closed'}</span>
              <p className="settings-hint">{isMac ? 'Closing the window hides it instead of quitting; reminders keep firing. Quit fully from the menu bar icon or ⌘Q.' : 'Closing the window hides it instead of quitting; reminders keep firing. Quit fully from the tray icon.'}</p>
            </div>
            <label className="toggle">
              <input type="checkbox" checked={settings.minimizeToTray !== false}
                onChange={(e) => updateSettings({ minimizeToTray: e.target.checked })} />
              <span className="toggle-track" />
            </label>
          </div>
        </section>

        {/* Backups */}
        <section className="settings-section">
          <h2 className="settings-section-title">Backups</h2>
          <div className="settings-row">
            <div>
              <span className="settings-label">Automatic backups</span>
              <p className="settings-hint">A snapshot of all your data is saved automatically each day you use the app (last 10 kept).</p>
            </div>
            <button className="btn-ghost small" onClick={backupNow}>{backupFlash ? 'Backed up ✓' : 'Back up now'}</button>
          </div>
          {backups.length > 0 && (
            <div className="backup-list">
              {backups.map(b => (
                <div key={b.name} className="backup-row">
                  <span className="backup-name">{b.name.replace(/^backup-/, '').replace(/\.json$/, '')}</span>
                  <span className="backup-meta">{format(new Date(b.mtime), 'MMM d, yyyy h:mm a')} · {(b.size / 1024).toFixed(1)} KB</span>
                  {restoreConfirm === b.name ? (
                    <span className="clear-confirm">
                      Replace current data?
                      <button className="btn-primary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => restoreBackup(b.name)}>Restore</button>
                      <button className="btn-ghost small" onClick={() => setRestoreConfirm(null)}>Cancel</button>
                    </span>
                  ) : (
                    <button className="btn-ghost small" onClick={() => setRestoreConfirm(b.name)}>Restore</button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Mobile companion */}
        <section className="settings-section">
          <h2 className="settings-section-title">Mobile app</h2>
          <div className="settings-row">
            <div>
              <span className="settings-label">Phone companion (syncs with this app)</span>
              <p className="settings-hint">
                {isMac
                  ? 'Your phone and this Mac must be on the same Wi-Fi, and Munazum must be running (it stays in the menu bar). If prompted, allow Local Network access so your phone can connect.'
                  : "Your phone and this computer must be on the same Wi-Fi, and Munazum must be running (it stays in the tray). If the phone can't connect, allow Munazum through Windows Firewall when asked."}
              </p>
            </div>
            <label className="toggle">
              <input type="checkbox" checked={settings.mobileEnabled !== false} onChange={(e) => toggleMobile(e.target.checked)} />
              <span className="toggle-track" />
            </label>
          </div>
          {settings.mobileEnabled !== false && mobile?.running && (
            <div className="mobile-pair">
              {qr && <img className="mobile-qr" src={qr} alt="Scan to open Munazum on your phone" />}
              <div className="mobile-pair-info">
                <p className="settings-label" style={{ fontWeight: 700 }}>Scan with your phone's camera</p>
                <p className="settings-hint">Then tap Share → <b>Add to Home Screen</b> to install it like an app.</p>
                {mobile.urls.map(u => <div key={u} className="mobile-url">{u}</div>)}
              </div>
            </div>
          )}
          {settings.mobileEnabled !== false && mobile && !mobile.running && (
            <p className="settings-hint">Server not running — try toggling off and on, or restart the app.</p>
          )}
        </section>

        {/* About */}
        <section className="settings-section">
          <h2 className="settings-section-title">About</h2>
          <p className="settings-about">Munazum v1.0.0 — Organize Everything.</p>
          <p className="settings-about muted">
            <kbd>{modShortcut('K')}</kbd> search &nbsp;·&nbsp; <kbd>{modShortcut('N')}</kbd> new task &nbsp;·&nbsp; <kbd>{modShortcut('1..4')}</kbd> switch views (Board, Calendar, Notebook, Settings) &nbsp;·&nbsp; <kbd>{modShortcut('Z')}</kbd>/<kbd>{REDO_SHORTCUT}</kbd> undo/redo &nbsp;·&nbsp; <kbd>{modShortcut('S')}</kbd> save note &nbsp;·&nbsp; <kbd>←</kbd>/<kbd>→</kbd> move through calendar &nbsp;·&nbsp; <kbd>Esc</kbd> close panel
          </p>
        </section>
      </div>
    </div>
  )
}
