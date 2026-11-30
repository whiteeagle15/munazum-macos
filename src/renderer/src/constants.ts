import type { ColorScheme, AppSettings } from './types'

export const PRIORITY_COLORS: Record<string, string> = {
  low: '#4BAB62',
  medium: '#F5A623',
  high: '#E07B39',
  critical: '#E53E3E'
}

export const PRIORITY_LABELS: Record<string, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical'
}

export const DEFAULT_COLOR_SCHEMES: ColorScheme[] = [
  {
    id: 'forest',
    name: 'Forest',
    background: '#0d0d0d',
    surface: '#1a1a1a',
    surface2: '#242424',
    surface3: '#2e2e2e',
    border: '#333333',
    primary: '#4BAB62',
    primaryDark: '#3d9050',
    primaryLight: '#6ec27f',
    text: '#f0f0f0',
    textSecondary: '#aaaaaa',
    textMuted: '#666666'
  },
  {
    id: 'ocean',
    name: 'Ocean',
    background: '#060d1a',
    surface: '#0d1b2e',
    surface2: '#132438',
    surface3: '#1a2d44',
    border: '#1e3a54',
    primary: '#4A90D9',
    primaryDark: '#3a7bc8',
    primaryLight: '#6aaee8',
    text: '#e8f0fe',
    textSecondary: '#8ba8c8',
    textMuted: '#4a6a8a'
  },
  {
    id: 'amethyst',
    name: 'Amethyst',
    background: '#0d0a14',
    surface: '#1a1525',
    surface2: '#221d30',
    surface3: '#2a253b',
    border: '#332e4a',
    primary: '#9B72CF',
    primaryDark: '#8660be',
    primaryLight: '#b48ee0',
    text: '#f0ecff',
    textSecondary: '#a898cc',
    textMuted: '#665a88'
  },
  {
    id: 'ember',
    name: 'Ember',
    background: '#110a06',
    surface: '#1e1008',
    surface2: '#28160b',
    surface3: '#321c0e',
    border: '#3d2212',
    primary: '#E07B39',
    primaryDark: '#c96a28',
    primaryLight: '#f09050',
    text: '#fff0e8',
    textSecondary: '#cc9970',
    textMuted: '#885540'
  },
  {
    id: 'crimson',
    name: 'Crimson',
    background: '#110808',
    surface: '#1e0d0d',
    surface2: '#281212',
    surface3: '#321818',
    border: '#3d2020',
    primary: '#E53E3E',
    primaryDark: '#cc2828',
    primaryLight: '#f05555',
    text: '#fff0f0',
    textSecondary: '#cc8888',
    textMuted: '#884444'
  },
  {
    id: 'arctic',
    name: 'Arctic',
    background: '#080e14',
    surface: '#0e1824',
    surface2: '#14202e',
    surface3: '#1a2838',
    border: '#1e3044',
    primary: '#00B4D8',
    primaryDark: '#009ab8',
    primaryLight: '#20cce8',
    text: '#e8f8ff',
    textSecondary: '#88bbd0',
    textMuted: '#446688'
  },
  {
    id: 'light',
    name: 'Light',
    background: '#f5f5f5',
    surface: '#ffffff',
    surface2: '#eeeeee',
    surface3: '#e5e5e5',
    border: '#dddddd',
    primary: '#4BAB62',
    primaryDark: '#3d9050',
    primaryLight: '#6ec27f',
    text: '#111111',
    textSecondary: '#555555',
    textMuted: '#999999'
  },
  {
    id: 'sepia',
    name: 'Sepia',
    background: '#f4efe6',
    surface: '#fdf8f0',
    surface2: '#eee8dc',
    surface3: '#e4ddcc',
    border: '#d5cbb8',
    primary: '#8B6914',
    primaryDark: '#7a5c10',
    primaryLight: '#a87e28',
    text: '#2c1e0a',
    textSecondary: '#7a6040',
    textMuted: '#aa9070'
  }
]

export const DEFAULT_SETTINGS: AppSettings = {
  colorSchemeId: 'forest',
  customColorSchemes: [],
  showFutureTasks: false,
  notifications: {
    enabled: true,
    defaultReminderMinutesBefore: 60
  },
  startOfWeek: 1,
  boardZoom: 1,
  minimizeToTray: true,
  mobileEnabled: true
}
