import { requireSupabase } from '@/lib/supabase'
import type { Activity } from '@/types/database'

export interface CreateActivityInput {
  plan_id: string | null
  milestone_id: string | null
  activity_date: string
  title: string
  result: string
  duration_minutes?: number | null
  note?: string | null
}

export async function fetchActivities(userId: string, limit = 500): Promise<Activity[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('activities')
    .select('*')
    .eq('user_id', userId)
    .order('activity_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as Activity[]
}

export async function createActivity(userId: string, input: CreateActivityInput): Promise<Activity> {
  const sb = requireSupabase()
  // counts_for_streak is intentionally NOT sent from client; computed server-side by DB trigger.
  const { data, error } = await sb
    .from('activities')
    .insert({
      user_id: userId,
      plan_id: input.plan_id || null,
      milestone_id: input.plan_id ? (input.milestone_id || null) : null,
      activity_date: input.activity_date,
      title: input.title.trim(),
      result: input.result.trim(),
      duration_minutes:
        input.duration_minutes !== undefined && input.duration_minutes !== null
          ? input.duration_minutes
          : null,
      note: input.note?.trim() || null,
    })
    .select()
    .single()
  if (error) throw error
  return data as Activity
}

export async function updateActivity(
  userId: string,
  activityId: string,
  input: CreateActivityInput
): Promise<Activity> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('activities')
    .update({
      plan_id: input.plan_id || null,
      milestone_id: input.plan_id ? (input.milestone_id || null) : null,
      activity_date: input.activity_date,
      title: input.title.trim(),
      result: input.result.trim(),
      duration_minutes:
        input.duration_minutes !== undefined && input.duration_minutes !== null
          ? input.duration_minutes
          : null,
      note: input.note?.trim() || null,
    })
    .eq('id', activityId)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error
  return data as Activity
}

export async function deleteActivity(userId: string, activityId: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('activities')
    .delete()
    .eq('id', activityId)
    .eq('user_id', userId)
  if (error) throw error
}
