import type { Milestone, MilestoneItem, MilestoneWithItems } from '@/types/database'

export interface MilestoneProgressBreakdown {
  progress: number | null // null means "Not set"
  isSet: boolean
  taskProgress: number | null
  taskCompleted: number
  taskTotal: number
  metricProgress: number | null
  metricCount: number
  manualProgress: number | null
  mode: Milestone['progress_mode']
  weights: {
    task: number
    metric: number
    manual: number
  }
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100))
}

export function calculateMetricItemPercent(item: Pick<MilestoneItem, 'current_value' | 'target_value'>): number | null {
  const target = item.target_value
  if (target === null || target === undefined || target <= 0) return null
  const current = item.current_value ?? 0
  return clampPercent((current / target) * 100)
}

export function calculateMilestoneProgress(
  milestone: Pick<
    Milestone,
    'progress_mode' | 'manual_progress' | 'task_weight' | 'metric_weight' | 'manual_weight'
  >,
  items: Pick<MilestoneItem, 'item_type' | 'is_completed' | 'target_value' | 'current_value'>[]
): MilestoneProgressBreakdown {
  const tasks = items.filter((i) => i.item_type === 'task')
  const metrics = items.filter((i) => i.item_type === 'metric' && i.target_value !== null && i.target_value > 0)

  const taskCompleted = tasks.filter((t) => t.is_completed).length
  const taskTotal = tasks.length
  const taskProgress = taskTotal > 0 ? clampPercent((taskCompleted / taskTotal) * 100) : null

  const metricPercents = metrics
    .map((m) => calculateMetricItemPercent(m))
    .filter((v): v is number => v !== null)
  const metricProgress =
    metricPercents.length > 0
      ? clampPercent(metricPercents.reduce((sum, p) => sum + p, 0) / metricPercents.length)
      : null

  const manualProgress =
    milestone.manual_progress !== null && milestone.manual_progress !== undefined
      ? clampPercent(Number(milestone.manual_progress))
      : null

  const weights = {
    task: Number(milestone.task_weight ?? 0),
    metric: Number(milestone.metric_weight ?? 0),
    manual: Number(milestone.manual_weight ?? 0),
  }

  let progress: number | null = null

  switch (milestone.progress_mode) {
    case 'task':
      progress = taskProgress
      break
    case 'metric':
      progress = metricProgress
      break
    case 'manual':
      progress = manualProgress
      break
    case 'combined': {
      let weightedSum = 0
      let totalWeightUsed = 0

      if (weights.task > 0) {
        weightedSum += (taskProgress ?? 0) * weights.task
        totalWeightUsed += weights.task
      }
      if (weights.metric > 0) {
        weightedSum += (metricProgress ?? 0) * weights.metric
        totalWeightUsed += weights.metric
      }
      if (weights.manual > 0) {
        weightedSum += (manualProgress ?? 0) * weights.manual
        totalWeightUsed += weights.manual
      }

      if (totalWeightUsed > 0) {
        progress = clampPercent(weightedSum / totalWeightUsed)
      } else {
        progress = null
      }
      break
    }
  }

  return {
    progress,
    isSet: progress !== null,
    taskProgress,
    taskCompleted,
    taskTotal,
    metricProgress,
    metricCount: metrics.length,
    manualProgress,
    mode: milestone.progress_mode,
    weights,
  }
}

export interface PlanProgressSummary {
  progress: number | null // null means "Not set" (no counted milestones)
  countedMilestones: number
  totalMilestones: number
  achievedMilestones: number
  pausedMilestones: number
  isAllMilestonesCompleted: boolean
}

/**
 * Plan progress = simple arithmetic mean of non-paused milestones.
 * Upcoming milestones count as 0% so the number reflects the entire plan honestly.
 */
export function calculatePlanProgress(milestones: MilestoneWithItems[]): PlanProgressSummary {
  const totalMilestones = milestones.length
  const pausedMilestones = milestones.filter((m) => m.status === 'paused').length
  const eligible = milestones.filter((m) => m.status !== 'paused')
  const achievedMilestones = eligible.filter((m) => m.status === 'achieved').length

  if (eligible.length === 0) {
    return {
      progress: null,
      countedMilestones: 0,
      totalMilestones,
      achievedMilestones: 0,
      pausedMilestones,
      isAllMilestonesCompleted: false,
    }
  }

  const total = eligible.reduce((sum, m) => {
    const breakdown = calculateMilestoneProgress(m, m.items)
    return sum + (breakdown.progress ?? 0)
  }, 0)

  const progress = clampPercent(total / eligible.length)
  const isAllMilestonesCompleted =
    eligible.length > 0 && eligible.every((m) => m.status === 'achieved')

  return {
    progress,
    countedMilestones: eligible.length,
    totalMilestones,
    achievedMilestones,
    pausedMilestones,
    isAllMilestonesCompleted,
  }
}

/**
 * Derives overdue flag for a milestone (never mutates status to not_achieved automatically).
 */
export function isMilestoneOverdue(
  milestone: Pick<Milestone, 'end_date' | 'status'>,
  todayStr: string
): boolean {
  const isFinal =
    milestone.status === 'achieved' ||
    milestone.status === 'partially_achieved' ||
    milestone.status === 'not_achieved' ||
    milestone.status === 'paused'
  return !isFinal && milestone.end_date < todayStr
}

export function isPlanOverdue(
  plan: { end_date: string; status: string },
  todayStr: string
): boolean {
  return plan.status === 'active' && plan.end_date < todayStr
}
