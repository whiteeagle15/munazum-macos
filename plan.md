# Munazum — macOS Port Plan

## Goal
Port Munazum from Windows-only Electron to a clean, native-feeling cross-platform macOS app (Apple Silicon `arm64` + Intel `x64`) **without breaking existing Windows support**.

---

## Phase 0: Codebase Audit (Do This First)
Inspect the codebase and record exact file paths before making edits:
1. Read `package.json`, `electron-builder.json`, `electron.vite.config.ts`, and `tsconfig*.json`.
2. Scan `src/` for Windows-specific assumptions:
   - `process.platform`, `win32`, `APPDATA`, `\\` path separators, `setAppUserModelId`
   - `child_process` (`exec`, `spawn`, `powershell`, `cmd`, `explorer`)
   - Window creation (`BrowserWindow`, `frame: false`, `titleBarStyle`, `titleBarOverlay`)
   - Tray setup (`new Tray`, `.ico` references, tray click handlers)
   - Notifications (`new Notification`, `toastXml`, snooze actions)
   - Startup (`setLoginItemSettings`)
   - Keyboard listeners (`ctrlKey`, `metaKey`, shortcut tooltips/UI strings)
   - Networking (`os.networkInterfaces()` for mobile companion QR code)
   - Export features (PDF / Word export paths, `shell.openPath`, `dialog.showSaveDialog`)
   - Native npm dependencies in `package.json` that may fail or behave differently on macOS.
3. Append a brief **Audit Findings** section to the bottom of this file with exact file paths before starting Phase 1.

---

## Phase 1: Main Process & macOS OS Integration
1. **Cross-Platform Platform Helper**
   - Expose `platform: process.platform` (or `isMac: process.platform === 'darwin'`) safely via preload (`contextBridge`) so the renderer can adapt chrome and shortcut labels cleanly.
2. **Application Menu (Critical on macOS)**
   - Register a native macOS `Menu` when `process.platform === 'darwin'` including:
     - App menu (About, Settings `Cmd+,`, Services, Hide, Hide Others, Show All, Quit `Cmd+Q`)
     - Edit menu (`Undo`, `Redo`, `Cut`, `Copy`, `Paste`, `Select All`) — required so copy/paste works in inputs and Tiptap
     - Window menu (`Minimize`, `Zoom`, `Close`)
   - Keep Windows menu behavior unchanged (`null` or existing menu).
3. **App Lifecycle & Dock Behavior**
   - `app.on('window-all-closed')`: only call `app.quit()` when `process.platform !== 'darwin'`.
   - `app.on('activate')`: re-show the hidden main window or recreate it if no windows exist.
   - Track an `isQuitting` flag on `app.on('before-quit')` so "minimize to tray on close" hides the window on red-button close, while `Cmd+Q` / Tray Quit genuinely exits.
4. **Paths & Storage**
   - Ensure config and backups use `path.join(app.getPath('userData'), ...)` (maps to `~/Library/Application Support/munazum` on macOS) and never rely on `process.env.APPDATA` or hardcoded backslashes.
5. **Reminders / Notifications with Snooze**
   - Guard Windows-only APIs (`app.setAppUserModelId`, `toastXml`) behind `process.platform === 'win32'`.
   - On macOS, use standard Electron `Notification` with sound and click-to-focus. If snooze relies on Windows toast buttons, provide a working macOS fallback (e.g., macOS notification `actions` if supported + clicking the notification opens/focuses the app with an in-app snooze banner/toast).
6. **Launch at Startup**
   - Update `app.setLoginItemSettings` for macOS: pass `{ openAtLogin }` without Windows-only `path`/`args` flags that break macOS Login Items.
7. **Windows-Only Shell / Export Calls**
   - Replace any Windows-only shell commands with cross-platform Electron APIs (`shell.openPath`, `shell.showItemInFolder`, `shell.openExternal`, `webContents.printToPDF`).

---

## Phase 2: Window Chrome, Menu Bar Tray & UI Polish
1. **Titlebar & Traffic Lights**
   - If the app uses a frameless/custom titlebar:
     - On macOS, configure `titleBarStyle: 'hiddenInset'` (with sensible `trafficLightPosition`, e.g. `{ x: 14, y: 14 }`) instead of `frame: false` + custom Windows buttons.
     - Hide custom Windows minimize/maximize/close buttons on macOS and add left padding (`~72–80px`) to the top-left header/sidebar so traffic lights never overlap UI controls.
     - Ensure `-webkit-app-region: drag` and `no-drag` zones don't block clicks on traffic lights or header buttons.
2. **Menu Bar Tray Icon**
   - Never pass a `.ico` file to `new Tray()` on macOS.
   - Generate a clean macOS tray icon (`resources/trayTemplate.png` at 16x16 and `resources/trayTemplate@2x.png` at 32x32, or resize `icon.png` with `nativeImage` + `setTemplateImage(true)`).
   - Ensure clicking the tray icon on macOS shows the menu or toggles the window cleanly without fighting macOS's default menu bar behavior.
3. **Typography & Styling**
   - Ensure CSS font stacks start with `-apple-system, BlinkMacSystemFont` before `Segoe UI` so typography feels native on macOS.
   - Verify custom scrollbars and drag-and-drop interactions don't clip or glitch on WebKit/Chromium macOS.

---

## Phase 3: macOS Keyboard Shortcuts & Trackpad Zoom
1. **Shortcut Modifiers**
   - Audit every `keydown` / `wheel` listener and global shortcut:
     - Treat `(isMac ? e.metaKey : e.ctrlKey)` as the primary modifier for `N`, `K`, `1`–`4`, `S`, `Z`, etc.
     - Support **both** `Cmd+Shift+Z` and `Cmd+Y` for Redo on macOS.
     - Board zoom: support trackpad pinch-to-zoom (Chromium fires `wheel` with `e.ctrlKey === true` on macOS trackpad pinch!) as well as `Cmd` + wheel.
     - Ensure `Cmd+Z` / `Cmd+Shift+Z` inside Tiptap / text inputs doesn't get hijacked by the global board undo handler (preserve existing input-focus guards).
2. **UI Shortcut Hints**
   - Render `⌘` instead of `Ctrl` in tooltips, menus, modals, and settings when running on macOS.

---

## Phase 4: Local Network Companion Server on macOS
1. **LAN IP Detection**
   - Audit `os.networkInterfaces()` logic used to build the mobile companion URL / QR code.
   - Prefer active non-internal IPv4 addresses on `en0` / `en1` (macOS Wi-Fi/Ethernet) and deprioritize/exclude virtual interfaces (`utun*`, `awdl*`, `llw*`, `bridge*`, `lo0`, Docker/VPN subnets).
2. **macOS Local Network Permission**
   - Add `NSLocalNetworkUsageDescription` to `electron-builder.json` under `mac.extendInfo` explaining that Munazum syncs tasks and notes with the mobile companion over local Wi-Fi.

---

## Phase 5: Icons, Packaging & Build Scripts
1. **macOS App Icon**
   - Generate `resources/icon.icns` from `resources/icon.png` (using `sips` + `iconutil` on macOS, or a Node script/tool if unavailable) while keeping existing Windows `.ico`/`.png` assets intact.
2. **`electron-builder.json`**
   - Add a `mac` configuration block:
     - `icon`: `resources/icon.icns`
     - `category`: `public.app-category.productivity`
     - `target`: `dmg` and `zip` for `arm64` and `x64`
     - `hardenedRuntime`: `false` (or configure `entitlements` appropriately for local unsigned builds)
     - `extendInfo`: include `NSLocalNetworkUsageDescription`
   - Ensure `dmg` config (window size/layout or default) builds cleanly without missing background assets.
3. **`package.json` Scripts**
   - Ensure all scripts are POSIX-compatible (no Windows-only `set FOO=bar` or `copy`).
   - Add:
     - `"dist:mac"`: build for macOS (current arch or both, with unsigned local build option like `CSC_IDENTITY_AUTO_DISCOVERY=false` if no Apple cert is present)
     - `"dist:win"`: preserve the existing Windows build script
4. **Documentation**
   - Briefly update `README.md` with macOS build commands (`npm run dist:mac`), macOS data location (`~/Library/Application Support/munazum`), and `Cmd` shortcut note.

---

## Phase 6: Build & Smoke Verification
Run and verify all of the following before finishing:
1. `npm install` succeeds cleanly on macOS (no broken native modules).
2. TypeScript typecheck passes (`npx tsc --noEmit` or project's typecheck script).
3. Production bundle compiles cleanly (`npm run build`).
4. Packaged macOS app builds cleanly (`CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:mac`) and produces `.app` / `.dmg` in `dist/`.
5. Launch the built app (or `npm run dev`) and confirm zero main-process or renderer console errors on startup.
6. Report a concise summary of changes, exact files touched, build artifacts created, and any manual UI checks needed (e.g., traffic light spacing, tray icon look, QR code sync on phone).

---

## Audit Findings (Phase 0)

- **Build & Packaging (`package.json`, `electron-builder.json`, `tsconfig*.json`, `electron.vite.config.ts`)**
  - Runtime dependencies (`electron-store`, `node-schedule`, `qrcode`) are pure JS; no native C++ addons.
  - `package.json` lacks `typecheck`, `dist:mac`, and `dist:win` scripts.
  - `electron-builder.json` only defines `win` and `nsis` targets; missing `mac`, `dmg`, `resources/icon.icns`, macOS tray template PNGs (`trayTemplate.png` / `trayTemplate@2x.png`), and `NSLocalNetworkUsageDescription`.
- **Main Process & Preload (`src/main/index.ts`, `src/preload/index.ts`, `src/renderer/src/env.d.ts`)**
  - `resolveIcon()` hardcodes `resources/icon.ico` for `BrowserWindow`, `Tray`, and `Notification`. macOS needs `icon.png` / `icon.icns` and a template PNG (`setTemplateImage(true)`) for the menu bar `Tray`.
  - No native macOS `Menu.setApplicationMenu(...)` is set, which prevents `Cmd+C`/`V`/`X`/`A`/`Z`/`Q` from working in inputs/Tiptap on macOS.
  - `createWindow()` uses default window chrome (`autoHideMenuBar: true`) instead of `titleBarStyle: 'hiddenInset'` on macOS; `win.on('closed')` does not clear `mainWindow = null`; `showWindow()` / `activate` do not call `restore()` if minimized.
  - `window-all-closed` runs `schedule.gracefulShutdown()` unconditionally even on `darwin`, which would cancel scheduled reminders when closing the window while staying alive in the Dock/menu bar.
  - `app:getStartup` / `app:setStartup` pass Windows-specific `args: ['--hidden']` to `app.getLoginItemSettings` / `app.setLoginItemSettings`, which breaks macOS Login Items.
  - `lanIPs()` returns all non-internal IPv4 addresses without preferring `en0`/`en1` or filtering virtual macOS interfaces (`awdl*`, `llw*`, `utun*`, `bridge*`, etc.).
  - `exportHtml()` defaults to `'Segoe UI'` and `Consolas`.
  - `electronAPI` in `src/preload/index.ts` and `src/renderer/src/env.d.ts` does not expose `platform` or `isMac`.
- **Renderer (`src/renderer/src/`)**
  - `src/renderer/src/App.tsx`: Global keyboard listener only checks `e.ctrlKey` (not `e.metaKey` on macOS), matches `e.shiftKey && e.key === 'z'` case-sensitively, and lacks an input/Tiptap focus guard on undo/redo.
  - `src/renderer/src/components/TaskBoard/TaskBoard.tsx`: Wheel zoom listener checks `if (!e.ctrlKey) return` (works for macOS trackpad pinch, misses `Cmd + wheel` via `e.metaKey`).
  - `src/renderer/src/components/Notebook/NoteEditor.tsx`: Toolbar tooltips hardcode `Ctrl+Z` / `Ctrl+Y`.
  - `src/renderer/src/components/Settings/Settings.tsx`: Hardcodes Windows wording (`"Launch when Windows starts"`, `"tray"`, `"Windows Firewall"`) and `Ctrl+...` shortcut hints.
  - `src/renderer/src/styles/globals.css`: Missing macOS `hiddenInset` traffic-light top padding in `.sidebar-logo` and `-webkit-app-region: drag` / `no-drag` rules; monospace stacks lack `'SF Mono', Menlo`.
  - `README.md`: Windows-only build, data-path, and shortcut documentation.