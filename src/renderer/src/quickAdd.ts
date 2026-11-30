import type { Priority, RecurrenceFreq } from './types'
import { localDateStr } from './dates'

// Natural-language quick add: "Submit Atlas fri 3pm !high every week"
// â†’ { title: 'Submit Atlas', date: '2026-12-04', time: '15:00', priority: 'high', recurrence: 'weekly' }

export interface Parsed {
  title: string
  date: string | null        // YYYY-MM-DD
  time: string | null        // HH:mm
  priority: Priority | null
  recurrence: RecurrenceFreq | null
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const DAY_ABBR: Record<string, number> = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }

function nextWeekday(target: number, forceNext: boolean): Date {
  const now = new Date()
  let diff = (target - now.getDay() + 7) % 7
  if (diff === 0 || forceNext) diff = diff === 0 ? 7 : diff + (forceNext ? 7 : 0)
  return addDays(now, diff)
}

export function parseQuickAdd(input: string): Parsed {
  let s = ` ${input} `
  let date: Date | null = null
  let time: string | null = null
  let priority: Priority | null = null
  let recurrence: RecurrenceFreq | null = null

  const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = s.match(re)
    if (m && fn(m) !== false) s = s.replace(m[0], ' ')
  }

  // Priority: !low !med !medium !high !critical !urgent !1..!4
  take(/\s!(low|med|medium|high|critical|urgent|[1-4])(?=\s)/i, m => {
    const v = m[1].toLowerCase()
    priority = ({ low: 'low', med: 'medium', medium: 'medium', high: 'high', critical: 'critical', urgent: 'critical', '1': 'critical', '2': 'high', '3': 'medium', '4': 'low' } as Record<string, Priority>)[v]
  })

  // Recurrence: every day/week/month/year, daily/weekly/monthly/yearly
  take(/\s(every\s+(day|week|month|year)|daily|weekly|monthly|yearly|annually)(?=\s)/i, m => {
    const v = m[1].toLowerCase()
    recurrence = v.includes('day') || v === 'daily' ? 'daily' : v.includes('week') ? 'weekly' : v.includes('month') ? 'monthly' : 'yearly'
  })

  // Time: 3pm, 3:30pm, 3 pm, at 15:00, noon
  take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s)/i, m => {
    let h = Number(m[1]); const min = Number(m[2] || 0)
    if (h < 1 || h > 12 || min > 59) return false
    if (m[3].toLowerCase() === 'pm' && h !== 12) h += 12
    if (m[3].toLowerCase() === 'am' && h === 12) h = 0
    time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    return true
  })
  if (!time) take(/\sat\s+(\d{1,2}):(\d{2})(?=\s)/i, m => {
    const h = Number(m[1]), min = Number(m[2])
    if (h > 23 || min > 59) return false
    time = `${String(h).padStart(2, '0')}:${m[2]}`
    return true
  })
  if (!time) take(/\s(?:at\s+)?noon(?=\s)/i, () => { time = '12:00' })

  // Dates
  take(/\s(today|tonight)(?=\s)/i, m => { date = new Date(); if (m[1].toLowerCase() === 'tonight' && !time) time = '20:00' })
  if (!date) take(/\s(tomorrow|tmrw|tmr)(?=\s)/i, () => { date = addDays(new Date(), 1) })
  if (!date) take(/\snext\s+week(?=\s)/i, () => { date = nextWeekday(1, false) })
  if (!date) take(/\sin\s+(\d{1,3})\s+(day|days|week|weeks)(?=\s)/i, m => {
    const n = Number(m[1]); date = addDays(new Date(), m[2].toLowerCase().startsWith('week') ? n * 7 : n)
  })
  if (!date) take(/\s(?:on\s+)?(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thur?s?|fri|sat)(?=\s)/i, m => {
    const w = m[2].toLowerCase()
    const idx = DAYS.indexOf(w) >= 0 ? DAYS.indexOf(w) : DAY_ABBR[w]
    if (idx === undefined) return false
    date = nextWeekday(idx, false) // "next fri" = the upcoming Friday, like most task apps
    return true
  })
  if (!date) take(/\s(?:on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?=\s)/i, m => {
    const mi = MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)); const day = Number(m[2])
    if (day < 1 || day > 31) return false
    const now = new Date(); let d = new Date(now.getFullYear(), mi, day)
    if (localDateStr(d.toISOString()) < localDateStr(now.toISOString())) d = new Date(now.getFullYear() + 1, mi, day)
    date = d
    return true
  })
  if (!date) take(/\s(?:on\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, m => {
    const mo = Number(m[1]) - 1, day = Number(m[2])
    if (mo < 0 || mo > 11 || day < 1 || day > 31) return false
    const now = new Date()
    let yr = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : now.getFullYear()
    let d = new Date(yr, mo, day)
    if (!m[3] && localDateStr(d.toISOString()) < localDateStr(now.toISOString())) d = new Date(++yr, mo, day)
    date = d
    return true
  })

  // A time with no date means today (or tomorrow if that time already passed)
  if (time && !date) {
    const [h, mi] = (time as string).split(':').map(Number)
    const t = new Date(); t.setHours(h, mi, 0, 0)
    date = t.getTime() < Date.now() ? addDays(new Date(), 1) : new Date()
  }
  // A repeat with no date starts today
  if (recurrence && !date) date = new Date()

  const d = date as Date | null
  return {
    title: s.replace(/\s+/g, ' ').trim(),
    date: d ? localDateStr(d.toISOString()) : null,
    time,
    priority,
    recurrence
  }
}

export function hasTokens(p: Parsed): boolean {
  return !!(p.date || p.time || p.priority || p.recurrence)
}
