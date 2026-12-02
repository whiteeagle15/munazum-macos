<p align="center">
  <img src="resources/icon.png" width="96" alt="Munazum icon" />
</p>

<h1 align="center">Munazum</h1>
<p align="center"><em>Organize everything.</em></p>

<p align="center">
  A desktop task manager for Windows and macOS with a freeform task board, a calendar, a notebook, and a phone companion that syncs over your Wi-Fi.
</p>

---

## Features

### Task board
- **Freeform canvas.** Click anywhere to create a group. Drag groups by their header and resize them from any edge. Groups never overlap: they snap beside each other.
- **Drag tasks** between groups or reorder them within a group.
- **Group right-click menu.** Rename, pick a color, duplicate, collapse, or delete.
- **Sticky notes.** Pin notes to the board, drag, resize and recolor them. Deleting one crumples it into a paper ball.
- **Zoom** with Ctrl + mouse wheel (`Cmd` + scroll or trackpad pinch on macOS) or the on-screen control.
- **Overdue glow.** Overdue tasks get a soft red outline.
- **Paper-crumple animation** when a whole group is done.

### Tasks
- **Natural-language quick add.** Type `Submit report fri 3pm !high every week` and it fills in the date, time, priority and repeat.
- Due dates with optional **times**, plus **repeating tasks** (daily, weekly, monthly or yearly).
- **Checklists.** Finished steps fold away.
- Priorities, custom colors, notes, **reminders** (native desktop notifications, with snooze), and **future tasks** that stay hidden until their start date.
- **Focus timer.** Start a 25-minute session on any task; the time you spend is logged.

### Calendar
- Month, week and day views. Timed tasks sit at their hour.
- Drag a task to another day or time to reschedule it.
- Click a day or time slot to add a task there. Use the arrow keys to move between periods.

### Notebook
- OneNote-style notebooks and sections with a rich-text editor: headings, lists, checklists, tables, code blocks, colors and highlights.
- **Paste or drag images** straight into a note.
- Export a notebook to PDF or Word.

### Everything else
- **Weekly review.** A summary of what you finished, what slipped and what's coming up. It opens on its own every Sunday.
- **Undo toasts** after deletes, plus full Ctrl+Z / Ctrl+Y undo and redo.
- **Quick search** (Ctrl+K) across tasks and notes.
- 8 built-in color themes and a custom theme builder.
- Automatic rotating backups, minimize to tray, and launch at startup.

### Mobile companion
The desktop app runs a small server on your local network. Scan the QR code in **Settings → Mobile app** to open Munazum on your phone. The phone version works offline and syncs tasks and notes back when it reconnects. Nothing leaves your network.

Scaffolding for an iOS App Store build (Capacitor) is in [`mobile-app/`](mobile-app/README-APPSTORE.md).

---

## Keyboard shortcuts

On macOS, use `Cmd` (`⌘`) instead of `Ctrl` (including `Cmd+Shift+Z` for redo and trackpad pinch / `Cmd` + scroll to zoom the board).

| Shortcut | Action |
| --- | --- |
| `Ctrl+N` | New task |
| `Ctrl+K` | Quick search |
| `Ctrl+1` – `Ctrl+4` | Board · Calendar · Notebook · Settings |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+S` | Save the current note |
| `Ctrl` + mouse wheel | Zoom the board |
| `←` / `→` | Previous / next period on the calendar |

### Quick-add syntax

| Type | Meaning |
| --- | --- |
| `today`, `tomorrow`, `fri`, `next monday`, `dec 12`, `12/5`, `in 2 weeks` | Due date |
| `3pm`, `9:30am`, `at 15:00`, `noon`, `tonight` | Due time |
| `!low` `!med` `!high` `!critical` (or `!1`–`!4`) | Priority |
| `daily`, `weekly`, `every month`, `yearly` | Repeat |

---

## Getting started

Requires [Node.js](https://nodejs.org/) 18 or newer.

```bash
git clone https://github.com/whiteeagle15/munazum.git
cd munazum
npm install
npm run dev        # run in development with hot reload
```

To build installers:

```bash
npm run dist:mac   # writes macOS .dmg / .zip in dist/ (arm64 + x64)
npm run dist:win   # writes Windows installer in dist/
```

For an unsigned local macOS build:

```bash
CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:mac
```

Your data is stored locally in:
- **Windows:** `%APPDATA%\munazum\config.json`, with backups in `%APPDATA%\munazum\backups`
- **macOS:** `~/Library/Application Support/munazum/config.json`, with backups in `~/Library/Application Support/munazum/backups`

---

## Built with

[Electron](https://www.electronjs.org/) · [React](https://react.dev/) · TypeScript · [Zustand](https://github.com/pmndrs/zustand) · [Framer Motion](https://www.framer.com/motion/) · [react-big-calendar](https://github.com/jquense/react-big-calendar) · [Tiptap](https://tiptap.dev/) · [electron-vite](https://electron-vite.org/)
