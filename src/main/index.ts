import { app, shell, BrowserWindow, ipcMain, Notification, Tray, Menu, dialog, nativeImage } from 'electron'
import type { MenuItemConstructorOptions, NativeImage } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, unlinkSync } from 'fs'
import { createServer, Server, IncomingMessage, ServerResponse } from 'http'
import { networkInterfaces, hostname } from 'os'
import { randomBytes } from 'crypto'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import Store from 'electron-store'
import schedule from 'node-schedule'

const isMac = process.platform === 'darwin'
const isWin = process.platform === 'win32'

// Some GPUs (notably AMD / hybrid-GPU setups) paint the Electron window black
// while the DOM renders fine — i.e. a compositing failure. Disabling hardware
// acceleration is the reliable cross-machine fix for this productivity app.
app.disableHardwareAcceleration()

const store = new Store()
const scheduledJobs = new Map<string, schedule.Job>()
const pendingReminders: { taskId: string; taskTitle: string }[] = []
let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

// Only one instance; a second launch just surfaces the existing window
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showWindow()
  })
}

app.on('before-quit', () => { isQuitting = true })

function resolveResource(filename: string): string | undefined {
  const candidates = [
    join(process.resourcesPath || '', filename),
    join(__dirname, '../../resources', filename)
  ]
  return candidates.find(p => { try { return existsSync(p) } catch { return false } })
}

// App icon: Windows prefers .ico, macOS/Linux use .png
function resolveIcon(): string | undefined {
  if (isWin) return resolveResource('icon.ico') || resolveResource('icon.png')
  return resolveResource('icon.png')
}

function resolveTrayIcon(): string | NativeImage | undefined {
  if (!isMac) return resolveIcon()
  const templatePath = resolveResource('trayTemplate.png')
  if (templatePath) {
    const img = nativeImage.createFromPath(templatePath)
    img.setTemplateImage(true)
    return img
  }
  const pngPath = resolveResource('icon.png')
  if (!pngPath) return undefined
  const img = nativeImage.createFromPath(pngPath).resize({ width: 16, height: 16 })
  img.setTemplateImage(true)
  return img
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

function createApplicationMenu(): void {
  if (!isMac) return
  const template: MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        {
          label: 'Settings…',
          accelerator: 'CommandOrControl+,',
          click: () => {
            showWindow()
            mainWindow?.webContents.send('app:openSettings')
          }
        },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'File',
      submenu: [{ role: 'close' }]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'pasteAndMatchStyle' },
        { role: 'delete' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        ...(is.dev
          ? ([
              { role: 'reload' },
              { role: 'forceReload' },
              { role: 'toggleDevTools' },
              { type: 'separator' }
            ] as MenuItemConstructorOptions[])
          : []),
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        { role: 'front' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow(forceShow = false): BrowserWindow {
  const startHidden = !forceShow && (
    process.argv.includes('--hidden') ||
    (isMac && app.getLoginItemSettings().wasOpenedAsHidden)
  )
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 620,
    show: false,
    ...(isMac
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 14, y: 14 } }
      : { autoHideMenuBar: true }),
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

  win.webContents.once('did-finish-load', () => {
    while (pendingReminders.length > 0) {
      const next = pendingReminders.shift()
      if (next) win.webContents.send('reminder:fired', next)
    }
  })

  // Closing hides to tray (reminders keep working) unless the user turned it off
  win.on('close', (e) => {
    const data = store.get('appData') as { settings?: { minimizeToTray?: boolean } } | undefined
    const minimize = data?.settings?.minimizeToTray !== false
    if (!isQuitting && minimize) { e.preventDefault(); win.hide() }
  })

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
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
  const icon = resolveTrayIcon()
  if (!icon) return
  tray = new Tray(icon)
  tray.setToolTip('Munazum — Organize Everything')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Munazum', click: showWindow },
    { type: 'separator' },
    { label: 'Quit', click: () => { isQuitting = true; app.quit() } }
  ]))
  // On macOS, clicking a menu bar item with a contextMenu opens the menu natively
  if (!isMac) {
    tray.on('click', showWindow)
  }
}

function showWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow(true)
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function scheduleNotification(taskId: string, title: string, body: string, time: Date): void {
  cancelNotification(taskId)
  if (time <= new Date()) return
  const job = schedule.scheduleJob(time, () => {
    if (Notification.isSupported()) {
      const opts: Electron.NotificationConstructorOptions = { title, body }
      if (!isMac) {
        const icon = resolveIcon()
        if (icon) opts.icon = icon
      } else {
        opts.actions = [{ type: 'button', text: 'Snooze 10 min' }]
      }
      const n = new Notification(opts)
      n.on('click', showWindow)
      if (isMac) {
        n.on('action', (_event, index) => {
          if (index === 0) {
            const nextTime = new Date(Date.now() + 10 * 60000)
            scheduleNotification(taskId, title, body, nextTime)
            if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
              mainWindow.webContents.send('reminder:snoozed', { taskId, time: nextTime.toISOString() })
            }
          }
        })
      }
      n.show()
    }
    // In-app toast with snooze options (shows now, or next time the window opens)
    const payload = { taskId, taskTitle: body }
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('reminder:fired', payload)
    } else if (!pendingReminders.some(r => r.taskId === taskId)) {
      pendingReminders.push(payload)
    }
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
  const p = resolveResource('mobile.html')
  try { return p ? readFileSync(p, 'utf-8') : null } catch { return null }
}

const VIRTUAL_IFACE_RE = /^(awdl|llw|utun|bridge|lo|gif|stf|anpi|ap|vnic|vmnet|docker|veth|br-|tun|tap)/i
const WIN_VIRTUAL_IFACE_RE = /vEthernet|Loopback|VMware|VirtualBox|Hyper-V|WSL/i

function interfacePriority(name: string): number {
  if (name === 'en0') return 0
  if (name === 'en1') return 1
  if (/^en\d+$/i.test(name)) return 2
  if (/wi-?fi|ethernet/i.test(name)) return 2
  return 3
}

function lanIPs(): string[] {
  const preferred: { address: string; priority: number }[] = []
  const fallback: string[] = []
  const ifs = networkInterfaces()
  for (const name of Object.keys(ifs)) {
    const isVirtual = VIRTUAL_IFACE_RE.test(name) || WIN_VIRTUAL_IFACE_RE.test(name)
    for (const i of ifs[name] || []) {
      if (i.family !== 'IPv4' || i.internal) continue
      if (i.address.startsWith('169.254.')) continue
      if (!isVirtual) {
        preferred.push({ address: i.address, priority: interfacePriority(name) })
      } else {
        fallback.push(i.address)
      }
    }
  }
  preferred.sort((a, b) => a.priority - b.priority)
  const out = preferred.map(p => p.address)
  return Array.from(new Set(out.length > 0 ? out : fallback))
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
    const p = resolveResource('icon.png')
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
    body { font-family: ${font || "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"}; color: #1a1a1a; background: #fff; padding: 48px; line-height: 1.7; font-size: 14px; }
    h1.export-title { font-size: 26px; margin-bottom: 24px; border-bottom: 2px solid #4BAB62; padding-bottom: 10px; }
    img { max-width: 100%; }
    table { border-collapse: collapse; width: 100%; margin: 0.8em 0; }
    th, td { border: 1px solid #ccc; padding: 8px 12px; text-align: left; }
    th { background: #f2f2f2; }
    blockquote { border-left: 3px solid #4BAB62; padding: 4px 0 4px 16px; color: #555; margin: 0.8em 0; }
    pre { background: #f5f5f5; border: 1px solid #ddd; border-radius: 6px; padding: 12px; overflow-x: auto; }
    code { background: #f5f5f5; border-radius: 4px; padding: 1px 5px; font-family: 'SF Mono', Menlo, Consolas, monospace; }
    a { color: #2f7a43; }
    ul[data-type="taskList"] { list-style: none; padding-left: 0; }
  </style></head><body><h1 class="export-title">${title}</h1>${html}</body></html>`
}

async function exportSection(format: 'pdf' | 'doc', title: string, html: string, font: string): Promise<string | null> {
  const safe = (title || 'section').replace(/[\\/:*?"<>|]/g, '_')
  const saveOpts: Electron.SaveDialogOptions = {
    title: `Export "${title}"`,
    defaultPath: join(app.getPath('documents'), `${safe}.${format === 'pdf' ? 'pdf' : 'doc'}`),
    filters: format === 'pdf' ? [{ name: 'PDF', extensions: ['pdf'] }] : [{ name: 'Word Document', extensions: ['doc'] }]
  }
  const { canceled, filePath } = mainWindow && !mainWindow.isDestroyed()
    ? await dialog.showSaveDialog(mainWindow, saveOpts)
    : await dialog.showSaveDialog(saveOpts)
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
  if (isWin) electronApp.setAppUserModelId('com.munazum.app')
  if (isMac) {
    createApplicationMenu()
    if (is.dev) {
      const icon = resolveIcon()
      if (icon) app.dock?.setIcon(icon)
    }
  }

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
  ipcMain.handle('app:getStartup', () =>
    isMac ? app.getLoginItemSettings().openAtLogin : app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin
  )
  ipcMain.handle('app:setStartup', (_, enabled: boolean) => {
    if (isMac) {
      app.setLoginItemSettings({ openAtLogin: enabled, openAsHidden: true })
      return app.getLoginItemSettings().openAtLogin
    }
    app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'] })
    return app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin
  })

  ipcMain.handle('export:section', (_, { format, title, html, font }) => exportSection(format, title, html, font))

  ipcMain.handle('mobile:getInfo', () => {
    // IPs first (always scannable right now); <pc-name>.local listed as a
    // DHCP-proof alternative — but underscores in hostnames break mDNS on
    // some phones, so it must not be the QR target.
    const ips = lanIPs()
    const hosts = [...ips, `${hostname().toLowerCase()}.local`]
    return {
      running: !!mobileServer,
      port: mobilePort,
      key: mobileKey,
      ips,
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
    if (BrowserWindow.getAllWindows().length === 0) createWindow(true)
    else showWindow()
  })
})

app.on('window-all-closed', () => {
  if (!isMac) {
    schedule.gracefulShutdown().then(() => app.quit())
  }
})

app.on('will-quit', () => {
  stopMobileServer()
  void schedule.gracefulShutdown()
})
