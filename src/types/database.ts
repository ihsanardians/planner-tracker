export type PlanCategory =
  | 'Career'
  | 'Learning & Skills'
  | 'Financial'
  | 'Health & Fitness'
  | 'Personal Development'
  | 'Other'

export const PLAN_CATEGORIES: PlanCategory[] = [
  'Career',
  'Learning & Skills',
  'Financial',
  'Health & Fitness',
  'Personal Development',
  'Other',
]

export type PlanStatus = 'active' | 'paused' | 'completed' | 'archived'

export type MilestoneProgressMode = 'task' | 'metric' | 'manual' | 'combined'

export type MilestoneStatus =
  | 'upcoming'
  | 'in_progress'
  | 'achieved'
  | 'partially_achieved'
  | 'not_achieved'
  | 'paused'

export type MilestoneItemType = 'task' | 'metric'

export type ReviewType = 'weekly' | 'final'

export type WeeklyReviewStatus = 'on_track' | 'at_risk' | 'behind' | 'paused'

export type FinalReviewOutcome = 'achieved' | 'partially_achieved' | 'not_achieved'

export type ReminderLogStatus = 'sent' | 'failed' | 'skipped'

export type StreakStatus = 'active' | 'pending' | 'paused' | 'broken'

export interface Profile {
  id: string
  display_name: string | null
  created_at: string
  updated_at: string
}

export interface UserSettings {
  user_id: string
  timezone: string
  weekly_review_day: number // ISO 1=Mon ... 7=Sun
  reminder_enabled: boolean
  reminder_time: string // HH:mm or HH:mm:ss
  onboarding_completed: boolean
  created_at: string
  updated_at: string
}

export interface UserScheduleHistory {
  id: string
  user_id: string
  active_weekdays: number[] // ISO 1=Mon ... 7=Sun
  effective_from: string // YYYY-MM-DD
  created_at: string
}

export interface Plan {
  id: string
  user_id: string
  title: string
  description: string | null
  category: PlanCategory
  start_date: string
  duration_months: number
  end_date: string
  status: PlanStatus
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface Milestone {
  id: string
  user_id: string
  plan_id: string
  title: string
  description: string | null
  period_index: number
  start_date: string
  end_date: string
  progress_mode: MilestoneProgressMode
  manual_progress: number | null
  task_weight: number | null
  metric_weight: number | null
  manual_weight: number | null
  status: MilestoneStatus
  final_reviewed_at: string | null
  created_at: string
  updated_at: string
}

export interface MilestoneItem {
  id: string
  user_id: string
  milestone_id: string
  item_type: MilestoneItemType
  title: string
  description: string | null
  target_value: number | null
  current_value: number | null
  unit: string | null
  is_completed: boolean
  completed_at: string | null
  due_date: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

export interface Activity {
  id: string
  user_id: string
  plan_id: string | null
  milestone_id: string | null
  activity_date: string // YYYY-MM-DD
  title: string
  result: string
  duration_minutes: number | null
  note: string | null
  counts_for_streak: boolean
  created_at: string
  updated_at: string
}

export interface Review {
  id: string
  user_id: string
  plan_id: string
  milestone_id: string | null
  review_type: ReviewType
  week_start: string | null
  week_end: string | null
  review_date: string
  status: WeeklyReviewStatus | null
  outcome: FinalReviewOutcome | null
  what_went_well: string | null
  what_went_wrong: string | null
  blockers: string | null
  result_achieved: string | null
  not_achieved: string | null
  lessons_learned: string | null
  next_actions: string | null
  created_at: string
  updated_at: string
}

export interface XpEvent {
  id: string
  user_id: string
  event_key: string
  event_type: string
  source_id: string | null
  activity_date: string | null
  xp_delta: number
  created_at: string
}

export interface AchievementDefinition {
  code: string
  category: 'streak' | 'milestone'
  title_id: string
  description_id: string
  title_en: string
  description_en: string
  threshold: number | null
  sort_order: number
}

export interface UserAchievement {
  id: string
  user_id: string
  achievement_code: string
  unlocked_at: string
}

export interface ReminderLog {
  id: string
  user_id: string
  reminder_date: string
  status: ReminderLogStatus
  sent_at: string | null
  error_message: string | null
  created_at: string
}

export interface PlanWithDetails extends Plan {
  milestones: MilestoneWithItems[]
}

export interface MilestoneWithItems extends Milestone {
  items: MilestoneItem[]
}
