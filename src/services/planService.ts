import { requireSupabase } from '@/lib/supabase'
import type { Milestone, MilestoneItem, Plan, PlanCategory, PlanStatus, PlanWithDetails } from '@/types/database'

export interface CreatePlanInput {
  title: string
  description?: string | null
  category: PlanCategory
  start_date: string
  duration_months: number
  end_date: string
}

export interface CreateMilestoneSeed {
  title: string
  description?: string | null
  period_index: number
  start_date: string
  end_date: string
  progress_mode: Milestone['progress_mode']
  manual_progress?: number | null
  task_weight?: number | null
  metric_weight?: number | null
  manual_weight?: number | null
  items?: Array<{
    item_type: 'task' | 'metric'
    title: string
    target_value?: number | null
    current_value?: number | null
    unit?: string | null
  }>
}

export async function fetchPlansWithDetails(userId: string): Promise<PlanWithDetails[]> {
  const sb = requireSupabase()

  const [plansRes, milestonesRes, itemsRes] = await Promise.all([
    sb
      .from('plans')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    sb
      .from('milestones')
      .select('*')
      .eq('user_id', userId)
      .order('period_index', { ascending: true }),
    sb
      .from('milestone_items')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
  ])

  if (plansRes.error) throw plansRes.error
  if (milestonesRes.error) throw milestonesRes.error
  if (itemsRes.error) throw itemsRes.error

  const itemsByMilestone = new Map<string, MilestoneItem[]>()
  for (const item of (itemsRes.data ?? []) as MilestoneItem[]) {
    const list = itemsByMilestone.get(item.milestone_id) ?? []
    list.push(item)
    itemsByMilestone.set(item.milestone_id, list)
  }

  const milestonesByPlan = new Map<string, PlanWithDetails['milestones']>()
  for (const ms of (milestonesRes.data ?? []) as Milestone[]) {
    const list = milestonesByPlan.get(ms.plan_id) ?? []
    list.push({ ...ms, items: itemsByMilestone.get(ms.id) ?? [] })
    milestonesByPlan.set(ms.plan_id, list)
  }

  return ((plansRes.data ?? []) as Plan[]).map((plan) => ({
    ...plan,
    milestones: milestonesByPlan.get(plan.id) ?? [],
  }))
}

export async function createPlanWithMilestones(
  userId: string,
  planInput: CreatePlanInput,
  milestoneSeeds: CreateMilestoneSeed[]
): Promise<Plan> {
  const sb = requireSupabase()

  const { data: plan, error: planErr } = await sb
    .from('plans')
    .insert({
      user_id: userId,
      title: planInput.title.trim(),
      description: planInput.description?.trim() || null,
      category: planInput.category,
      start_date: planInput.start_date,
      duration_months: planInput.duration_months,
      end_date: planInput.end_date,
      status: 'active',
    })
    .select()
    .single()

  if (planErr) throw planErr
  const createdPlan = plan as Plan

  if (milestoneSeeds.length > 0) {
    const msPayload = milestoneSeeds.map((seed) => ({
      user_id: userId,
      plan_id: createdPlan.id,
      title: seed.title.trim(),
      description: seed.description?.trim() || null,
      period_index: seed.period_index,
      start_date: seed.start_date,
      end_date: seed.end_date,
      progress_mode: seed.progress_mode,
      manual_progress: seed.progress_mode === 'manual' ? (seed.manual_progress ?? 0) : seed.manual_progress ?? null,
      task_weight: seed.progress_mode === 'combined' ? (seed.task_weight ?? null) : null,
      metric_weight: seed.progress_mode === 'combined' ? (seed.metric_weight ?? null) : null,
      manual_weight: seed.progress_mode === 'combined' ? (seed.manual_weight ?? null) : null,
      status: seed.period_index === 1 ? 'in_progress' : 'upcoming',
    }))

    const { data: createdMs, error: msErr } = await sb
      .from('milestones')
      .insert(msPayload)
      .select()

    if (msErr) throw msErr

    const itemsPayload: Array<Record<string, unknown>> = []
    ;(createdMs as Milestone[]).forEach((ms) => {
      const matchingSeed = milestoneSeeds.find((s) => s.period_index === ms.period_index)
      matchingSeed?.items?.forEach((item, idx) => {
        itemsPayload.push({
          user_id: userId,
          milestone_id: ms.id,
          item_type: item.item_type,
          title: item.title.trim(),
          target_value: item.item_type === 'metric' ? (item.target_value ?? 1) : null,
          current_value: item.item_type === 'metric' ? (item.current_value ?? 0) : 0,
          unit: item.item_type === 'metric' ? (item.unit ?? 'unit') : null,
          is_completed: false,
          sort_order: idx,
        })
      })
    })

    if (itemsPayload.length > 0) {
      const { error: itemsErr } = await sb.from('milestone_items').insert(itemsPayload)
      if (itemsErr) throw itemsErr
    }
  }

  return createdPlan
}

export async function updatePlan(
  userId: string,
  planId: string,
  updates: Partial<Pick<Plan, 'title' | 'description' | 'category' | 'start_date' | 'duration_months' | 'end_date' | 'status' | 'completed_at'>>
): Promise<Plan> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('plans')
    .update(updates)
    .eq('id', planId)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error
  return data as Plan
}

export async function changePlanStatus(userId: string, planId: string, status: PlanStatus): Promise<Plan> {
  return updatePlan(userId, planId, {
    status,
    completed_at: status === 'completed' ? new Date().toISOString() : null,
  })
}

export async function deletePlan(userId: string, planId: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.from('plans').delete().eq('id', planId).eq('user_id', userId)
  if (error) throw error
}
