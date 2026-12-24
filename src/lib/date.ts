/**
 * Timezone-safe date-only (YYYY-MM-DD) utilities for Planner Tracker.
 * All calendar dates are stored and manipulated as YYYY-MM-DD strings
 * so timezone offsets never shift a date backward or forward unexpectedly.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const match = DATE_RE.exec(dateStr)
  if (!match) {
    throw new Error(`Format tanggal tidak valid: "${dateStr}". Gunakan YYYY-MM-DD.`)
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  }
}

export function formatDateParts(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0')
  const m = String(month).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isValidDateStr(dateStr: string): boolean {
  if (!DATE_RE.test(dateStr)) return false
  const { year, month, day } = parseDateParts(dateStr)
  if (month < 1 || month > 12) return false
  const maxDay = daysInMonth(year, month)
  return day >= 1 && day <= maxDay
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/**
 * Returns today's YYYY-MM-DD string in the user's configured IANA timezone.
 */
export function getTodayInTimezone(timezone: string = 'Asia/Jakarta', now: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    const parts = formatter.formatToParts(now)
    const year = parts.find((p) => p.type === 'year')?.value
    const month = parts.find((p) => p.type === 'month')?.value
    const day = parts.find((p) => p.type === 'day')?.value
    if (year && month && day) {
      return `${year}-${month}-${day}`
    }
  } catch {
    // Fallback to Asia/Jakarta if timezone string is invalid
    if (timezone !== 'Asia/Jakarta') {
      return getTodayInTimezone('Asia/Jakarta', now)
    }
  }
  return formatDateParts(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/**
 * Adds (or subtracts) calendar days to a YYYY-MM-DD string.
 */
export function addDays(dateStr: string, days: number): string {
  const { year, month, day } = parseDateParts(dateStr)
  const dt = new Date(Date.UTC(year, month - 1, day + days))
  return formatDateParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

/**
 * Adds N months to a YYYY-MM-DD date, clamping to the last day of the target month
 * (e.g., 2026-01-31 + 1 month -> 2026-02-28).
 */
export function addMonthsClamped(dateStr: string, months: number): string {
  const { year, month, day } = parseDateParts(dateStr)
  const totalMonths = year * 12 + (month - 1) + months
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = (totalMonths % 12) + 1
  const maxDay = daysInMonth(targetYear, targetMonth)
  return formatDateParts(targetYear, targetMonth, Math.min(day, maxDay))
}

/**
 * Computes plan end_date = start_date + durationMonths - 1 day.
 */
export function calculatePlanEndDate(startDate: string, durationMonths: number): string {
  return addDays(addMonthsClamped(startDate, durationMonths), -1)
}

export interface MilestonePeriod {
  period_index: number
  start_date: string
  end_date: string
}

/**
 * Generates N monthly milestone periods anchored to plan start_date anniversary.
 * Period 1 starts at startDate. Period k starts at addMonthsClamped(startDate, k-1).
 * Each period ends one day before the next period starts.
 */
export function generateMonthlyPeriods(startDate: string, durationMonths: number): MilestonePeriod[] {
  const periods: MilestonePeriod[] = []
  for (let i = 0; i < durationMonths; i++) {
    const start = addMonthsClamped(startDate, i)
    const nextStart = addMonthsClamped(startDate, i + 1)
    const end = addDays(nextStart, -1)
    periods.push({
      period_index: i + 1,
      start_date: start,
      end_date: end,
    })
  }
  return periods
}

/**
 * ISO weekday: 1 = Monday ... 7 = Sunday
 */
export function getIsoWeekday(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr)
  const dt = new Date(Date.UTC(year, month - 1, day))
  const jsDay = dt.getUTCDay() // 0 = Sun, 1 = Mon ... 6 = Sat
  return jsDay === 0 ? 7 : jsDay
}

/**
 * Returns Monday-Sunday week boundaries containing dateStr.
 */
export function getWeekBounds(dateStr: string): { week_start: string; week_end: string } {
  const isoDay = getIsoWeekday(dateStr)
  const week_start = addDays(dateStr, -(isoDay - 1))
  const week_end = addDays(week_start, 6)
  return { week_start, week_end }
}

/**
 * Lists all YYYY-MM-DD dates inclusively from startDate to endDate.
 */
export function listDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = []
  if (startDate > endDate) return dates
  let current = startDate
  let guard = 0
  while (current <= endDate && guard < 3660) {
    dates.push(current)
    current = addDays(current, 1)
    guard++
  }
  return dates
}

/**
 * Returns human-readable Indonesian date string (e.g., "Kamis, 24 Desember 2026").
 */
export function formatDisplayDate(
  dateStr: string,
  options: { weekday?: boolean; shortMonth?: boolean } = {}
): string {
  if (!isValidDateStr(dateStr)) return dateStr
  const { year, month, day } = parseDateParts(dateStr)
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    weekday: options.weekday ? 'long' : undefined,
    day: 'numeric',
    month: options.shortMonth ? 'short' : 'long',
    year: 'numeric',
  }).format(dt)
}

export function formatShortDayLabel(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr)
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(dt)
}

export function formatDayNumber(dateStr: string): string {
  return String(parseDateParts(dateStr).day)
}

export function getGreetingInTimezone(timezone: string = 'Asia/Jakarta', now: Date = new Date()): string {
  let hour = now.getHours()
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      hour12: false,
    }).formatToParts(now)
    const hourStr = parts.find((p) => p.type === 'hour')?.value
    if (hourStr) hour = Number(hourStr)
  } catch {
    // keep local hour fallback
  }

  if (hour < 11) return 'Selamat pagi'
  if (hour < 15) return 'Selamat siang'
  if (hour < 18) return 'Selamat sore'
  return 'Selamat malam'
}

export function compareDateDesc(a: string, b: string): number {
  return b.localeCompare(a)
}
