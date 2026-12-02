import { contextBridge, ipcRenderer } from 'electron'

export type AppData = {
  tasks: unknown[]
  groups: unknown[]
  settings: unknown
}

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  isMac: process.platform === 'darwin',
  loadData: (): Promise<AppData | null> => ipcRenderer.invoke('store:load'),
  saveData: (data: AppData): Promise<void> => ipcRenderer.invoke('store:save', data),
  scheduleNotification: (params: {
    taskId: string
    title: string
    body: string
    time: string
  }): Promise<void> => ipcRenderer.invoke('notifications:schedule', params),
  cancelNotification: (taskId: string): Promise<void> =>
    ipcRenderer.invoke('notifications:cancel', taskId),
  listBackups: (): Promise<{ name: string; mtime: number; size: number }[]> =>
    ipcRenderer.invoke('backups:list'),
  backupNow: (): Promise<string | null> => ipcRenderer.invoke('backups:now'),
  restoreBackup: (name: string): Promise<boolean> => ipcRenderer.invoke('backups:restore', name),
  getStartup: (): Promise<boolean> => ipcRenderer.invoke('app:getStartup'),
  setStartup: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('app:setStartup', enabled),
  exportSection: (params: { format: 'pdf' | 'doc'; title: string; html: string; font: string }): Promise<string | null> =>
    ipcRenderer.invoke('export:section', params),
  onReminder: (cb: (data: { taskId: string; taskTitle: string }) => void): void => {
    ipcRenderer.on('reminder:fired', (_e, data) => cb(data))
  },
  onReminderSnoozed: (cb: (data: { taskId: string; time: string }) => void): (() => void) => {
    const handler = (_e: unknown, data: { taskId: string; time: string }): void => cb(data)
    ipcRenderer.on('reminder:snoozed', handler)
    return () => ipcRenderer.removeListener('reminder:snoozed', handler)
  },
  onOpenSettings: (cb: () => void): (() => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('app:openSettings', handler)
    return () => ipcRenderer.removeListener('app:openSettings', handler)
  },
  mobileGetInfo: (): Promise<{ running: boolean; port: number; key: string; ips: string[]; urls: string[] }> =>
    ipcRenderer.invoke('mobile:getInfo'),
  mobileSetEnabled: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('mobile:setEnabled', enabled),
  onMobileRequest: (cb: (nonce: string, kind: 'state' | 'op', payload: unknown) => void): void => {
    ipcRenderer.on('mobile:request', (_e, nonce, kind, payload) => cb(nonce, kind, payload))
  },
  mobileReply: (nonce: string, data: unknown): void => {
    ipcRenderer.send('mobile:reply', nonce, data)
  }
})
