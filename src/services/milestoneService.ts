import { requireSupabase } from '@/lib/supabase'
import type { Milestone, MilestoneItem, MilestoneProgressMode, MilestoneStatus } from '@/types/database'

export interface MilestoneInput {
  plan_id: string
  title: string
  description?: string | null
  period_index: number
  start_date: string
  end_date: string
  progress_mode: MilestoneProgressMode
  manual_progress?: number | null
  task_weight?: number | null
  metric_weight?: number | null
  manual_weight?: number | null
  status?: MilestoneStatus
}

export async function createMilestone(userId: string, input: MilestoneInput): Promise<Milestone> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('milestones')
    .insert({
      user_id: userId,
      plan_id: input.plan_id,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      period_index: input.period_index,
      start_date: input.start_date,
      end_date: input.end_date,
      progress_mode: input.progress_mode,
      manual_progress: input.manual_progress ?? null,
      task_weight: input.progress_mode === 'combined' ? (input.task_weight ?? null) : null,
      metric_weight: input.progress_mode === 'combined' ? (input.metric_weight ?? null) : null,
      manual_weight: input.progress_mode === 'combined' ? (input.manual_weight ?? null) : null,
      status: input.status ?? 'upcoming',
    })
    .select()
    .single()
  if (error) throw error
  return data as Milestone
}

export async function updateMilestone(
  userId: string,
  milestoneId: string,
  updates: Partial<
    Pick<
      Milestone,
      | 'title'
      | 'description'
      | 'period_index'
      | 'start_date'
      | 'end_date'
      | 'progress_mode'
      | 'manual_progress'
      | 'task_weight'
      | 'metric_weight'
      | 'manual_weight'
      | 'status'
      | 'final_reviewed_at'
    >
  >
): Promise<Milestone> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('milestones')
    .update(updates)
    .eq('id', milestoneId)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error
  return data as Milestone
}

export async function deleteMilestone(userId: string, milestoneId: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('milestones')
    .delete()
    .eq('id', milestoneId)
    .eq('user_id', userId)
  if (error) throw error
}

export async function createMilestoneItem(
  userId: string,
  input: {
    milestone_id: string
    item_type: 'task' | 'metric'
    title: string
    description?: string | null
    target_value?: number | null
    current_value?: number | null
    unit?: string | null
    due_date?: string | null
    sort_order?: number
  }
): Promise<MilestoneItem> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('milestone_items')
    .insert({
      user_id: userId,
      milestone_id: input.milestone_id,
      item_type: input.item_type,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      target_value: input.item_type === 'metric' ? (input.target_value ?? 1) : null,
      current_value: input.item_type === 'metric' ? (input.current_value ?? 0) : 0,
      unit: input.item_type === 'metric' ? (input.unit?.trim() || 'unit') : null,
      due_date: input.due_date || null,
      sort_order: input.sort_order ?? 0,
      is_completed: false,
    })
    .select()
    .single()
  if (error) throw error
  return data as MilestoneItem
}

export async function updateMilestoneItem(
  userId: string,
  itemId: string,
  updates: Partial<
    Pick<
      MilestoneItem,
      'title' | 'description' | 'target_value' | 'current_value' | 'unit' | 'is_completed' | 'completed_at' | 'due_date' | 'sort_order'
    >
  >
): Promise<MilestoneItem> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('milestone_items')
    .update(updates)
    .eq('id', itemId)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error
  return data as MilestoneItem
}

export async function deleteMilestoneItem(userId: string, itemId: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('milestone_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId)
  if (error) throw error
}
