import { requireSupabase } from '@/lib/supabase'
import type {
  AchievementDefinition,
  Profile,
  ReminderLog,
  UserAchievement,
  UserScheduleHistory,
  UserSettings,
  XpEvent,
} from '@/types/database'
import { FALLBACK_ACHIEVEMENT_DEFINITIONS } from './rewardService'

export async function fetchUserMeta(userId: string): Promise<{
  profile: Profile | null
  settings: UserSettings | null
  scheduleHistory: UserScheduleHistory[]
}> {
  const sb = requireSupabase()
  const [profileRes, settingsRes, historyRes] = await Promise.all([
    sb.from('profiles').select('*').eq('id', userId).maybeSingle(),
    sb.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
    sb
      .from('user_schedule_history')
      .select('*')
      .eq('user_id', userId)
      .order('effective_from', { ascending: false }),
  ])

  if (profileRes.error) throw profileRes.error
  if (settingsRes.error) throw settingsRes.error
  if (historyRes.error) throw historyRes.error

  return {
    profile: (profileRes.data as Profile | null) ?? null,
    settings: (settingsRes.data as UserSettings | null) ?? null,
    scheduleHistory: (historyRes.data ?? []) as UserScheduleHistory[],
  }
}

export async function saveProfileAndSettings(
  userId: string,
  input: {
    display_name: string | null
    timezone: string
    weekly_review_day: number
    reminder_enabled: boolean
    reminder_time: string
    onboarding_completed?: boolean
  }
): Promise<void> {
  const sb = requireSupabase()

  const { error: profErr } = await sb.from('profiles').upsert({
    id: userId,
    display_name: input.display_name?.trim() || null,
  })
  if (profErr) throw profErr

  const settingsPayload: Record<string, unknown> = {
    user_id: userId,
    timezone: input.timezone,
    weekly_review_day: input.weekly_review_day,
    reminder_enabled: input.reminder_enabled,
    reminder_time: input.reminder_time,
  }
  if (input.onboarding_completed !== undefined) {
    settingsPayload.onboarding_completed = input.onboarding_completed
  }

  const { error: setErr } = await sb.from('user_settings').upsert(settingsPayload)
  if (setErr) throw setErr
}

export async function upsertScheduleHistory(
  userId: string,
  activeWeekdays: number[],
  effectiveFrom: string
): Promise<UserScheduleHistory> {
  const sb = requireSupabase()
  const sortedUnique = [...new Set(activeWeekdays)].sort((a, b) => a - b)
  const { data, error } = await sb
    .from('user_schedule_history')
    .upsert(
      {
        user_id: userId,
        active_weekdays: sortedUnique,
        effective_from: effectiveFrom,
      },
      { onConflict: 'user_id,effective_from' }
    )
    .select()
    .single()
  if (error) throw error
  return data as UserScheduleHistory
}

export async function fetchGamificationData(userId: string): Promise<{
  xpEvents: XpEvent[]
  achievementDefs: AchievementDefinition[]
  userAchievements: UserAchievement[]
  reminderLogs: ReminderLog[]
}> {
  const sb = requireSupabase()
  const [xpRes, defsRes, uaRes, remRes] = await Promise.all([
    sb
      .from('xp_events')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(200),
    sb.from('achievement_definitions').select('*').order('sort_order', { ascending: true }),
    sb.from('user_achievements').select('*').eq('user_id', userId),
    sb
      .from('reminder_logs')
      .select('*')
      .eq('user_id', userId)
      .order('reminder_date', { ascending: false })
      .limit(30),
  ])

  if (xpRes.error) throw xpRes.error
  if (uaRes.error) throw uaRes.error
  if (remRes.error) throw remRes.error

  return {
    xpEvents: (xpRes.data ?? []) as XpEvent[],
    achievementDefs:
      !defsRes.error && defsRes.data && defsRes.data.length > 0
        ? (defsRes.data as AchievementDefinition[])
        : FALLBACK_ACHIEVEMENT_DEFINITIONS,
    userAchievements: (uaRes.data ?? []) as UserAchievement[],
    reminderLogs: (remRes.data ?? []) as ReminderLog[],
  }
}

export async function evaluateMyStreakBadges(): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.rpc('evaluate_my_streak_badges')
  if (error) {
    // Non-blocking: UI still displays accurate computed streak even if RPC is unavailable
    console.warn('evaluate_my_streak_badges failed:', error.message)
  }
}
