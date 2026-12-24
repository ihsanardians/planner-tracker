import type {
  FinalReviewOutcome,
  MilestoneProgressMode,
  MilestoneStatus,
  PlanCategory,
  PlanStatus,
  StreakStatus,
  WeeklyReviewStatus,
} from '@/types/database'

/**
 * Centralized Indonesian UI labels (structured for future English localization).
 */
export const LABELS = {
  appName: 'Planner Tracker',
  nav: {
    dashboard: 'Hari Ini',
    plans: 'Rencana Saya',
    history: 'Riwayat Aktivitas',
    reviews: 'Evaluasi',
    achievements: 'Pencapaian',
    settings: 'Pengaturan',
    quickActivity: 'Catat Aktivitas',
    logout: 'Keluar',
  },
  category: {
    Career: 'Karier',
    'Learning & Skills': 'Belajar & Keahlian',
    Financial: 'Keuangan',
    'Health & Fitness': 'Kesehatan & Kebugaran',
    'Personal Development': 'Pengembangan Diri',
    Other: 'Lainnya',
  } satisfies Record<PlanCategory, string>,
  planStatus: {
    active: 'Aktif',
    paused: 'Dijeda',
    completed: 'Selesai',
    archived: 'Diarsipkan',
  } satisfies Record<PlanStatus, string>,
  milestoneStatus: {
    upcoming: 'Akan Datang',
    in_progress: 'Berjalan',
    achieved: 'Tercapai',
    partially_achieved: 'Tercapai Sebagian',
    not_achieved: 'Belum Tercapai',
    paused: 'Dijeda',
  } satisfies Record<MilestoneStatus, string>,
  progressMode: {
    task: 'Checklist Tugas',
    metric: 'Indikator Numerik',
    manual: 'Manual (%)',
    combined: 'Gabungan Berbobot',
  } satisfies Record<MilestoneProgressMode, string>,
  streakStatus: {
    active: 'Aktif',
    pending: 'Menunggu hari ini',
    paused: 'Dijeda',
    broken: 'Terputus',
  } satisfies Record<StreakStatus, string>,
  weeklyStatus: {
    on_track: 'Sesuai Jalur',
    at_risk: 'Perlu Perhatian',
    behind: 'Tertinggal',
    paused: 'Dijeda',
  } satisfies Record<WeeklyReviewStatus, string>,
  finalOutcome: {
    achieved: 'Tercapai',
    partially_achieved: 'Tercapai Sebagian',
    not_achieved: 'Belum Tercapai',
  } satisfies Record<FinalReviewOutcome, string>,
  weekdays: [
    { iso: 1, short: 'Sen', long: 'Senin' },
    { iso: 2, short: 'Sel', long: 'Selasa' },
    { iso: 3, short: 'Rab', long: 'Rabu' },
    { iso: 4, short: 'Kam', long: 'Kamis' },
    { iso: 5, short: 'Jum', long: 'Jumat' },
    { iso: 6, short: 'Sab', long: 'Sabtu' },
    { iso: 7, short: 'Min', long: 'Minggu' },
  ],
} as const

export function getPlanStripeClass(category: PlanCategory): string {
  switch (category) {
    case 'Career':
      return 'plan-stripe-career'
    case 'Learning & Skills':
      return 'plan-stripe-learning'
    case 'Financial':
      return 'plan-stripe-financial'
    case 'Health & Fitness':
      return 'plan-stripe-health'
    case 'Personal Development':
      return 'plan-stripe-personal'
    default:
      return 'plan-stripe-other'
  }
}

export function getWeekdayLabel(iso: number): string {
  return LABELS.weekdays.find((d) => d.iso === iso)?.long ?? ''
}
