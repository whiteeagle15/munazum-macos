/// <reference types="vite/client" />

import type { AppData } from './types'

declare global {
  interface Window {
    electronAPI: {
      platform: NodeJS.Platform
      isMac: boolean
      loadData: () => Promise<AppData | null>
      saveData: (data: AppData) => Promise<void>
      scheduleNotification: (params: { taskId: string; title: string; body: string; time: string }) => Promise<void>
      cancelNotification: (taskId: string) => Promise<void>
      listBackups: () => Promise<{ name: string; mtime: number; size: number }[]>
      backupNow: () => Promise<string | null>
      restoreBackup: (name: string) => Promise<boolean>
      getStartup: () => Promise<boolean>
      setStartup: (enabled: boolean) => Promise<boolean>
      exportSection: (params: { format: 'pdf' | 'doc'; title: string; html: string; font: string }) => Promise<string | null>
      onReminder: (cb: (data: { taskId: string; taskTitle: string }) => void) => void
      onReminderSnoozed: (cb: (data: { taskId: string; time: string }) => void) => () => void
      onOpenSettings: (cb: () => void) => () => void
      mobileGetInfo: () => Promise<{ running: boolean; port: number; key: string; ips: string[]; urls: string[] }>
      mobileSetEnabled: (enabled: boolean) => Promise<boolean>
      onMobileRequest: (cb: (nonce: string, kind: 'state' | 'op', payload: unknown) => void) => void
      mobileReply: (nonce: string, data: unknown) => void
    }
  }
}
