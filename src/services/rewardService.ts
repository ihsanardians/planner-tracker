import type { AchievementDefinition, XpEvent } from '@/types/database'

export const XP_PER_LEVEL = 100

export const XP_REWARDS = {
  dailyActivity: 10,
  taskCompleted: 5,
  milestoneAchieved: 50,
  planCompleted: 100,
} as const

export interface LevelInfo {
  totalXp: number
  level: number
  xpIntoLevel: number
  xpForNextLevel: number
  xpRemaining: number
  progressPercent: number
}

/**
 * Calculates user level from XP ledger total.
 * Level 1: 0–99 XP, Level 2: 100–199 XP, etc.
 */
export function calculateLevelFromXp(totalXp: number): LevelInfo {
  const safeTotal = Math.max(0, Math.floor(totalXp))
  const level = Math.floor(safeTotal / XP_PER_LEVEL) + 1
  const xpIntoLevel = safeTotal % XP_PER_LEVEL
  const xpRemaining = XP_PER_LEVEL - xpIntoLevel
  const progressPercent = Math.round((xpIntoLevel / XP_PER_LEVEL) * 100)

  return {
    totalXp: safeTotal,
    level,
    xpIntoLevel,
    xpForNextLevel: XP_PER_LEVEL,
    xpRemaining,
    progressPercent,
  }
}

export function sumXpEvents(events: Pick<XpEvent, 'xp_delta'>[]): number {
  return events.reduce((sum, ev) => sum + ev.xp_delta, 0)
}

export const FALLBACK_ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  {
    code: 'first_plan_created',
    category: 'milestone',
    title_id: 'Rencana Pertama',
    description_id: 'Membuat plan pertama Anda.',
    title_en: 'First Plan Created',
    description_en: 'Create your first plan.',
    threshold: 1,
    sort_order: 1,
  },
  {
    code: 'first_activity_logged',
    category: 'milestone',
    title_id: 'Langkah Awal',
    description_id: 'Mencatat aktivitas pertama yang terhubung ke plan.',
    title_en: 'First Activity Logged',
    description_en: 'Log your first activity linked to a plan.',
    threshold: 1,
    sort_order: 2,
  },
  {
    code: 'first_milestone_achieved',
    category: 'milestone',
    title_id: 'Milestone Tercapai',
    description_id: 'Menyelesaikan milestone pertama dengan status tercapai.',
    title_en: 'First Milestone Achieved',
    description_en: 'Achieve your first milestone.',
    threshold: 1,
    sort_order: 3,
  },
  {
    code: 'first_plan_completed',
    category: 'milestone',
    title_id: 'Tujuan Tuntas',
    description_id: 'Menyelesaikan seluruh plan pertama Anda.',
    title_en: 'First Plan Completed',
    description_en: 'Complete your first plan.',
    threshold: 1,
    sort_order: 4,
  },
  {
    code: 'streak_7',
    category: 'streak',
    title_id: 'Konsisten 7 Hari',
    description_id: 'Menjaga streak selama 7 hari aktif berturut-turut.',
    title_en: '7-Day Streak',
    description_en: 'Maintain a streak for 7 consecutive active days.',
    threshold: 7,
    sort_order: 5,
  },
  {
    code: 'streak_30',
    category: 'streak',
    title_id: 'Ritme 30 Hari',
    description_id: 'Menjaga streak selama 30 hari aktif berturut-turut.',
    title_en: '30-Day Streak',
    description_en: 'Maintain a streak for 30 consecutive active days.',
    threshold: 30,
    sort_order: 6,
  },
  {
    code: 'streak_60',
    category: 'streak',
    title_id: 'Disiplin 60 Hari',
    description_id: 'Menjaga streak selama 60 hari aktif berturut-turut.',
    title_en: '60-Day Streak',
    description_en: 'Maintain a streak for 60 consecutive active days.',
    threshold: 60,
    sort_order: 7,
  },
  {
    code: 'streak_100',
    category: 'streak',
    title_id: 'Master 100 Hari',
    description_id: 'Menjaga streak selama 100 hari aktif berturut-turut.',
    title_en: '100-Day Streak',
    description_en: 'Maintain a streak for 100 consecutive active days.',
    threshold: 100,
    sort_order: 8,
  },
]

export function getXpEventLabel(eventType: string): string {
  switch (eventType) {
    case 'daily_activity':
      return 'Aktivitas harian terhubung'
    case 'task_completed':
      return 'Tugas selesai'
    case 'milestone_achieved':
      return 'Milestone tercapai'
    case 'plan_completed':
      return 'Plan selesai'
    default:
      return eventType
  }
}
