import { app, shell, BrowserWindow, ipcMain, Notification, Tray, Menu, dialog } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, unlinkSync } from 'fs'
import { createServer, Server, IncomingMessage, ServerResponse } from 'http'
import { networkInterfaces, hostname } from 'os'
import { randomBytes } from 'crypto'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import Store from 'electron-store'
import schedule from 'node-schedule'

// Some GPUs (notably AMD / hybrid-GPU setups) paint the Electron window black
// while the DOM renders fine — i.e. a compositing failure. Disabling hardware
// acceleration is the reliable cross-machine fix for this productivity app.
app.disableHardwareAcceleration()

const store = new Store()
const scheduledJobs = new Map<string, schedule.Job>()
let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

// Only one instance; a second launch just surfaces the existing window
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) { mainWindow.show(); mainWindow.focus() }
  })
}

app.on('before-quit', () => { isQuitting = true })

// App icon: packaged → resources/icon.ico, dev → project resources folder
function resolveIcon(): string | undefined {
  const candidates = [
    join(process.resourcesPath || '', 'icon.ico'),
    join(__dirname, '../../resources/icon.ico')
  ]
  return candidates.find(p => { try { return existsSync(p) } catch { return false } })
}

/* ─── Backups: rotating snapshots of appData in userData/backups ─── */
const backupsDir = () => join(app.getPath('userData'), 'backups')

function pruneBackups(keep: number): void {
  try {
    const files = readdirSync(backupsDir()).filter(f => f.endsWith('.json'))
      .map(f => ({ f, m: statSync(join(backupsDir(), f)).mtimeMs }))
      .sort((a, b) => b.m - a.m)
    files.slice(keep).forEach(({ f }) => { try { unlinkSync(join(backupsDir(), f)) } catch { /* ignore */ } })
  } catch { /* ignore */ }
}

function writeBackup(manual = false): string | null {
  try {
    const data = store.get('appData')
    if (!data) return null
    mkdirSync(backupsDir(), { recursive: true })
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    const name = manual
      ? `backup-${day}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.json`
      : `backup-${day}.json`
    writeFileSync(join(backupsDir(), name), JSON.stringify(data))
    pruneBackups(10)
    return name
  } catch { return null }
}

function createWindow(): BrowserWindow {
  const startHidden = process.argv.includes('--hidden')
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 620,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#101213', // matches the loading video's background
    title: 'Munazum',
    icon: resolveIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })
  mainWindow = win

  win.on('ready-to-show', () => {
    if (!startHidden) { win.maximize(); win.show() }
  })

  // Closing hides to tray (reminders keep working) unless the user turned it off
  win.on('close', (e) => {
    const data = store.get('appData') as { settings?: { minimizeToTray?: boolean } } | undefined
    const minimize = data?.settings?.minimizeToTray !== false
    if (!isQuitting && minimize) { e.preventDefault(); win.hide() }
  })

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

function createTray(): void {
  const iconPath = resolveIcon()
  if (!iconPath) return
  tray = new Tray(iconPath)
  tray.setToolTip('Munazum — Organize Everything')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Munazum', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus() } } },
    { type: 'separator' },
    { label: 'Quit', click: () => { isQuitting = true; app.quit() } }
  ]))
  tray.on('click', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus() } })
}

function showWindow(): void {
  if (mainWindow) { mainWindow.show(); mainWindow.focus() }
}

function scheduleNotification(taskId: string, title: string, body: string, time: Date): void {
  cancelNotification(taskId)
  if (time <= new Date()) return
  const job = schedule.scheduleJob(time, () => {
    if (Notification.isSupported()) {
      const n = new Notification({ title, body, icon: resolveIcon() })
      n.on('click', showWindow)
      n.show()
    }
    // In-app toast with snooze options (shows now, or next time the window opens)
    mainWindow?.webContents.send('reminder:fired', { taskId, taskTitle: body })
  })
  if (job) scheduledJobs.set(taskId, job)
}

function cancelNotification(taskId: string): void {
  const job = scheduledJobs.get(taskId)
  if (job) {
    job.cancel()
    scheduledJobs.delete(taskId)
  }
}

function restoreScheduledNotifications(): void {
  const data = store.get('appData') as { tasks?: any[] } | undefined
  if (!data?.tasks) return
  const now = new Date()
  data.tasks.forEach((task) => {
    if (task.reminder?.enabled && task.reminder?.time && !task.isComplete) {
      const reminderTime = new Date(task.reminder.time)
      if (reminderTime > now) {
        scheduleNotification(task.id, 'Task Reminder', task.title, reminderTime)
      }
    }
  })
}

/* ─── Mobile companion: LAN HTTP server serving a phone web app + sync API ───
   The phone talks to this server; every operation is forwarded to the RENDERER
   (the single source of truth) so recurring tasks, ordering, history, and
   autosave behave exactly like desktop interactions. */
const MOBILE_BASE_PORT = 8765
let mobileServer: Server | null = null
let mobilePort = 0
let mobileKey = ''

function resolveMobileHtml(): string | null {
  const candidates = [
    join(process.resourcesPath || '', 'mobile.html'),
    join(__dirname, '../../resources/mobile.html')
  ]
  const p = candidates.find(c => { try { return existsSync(c) } catch { return false } })
  try { return p ? readFileSync(p, 'utf-8') : null } catch { return null }
}

function lanIPs(): string[] {
  const out: string[] = []
  const ifs = networkInterfaces()
  for (const name of Object.keys(ifs)) {
    for (const i of ifs[name] || []) {
      if (i.family === 'IPv4' && !i.internal) out.push(i.address)
    }
  }
  return out
}

// Ask the live renderer for state / to apply an op; falls back to disk for reads.
let mobileNonce = 0
function askRenderer(kind: 'state' | 'op', payload?: unknown): Promise<{ ok: boolean; data: unknown }> {
  return new Promise((resolve) => {
    const win = mainWindow
    if (!win || win.isDestroyed() || win.webContents.isDestroyed()) {
      resolve(kind === 'state' ? { ok: true, data: store.get('appData') } : { ok: false, data: null })
      return
    }
    const nonce = String(++mobileNonce)
    const timer = setTimeout(() => {
      ipcMain.removeListener('mobile:reply', handler)
      resolve(kind === 'state' ? { ok: true, data: store.get('appData') } : { ok: false, data: null })
    }, 2000)
    const handler = (_e: unknown, n: string, data: unknown): void => {
      if (n !== nonce) return
      clearTimeout(timer)
      ipcMain.removeListener('mobile:reply', handler)
      resolve({ ok: true, data })
    }
    ipcMain.on('mobile:reply', handler)
    win.webContents.send('mobile:request', nonce, kind, payload ?? null)
  })
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', c => { body += c; if (body.length > 2_000_000) { reject(new Error('too large')); req.destroy() } })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, code: number, data: unknown): void {
  const body = JSON.stringify(data)
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(body)
}

async function handleMobileRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url || '/', `http://localhost:${mobilePort}`)
  const authed = url.searchParams.get('key') === mobileKey || req.headers['x-munazum-key'] === mobileKey

  if (url.pathname === '/' && req.method === 'GET') {
    const html = resolveMobileHtml()
    if (!html) { res.writeHead(500); res.end('mobile app missing'); return }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(html)
    return
  }
  if (url.pathname === '/manifest.webmanifest' && req.method === 'GET') {
    sendJson(res, 200, {
      name: 'Munazum', short_name: 'Munazum', display: 'standalone',
      background_color: '#0d0d0d', theme_color: '#0d0d0d', start_url: '/',
      icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png' }]
    })
    return
  }
  if (url.pathname === '/icon.png' && req.method === 'GET') {
    const p = [join(process.resourcesPath || '', 'icon.png'), join(__dirname, '../../resources/icon.png')].find(c => existsSync(c))
    if (!p) { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' })
    res.end(readFileSync(p))
    return
  }

  if (!authed) { sendJson(res, 401, { error: 'bad key' }); return }

  if (url.pathname === '/api/data' && req.method === 'GET') {
    const r = await askRenderer('state')
    sendJson(res, 200, r.data)
    return
  }
  if (url.pathname === '/api/op' && req.method === 'POST') {
    try {
      const op = JSON.parse(await readBody(req))
      const r = await askRenderer('op', op)
      if (!r.ok) { sendJson(res, 503, { error: 'desktop app not ready' }); return }
      sendJson(res, 200, r.data)
    } catch {
      sendJson(res, 400, { error: 'bad request' })
    }
    return
  }
  res.writeHead(404)
  res.end()
}

function startMobileServer(): void {
  if (mobileServer) return
  const data = store.get('appData') as { settings?: { mobileEnabled?: boolean } } | undefined
  if (data?.settings?.mobileEnabled === false) return
  const tryListen = (port: number, attempts: number): void => {
    const srv = createServer((req, res) => { handleMobileRequest(req, res).catch(() => { try { res.writeHead(500); res.end() } catch { /* ignore */ } }) })
    srv.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && attempts > 0) tryListen(port + 1, attempts - 1)
      else mobileServer = null
    })
    srv.listen(port, '0.0.0.0', () => { mobileServer = srv; mobilePort = port })
  }
  tryListen(MOBILE_BASE_PORT, 10)
}

function stopMobileServer(): void {
  mobileServer?.close()
  mobileServer = null
  mobilePort = 0
}

// One-time pairing key, persisted in settings (renderer preserves unknown keys on save)
function ensureMobileKey(): void {
  const data = store.get('appData') as { settings?: Record<string, unknown> } | undefined
  const existing = data?.settings?.mobileKey
  if (typeof existing === 'string' && existing.length >= 6) { mobileKey = existing; return }
  mobileKey = randomBytes(4).toString('hex')
  if (data) store.set('appData', { ...data, settings: { ...(data.settings || {}), mobileKey } })
}

/* ─── Section export (PDF via printToPDF, Word via HTML .doc) ─── */
function exportHtml(title: string, html: string, font: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { font-family: ${font || "'Segoe UI', sans-serif"}; color: #1a1a1a; background: #fff; padding: 48px; line-height: 1.7; font-size: 14px; }
    h1.export-title { font-size: 26px; margin-bottom: 24px; border-bottom: 2px solid #4BAB62; padding-bottom: 10px; }
    img { max-width: 100%; }
    table { border-collapse: collapse; width: 100%; margin: 0.8em 0; }
    th, td { border: 1px solid #ccc; padding: 8px 12px; text-align: left; }
    th { background: #f2f2f2; }
    blockquote { border-left: 3px solid #4BAB62; padding: 4px 0 4px 16px; color: #555; margin: 0.8em 0; }
    pre { background: #f5f5f5; border: 1px solid #ddd; border-radius: 6px; padding: 12px; overflow-x: auto; }
    code { background: #f5f5f5; border-radius: 4px; padding: 1px 5px; font-family: Consolas, monospace; }
    a { color: #2f7a43; }
    ul[data-type="taskList"] { list-style: none; padding-left: 0; }
  </style></head><body><h1 class="export-title">${title}</h1>${html}</body></html>`
}

async function exportSection(format: 'pdf' | 'doc', title: string, html: string, font: string): Promise<string | null> {
  const safe = (title || 'section').replace(/[\\/:*?"<>|]/g, '_')
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow!, {
    title: `Export "${title}"`,
    defaultPath: join(app.getPath('documents'), `${safe}.${format === 'pdf' ? 'pdf' : 'doc'}`),
    filters: format === 'pdf' ? [{ name: 'PDF', extensions: ['pdf'] }] : [{ name: 'Word Document', extensions: ['doc'] }]
  })
  if (canceled || !filePath) return null

  const doc = exportHtml(title, html, font)
  if (format === 'doc') {
    // Word opens HTML-content .doc files natively
    writeFileSync(filePath, doc, 'utf-8')
    return filePath
  }
  const printWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
  try {
    await printWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(doc))
    const pdf = await printWin.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 } })
    writeFileSync(filePath, pdf)
    return filePath
  } finally {
    printWin.destroy()
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.munazum.app')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle('store:load', () => store.get('appData', null))
  ipcMain.handle('store:save', (_, data) => {
    store.set('appData', data)
    writeBackup(false) // rotating daily backup on save
  })

  ipcMain.handle('notifications:schedule', (_, { taskId, title, body, time }) => {
    scheduleNotification(taskId, title, body, new Date(time))
  })
  ipcMain.handle('notifications:cancel', (_, taskId: string) => {
    cancelNotification(taskId)
  })

  ipcMain.handle('backups:list', () => {
    try {
      mkdirSync(backupsDir(), { recursive: true })
      return readdirSync(backupsDir()).filter(f => f.endsWith('.json'))
        .map(f => { const st = statSync(join(backupsDir(), f)); return { name: f, mtime: st.mtimeMs, size: st.size } })
        .sort((a, b) => b.mtime - a.mtime)
    } catch { return [] }
  })
  ipcMain.handle('backups:now', () => writeBackup(true))
  ipcMain.handle('backups:restore', (_, name: string) => {
    // Only accept plain filenames from our backups dir (no path traversal)
    if (!/^backup-[\w-]+\.json$/.test(name)) return false
    try {
      const raw = readFileSync(join(backupsDir(), name), 'utf-8')
      const parsed = JSON.parse(raw)
      writeBackup(true) // safety snapshot of current data before restoring
      store.set('appData', parsed)
      return true
    } catch { return false }
  })

  // Windows matches the registry value exactly, so getLoginItemSettings must be
  // queried with the same args used when setting it — otherwise it reports false.
  ipcMain.handle('app:getStartup', () => app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin)
  ipcMain.handle('app:setStartup', (_, enabled: boolean) => {
    app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'] })
    return app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin
  })

  ipcMain.handle('export:section', (_, { format, title, html, font }) => exportSection(format, title, html, font))

  ipcMain.handle('mobile:getInfo', () => {
    // IPs first (always scannable right now); <pc-name>.local listed as a
    // DHCP-proof alternative — but underscores in hostnames break mDNS on
    // some phones, so it must not be the QR target.
    const hosts = [...lanIPs(), `${hostname().toLowerCase()}.local`]
    return {
      running: !!mobileServer,
      port: mobilePort,
      key: mobileKey,
      ips: lanIPs(),
      urls: hosts.map(h => `http://${h}:${mobilePort}/?key=${mobileKey}`)
    }
  })
  ipcMain.handle('mobile:setEnabled', (_, enabled: boolean) => {
    if (enabled) startMobileServer()
    else stopMobileServer()
    return !!mobileServer
  })

  ensureMobileKey()
  startMobileServer()
  restoreScheduledNotifications()
  createWindow()
  createTray()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
    else showWindow()
  })
})

app.on('window-all-closed', () => {
  schedule.gracefulShutdown().then(() => {
    if (process.platform !== 'darwin') app.quit()
  })
})
