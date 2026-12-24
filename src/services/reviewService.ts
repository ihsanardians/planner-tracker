import { requireSupabase } from '@/lib/supabase'
import type { FinalReviewOutcome, Review, WeeklyReviewStatus } from '@/types/database'

export async function fetchReviews(userId: string): Promise<Review[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('reviews')
    .select('*')
    .eq('user_id', userId)
    .order('review_date', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Review[]
}

export interface CreateWeeklyReviewInput {
  plan_id: string
  milestone_id?: string | null
  review_date: string
  week_start: string
  week_end: string
  status: WeeklyReviewStatus
  what_went_well: string
  what_went_wrong?: string | null
  blockers?: string | null
  next_actions: string
}

export async function createWeeklyReview(userId: string, input: CreateWeeklyReviewInput): Promise<Review> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('reviews')
    .insert({
      user_id: userId,
      plan_id: input.plan_id,
      milestone_id: input.milestone_id || null,
      review_type: 'weekly',
      review_date: input.review_date,
      week_start: input.week_start,
      week_end: input.week_end,
      status: input.status,
      what_went_well: input.what_went_well.trim(),
      what_went_wrong: input.what_went_wrong?.trim() || null,
      blockers: input.blockers?.trim() || null,
      next_actions: input.next_actions.trim(),
    })
    .select()
    .single()
  if (error) throw error
  return data as Review
}

export interface CreateFinalReviewInput {
  plan_id: string
  milestone_id: string
  review_date: string
  outcome: FinalReviewOutcome
  result_achieved: string
  not_achieved?: string | null
  blockers?: string | null
  lessons_learned?: string | null
  next_actions?: string | null
}

/**
 * Creates a final milestone review and updates the milestone status to match outcome.
 */
export async function createFinalReview(userId: string, input: CreateFinalReviewInput): Promise<Review> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('reviews')
    .insert({
      user_id: userId,
      plan_id: input.plan_id,
      milestone_id: input.milestone_id,
      review_type: 'final',
      review_date: input.review_date,
      outcome: input.outcome,
      result_achieved: input.result_achieved.trim(),
      not_achieved: input.not_achieved?.trim() || null,
      blockers: input.blockers?.trim() || null,
      lessons_learned: input.lessons_learned?.trim() || null,
      next_actions: input.next_actions?.trim() || null,
    })
    .select()
    .single()
  if (error) throw error

  const { error: msErr } = await sb
    .from('milestones')
    .update({
      status: input.outcome,
      final_reviewed_at: new Date().toISOString(),
    })
    .eq('id', input.milestone_id)
    .eq('user_id', userId)
  if (msErr) throw msErr

  return data as Review
}

export async function updateReview(
  userId: string,
  reviewId: string,
  updates: Partial<
    Pick<
      Review,
      | 'status'
      | 'outcome'
      | 'what_went_well'
      | 'what_went_wrong'
      | 'blockers'
      | 'result_achieved'
      | 'not_achieved'
      | 'lessons_learned'
      | 'next_actions'
    >
  >
): Promise<Review> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('reviews')
    .update(updates)
    .eq('id', reviewId)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error
  return data as Review
}

export async function deleteReview(userId: string, reviewId: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.from('reviews').delete().eq('id', reviewId).eq('user_id', userId)
  if (error) throw error
}
