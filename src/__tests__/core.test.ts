import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonthsClamped,
  calculatePlanEndDate,
  generateMonthlyPeriods,
  getIsoWeekday,
  getWeekBounds,
} from '@/lib/date'
import { calculateMilestoneProgress, calculatePlanProgress, isMilestoneOverdue } from '@/services/progressService'
import { calculateLevelFromXp, sumXpEvents } from '@/services/rewardService'
import { calculateStreak } from '@/services/streakService'
import type { MilestoneWithItems } from '@/types/database'

describe('date arithmetic', () => {
  it('clamps end-of-month anniversaries correctly (Jan 31 -> Feb 28)', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29')
  })

  it('generates N monthly periods matching duration_months', () => {
    const periods = generateMonthlyPeriods('2026-01-31', 3)
    expect(periods).toHaveLength(3)
    expect(periods[0]).toEqual({ period_index: 1, start_date: '2026-01-31', end_date: '2026-02-27' })
    expect(periods[1]).toEqual({ period_index: 2, start_date: '2026-02-28', end_date: '2026-03-30' })
    expect(periods[2]).toEqual({ period_index: 3, start_date: '2026-03-31', end_date: '2026-04-29' })
    expect(calculatePlanEndDate('2026-01-31', 3)).toBe('2026-04-29')
  })

  it('computes ISO weekday and Mon-Sun week bounds', () => {
    expect(getIsoWeekday('2026-12-21')).toBe(1) // Monday
    expect(getIsoWeekday('2026-12-24')).toBe(4) // Thursday
    expect(getIsoWeekday('2026-12-27')).toBe(7) // Sunday
    expect(getWeekBounds('2026-12-24')).toEqual({
      week_start: '2026-12-21',
      week_end: '2026-12-27',
    })
    expect(addDays('2026-12-24', 1)).toBe('2026-12-25')
  })
})

describe('progress calculations', () => {
  it('calculates task mode progress and returns null when empty', () => {
    const empty = calculateMilestoneProgress(
      { progress_mode: 'task', manual_progress: null, task_weight: null, metric_weight: null, manual_weight: null },
      []
    )
    expect(empty.progress).toBeNull()

    const partial = calculateMilestoneProgress(
      { progress_mode: 'task', manual_progress: null, task_weight: null, metric_weight: null, manual_weight: null },
      [
        { item_type: 'task', is_completed: true, target_value: null, current_value: null },
        { item_type: 'task', is_completed: false, target_value: null, current_value: null },
        { item_type: 'task', is_completed: true, target_value: null, current_value: null },
        { item_type: 'task', is_completed: false, target_value: null, current_value: null },
      ]
    )
    expect(partial.progress).toBe(50)
  })

  it('clamps metric progress between 0 and 100 and averages metrics', () => {
    const res = calculateMilestoneProgress(
      { progress_mode: 'metric', manual_progress: null, task_weight: null, metric_weight: null, manual_weight: null },
      [
        { item_type: 'metric', is_completed: false, target_value: 10, current_value: 15 }, // clamped 100
        { item_type: 'metric', is_completed: false, target_value: 20, current_value: 10 }, // 50
      ]
    )
    expect(res.progress).toBe(75)
  })

  it('calculates combined weighted progress accurately', () => {
    const res = calculateMilestoneProgress(
      { progress_mode: 'combined', manual_progress: 40, task_weight: 50, metric_weight: 30, manual_weight: 20 },
      [
        { item_type: 'task', is_completed: true, target_value: null, current_value: null }, // 100% * 0.5 = 50
        { item_type: 'metric', is_completed: false, target_value: 100, current_value: 50 }, // 50% * 0.3 = 15
      ]
    )
    // 50 + 15 + (40 * 0.2 = 8) = 73
    expect(res.progress).toBe(73)
  })

  it('calculates plan progress excluding paused milestones and counting upcoming as 0', () => {
    const base: Omit<MilestoneWithItems, 'id' | 'status' | 'progress_mode' | 'manual_progress'> = {
      user_id: 'u1',
      plan_id: 'p1',
      title: 'M',
      description: null,
      period_index: 1,
      start_date: '2026-12-01',
      end_date: '2026-12-31',
      task_weight: null,
      metric_weight: null,
      manual_weight: null,
      final_reviewed_at: null,
      created_at: '',
      updated_at: '',
      items: [],
    }
    const summary = calculatePlanProgress([
      { ...base, id: 'm1', status: 'in_progress', progress_mode: 'manual', manual_progress: 80 },
      { ...base, id: 'm2', status: 'upcoming', progress_mode: 'manual', manual_progress: null }, // counts as 0
      { ...base, id: 'm3', status: 'paused', progress_mode: 'manual', manual_progress: 100 }, // excluded
    ])
    expect(summary.countedMilestones).toBe(2)
    expect(summary.progress).toBe(40)
    expect(summary.isAllMilestonesCompleted).toBe(false)
  })

  it('derives overdue flag without mutating milestone status', () => {
    expect(isMilestoneOverdue({ end_date: '2026-12-20', status: 'in_progress' }, '2026-12-24')).toBe(true)
    expect(isMilestoneOverdue({ end_date: '2026-12-20', status: 'achieved' }, '2026-12-24')).toBe(false)
    expect(isMilestoneOverdue({ end_date: '2026-12-20', status: 'paused' }, '2026-12-24')).toBe(false)
  })
})

describe('streak calculation engine', () => {
  const activePlan = {
    id: 'p1',
    status: 'active' as const,
    start_date: '2026-12-14', // Monday
    end_date: '2027-01-31',
  }

  it('pauses streak when there are no eligible plans', () => {
    const res = calculateStreak({
      todayStr: '2026-12-24',
      plans: [],
      activities: [],
      scheduleHistory: [],
    })
    expect(res.status).toBe('paused')
    expect(res.currentStreak).toBe(0)
  })

  it('ignores rest days (Sat/Sun), counts multiple activities on one day once, and marks today pending', () => {
    const res = calculateStreak({
      todayStr: '2026-12-24', // Thursday
      plans: [activePlan],
      activities: [
        // Week 1 Mon-Fri (Dec 14-18) all completed (missed none)
        { plan_id: 'p1', activity_date: '2026-12-14', counts_for_streak: true },
        { plan_id: 'p1', activity_date: '2026-12-15', counts_for_streak: true },
        { plan_id: 'p1', activity_date: '2026-12-16', counts_for_streak: true },
        { plan_id: 'p1', activity_date: '2026-12-17', counts_for_streak: true },
        { plan_id: 'p1', activity_date: '2026-12-18', counts_for_streak: true },
        { plan_id: 'p1', activity_date: '2026-12-18', counts_for_streak: true }, // duplicate same day
        // Sat/Sun Dec 19-20 are rest days!
        // Week 2 Mon-Wed (Dec 21-23) completed
        { plan_id: 'p1', activity_date: '2026-12-21', counts_for_streak: true },
        { plan_id: 'p1', activity_date: '2026-12-22', counts_for_streak: true },
        { plan_id: 'p1', activity_date: '2026-12-23', counts_for_streak: true },
        // General activity on Dec 24 without plan does NOT fulfill streak
        { plan_id: null, activity_date: '2026-12-24', counts_for_streak: false },
      ],
      scheduleHistory: [{ active_weekdays: [1, 2, 3, 4, 5], effective_from: '2026-12-01' }],
    })

    expect(res.currentStreak).toBe(8) // 5 + 3 active days
    expect(res.bestStreak).toBe(8)
    expect(res.status).toBe('pending') // Thursday not finished yet!
    expect(res.todayDetail.classification).toBe('pending')
  })

  it('breaks streak when a past active day is missed', () => {
    const res = calculateStreak({
      todayStr: '2026-12-24',
      plans: [activePlan],
      activities: [
        { plan_id: 'p1', activity_date: '2026-12-14', counts_for_streak: true },
        { plan_id: 'p1', activity_date: '2026-12-15', counts_for_streak: true },
        // Missed Dec 16-23
      ],
      scheduleHistory: [{ active_weekdays: [1, 2, 3, 4, 5], effective_from: '2026-12-01' }],
    })

    expect(res.currentStreak).toBe(0)
    expect(res.bestStreak).toBe(2)
    expect(res.status).toBe('broken')
  })

  it('respects schedule history changes without retroactively altering past dates', () => {
    const res = calculateStreak({
      todayStr: '2026-12-24', // Thu
      plans: [{ id: 'p1', status: 'active', start_date: '2026-12-18', end_date: '2027-01-31' }],
      activities: [
        { plan_id: 'p1', activity_date: '2026-12-18', counts_for_streak: true }, // Fri
        // Sat Dec 19 & Sun Dec 20 were rest days under old schedule
        { plan_id: 'p1', activity_date: '2026-12-21', counts_for_streak: true }, // Mon
        { plan_id: 'p1', activity_date: '2026-12-22', counts_for_streak: true }, // Tue
        { plan_id: 'p1', activity_date: '2026-12-23', counts_for_streak: true }, // Wed
        { plan_id: 'p1', activity_date: '2026-12-24', counts_for_streak: true }, // Thu
      ],
      scheduleHistory: [
        { active_weekdays: [1, 2, 3, 4, 5], effective_from: '2026-12-01' },
        { active_weekdays: [1, 2, 3, 4, 5, 6, 7], effective_from: '2026-12-25' }, // takes effect tomorrow
      ],
    })
    expect(res.currentStreak).toBe(5)
    expect(res.status).toBe('active')
  })
})

describe('reward & level calculations', () => {
  it('computes level from total XP using 100 XP per level', () => {
    expect(calculateLevelFromXp(0)).toMatchObject({ level: 1, xpIntoLevel: 0, xpRemaining: 100 })
    expect(calculateLevelFromXp(99)).toMatchObject({ level: 1, xpIntoLevel: 99, xpRemaining: 1 })
    expect(calculateLevelFromXp(100)).toMatchObject({ level: 2, xpIntoLevel: 0, xpRemaining: 100 })
    expect(calculateLevelFromXp(245)).toMatchObject({ level: 3, xpIntoLevel: 45, progressPercent: 45 })
    expect(sumXpEvents([{ xp_delta: 10 }, { xp_delta: 50 }, { xp_delta: 5 }])).toBe(65)
  })
})
