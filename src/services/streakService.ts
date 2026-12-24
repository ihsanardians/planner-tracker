import { addDays, getIsoWeekday, getWeekBounds, listDateRange } from '@/lib/date'
import type {
  Activity,
  Plan,
  StreakStatus,
  UserScheduleHistory,
} from '@/types/database'

export const DEFAULT_ACTIVE_WEEKDAYS = [1, 2, 3, 4, 5] // Mon–Fri

export type DayClassification =
  | 'completed' // Active day with qualifying activity
  | 'missed' // Past active day with eligible plan, no qualifying activity
  | 'pending' // Today (active day with eligible plan, no qualifying activity yet)
  | 'rest' // Rest day per schedule
  | 'paused' // No eligible plan covering this day
  | 'future' // Date after today

export interface StreakDayDetail {
  date: string
  classification: DayClassification
  isActiveWeekday: boolean
  hasEligiblePlan: boolean
  qualifyingActivityCount: number
  totalActivityCount: number
}

export interface StreakResult {
  currentStreak: number
  bestStreak: number
  status: StreakStatus
  todayDetail: StreakDayDetail
  weekCalendar: StreakDayDetail[]
  recentDays: StreakDayDetail[]
}

/**
 * Finds the active weekday schedule effective on `dateStr`.
 * Falls back to Mon–Fri if no history entry applies on or before `dateStr`.
 */
export function getActiveWeekdaysForDate(
  dateStr: string,
  scheduleHistory: Pick<UserScheduleHistory, 'active_weekdays' | 'effective_from'>[]
): number[] {
  const sorted = [...scheduleHistory]
    .filter((entry) => entry.effective_from <= dateStr)
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from))

  return sorted.length > 0 ? sorted[0].active_weekdays : DEFAULT_ACTIVE_WEEKDAYS
}

export function isPlanEligibleOnDate(
  plan: Pick<Plan, 'status' | 'start_date' | 'end_date'>,
  dateStr: string
): boolean {
  if (plan.status !== 'active' && plan.status !== 'completed') return false
  return dateStr >= plan.start_date && dateStr <= plan.end_date
}

export function checkActivityEligibility(
  activity: Pick<Activity, 'plan_id' | 'activity_date'>,
  plans: Pick<Plan, 'id' | 'status' | 'start_date' | 'end_date'>[]
): boolean {
  if (!activity.plan_id) return false
  const plan = plans.find((p) => p.id === activity.plan_id)
  if (!plan) return false
  return isPlanEligibleOnDate(plan, activity.activity_date)
}

export interface CalculateStreakInput {
  todayStr: string
  plans: Pick<Plan, 'id' | 'status' | 'start_date' | 'end_date'>[]
  activities: Pick<Activity, 'plan_id' | 'activity_date' | 'counts_for_streak'>[]
  scheduleHistory: Pick<UserScheduleHistory, 'active_weekdays' | 'effective_from'>[]
}

/**
 * Single source of truth for streak calculation (PRD Section 7.4).
 * Pure function — deterministic and fully unit-testable.
 */
export function calculateStreak(input: CalculateStreakInput): StreakResult {
  const { todayStr, plans, activities, scheduleHistory } = input

  const qualifyingByDate = new Map<string, number>()
  const totalByDate = new Map<string, number>()

  for (const act of activities) {
    totalByDate.set(act.activity_date, (totalByDate.get(act.activity_date) ?? 0) + 1)
    // Check both plan eligibility AND date range so backdating works consistently even in pure tests
    const eligible = act.counts_for_streak || checkActivityEligibility(act, plans)
    if (eligible && checkActivityEligibility(act, plans)) {
      qualifyingByDate.set(act.activity_date, (qualifyingByDate.get(act.activity_date) ?? 0) + 1)
    }
  }

  const eligiblePlans = plans.filter((p) => p.status === 'active' || p.status === 'completed')

  const classifyDate = (dateStr: string): StreakDayDetail => {
    const activeWeekdays = getActiveWeekdaysForDate(dateStr, scheduleHistory)
    const isoDay = getIsoWeekday(dateStr)
    const isActiveWeekday = activeWeekdays.includes(isoDay)
    const hasEligiblePlan = eligiblePlans.some((p) => isPlanEligibleOnDate(p, dateStr))
    const qualifyingActivityCount = qualifyingByDate.get(dateStr) ?? 0
    const totalActivityCount = totalByDate.get(dateStr) ?? 0

    let classification: DayClassification
    if (dateStr > todayStr) {
      classification = 'future'
    } else if (!hasEligiblePlan) {
      classification = 'paused'
    } else if (!isActiveWeekday) {
      classification = 'rest'
    } else if (qualifyingActivityCount > 0) {
      classification = 'completed'
    } else if (dateStr === todayStr) {
      classification = 'pending'
    } else {
      classification = 'missed'
    }

    return {
      date: dateStr,
      classification,
      isActiveWeekday,
      hasEligiblePlan,
      qualifyingActivityCount,
      totalActivityCount,
    }
  }

  let currentStreak = 0
  let bestStreak = 0
  let lastMissed = false

  if (eligiblePlans.length > 0) {
    const minStartDate = eligiblePlans
      .map((p) => p.start_date)
      .sort((a, b) => a.localeCompare(b))[0]

    if (minStartDate <= todayStr) {
      const dates = listDateRange(minStartDate, todayStr)
      for (const d of dates) {
        const detail = classifyDate(d)
        if (detail.classification === 'completed') {
          currentStreak += 1
          lastMissed = false
          if (currentStreak > bestStreak) {
            bestStreak = currentStreak
          }
        } else if (detail.classification === 'missed') {
          currentStreak = 0
          lastMissed = true
        }
        // 'rest', 'paused', 'pending' neither increment nor break the streak
      }
    }
  }

  const todayDetail = classifyDate(todayStr)

  let status: StreakStatus
  if (todayDetail.classification === 'completed') {
    status = 'active'
  } else if (todayDetail.classification === 'paused' || todayDetail.classification === 'rest') {
    status = 'paused'
  } else if (lastMissed && currentStreak === 0) {
    status = 'broken'
  } else {
    status = 'pending'
  }

  const { week_start, week_end } = getWeekBounds(todayStr)
  const weekCalendar = listDateRange(week_start, week_end).map(classifyDate)
  const recentDays = listDateRange(addDays(todayStr, -27), todayStr).map(classifyDate)

  return {
    currentStreak,
    bestStreak,
    status,
    todayDetail,
    weekCalendar,
    recentDays,
  }
}
