import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Edit3,
  Flame,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppData, useAuth } from '@/app/providers'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, Skeleton } from '@/components/ui/EmptyState'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { useToast } from '@/components/ui/Toast'
import {
  formatDayNumber,
  formatDisplayDate,
  formatShortDayLabel,
  getGreetingInTimezone,
  getIsoWeekday,
} from '@/lib/date'
import { getPlanStripeClass, getWeekdayLabel, LABELS } from '@/lib/i18n'
import { deleteActivity } from '@/services/activityService'
import { calculatePlanProgress, isMilestoneOverdue } from '@/services/progressService'
import type { Activity } from '@/types/database'
import { cn } from '@/lib/utils'

const STREAK_BADGE_TONE = {
  active: 'success',
  pending: 'warning',
  paused: 'neutral',
  broken: 'error',
} as const

export function DashboardPage() {
  const { user } = useAuth()
  const {
    loading,
    error,
    profile,
    settings,
    plans,
    activities,
    timezone,
    todayStr,
    streak,
    levelInfo,
    refreshAll,
    openQuickActivity,
  } = useAppData()
  const { showToast } = useToast()

  const [deletingActivity, setDeletingActivity] = useState<Activity | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const displayName = profile?.display_name || user?.email?.split('@')[0] || ''
  const greeting = getGreetingInTimezone(timezone)

  const activePlans = useMemo(
    () => plans.filter((p) => p.status === 'active'),
    [plans]
  )

  const planLookup = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans])
  const milestoneLookup = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of plans) {
      for (const m of p.milestones) {
        map.set(m.id, m.title)
      }
    }
    return map
  }, [plans])

  const todayActivities = useMemo(
    () => activities.filter((a) => a.activity_date === todayStr),
    [activities, todayStr]
  )

  const recentActivities = useMemo(
    () => activities.filter((a) => a.activity_date !== todayStr).slice(0, 5),
    [activities, todayStr]
  )

  const upcomingMilestone = useMemo(() => {
    const candidates = activePlans.flatMap((p) =>
      p.milestones
        .filter((m) => m.status === 'in_progress' || m.status === 'upcoming')
        .map((m) => ({ plan: p, milestone: m }))
    )
    candidates.sort((a, b) => a.milestone.end_date.localeCompare(b.milestone.end_date))
    return candidates[0] ?? null
  }, [activePlans])

  const reviewDayIso = settings?.weekly_review_day ?? 7
  const isReviewDay = getIsoWeekday(todayStr) === reviewDayIso

  const handleDelete = async () => {
    if (!user || !deletingActivity) return
    setDeleteLoading(true)
    try {
      await deleteActivity(user.id, deletingActivity.id)
      await refreshAll({ silent: true })
      showToast('Aktivitas berhasil dihapus.', 'success')
      setDeletingActivity(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus aktivitas.', 'error')
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* 1. Greeting & Today's Date */}
      <header className="flex flex-col gap-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
          {formatDisplayDate(todayStr, { weekday: true })} · {timezone}
        </p>
        <h1 className="font-display text-3xl font-bold text-text-primary sm:text-4xl">
          {greeting}
          {displayName ? `, ${displayName}` : ''}
        </h1>
        <p className="text-sm text-text-secondary">
          Fokus pada langkah kecil hari ini — konsistensi lebih penting daripada kesempurnaan.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[12px] border border-error bg-error-soft px-4 py-3 text-sm text-error-text"
        >
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void refreshAll()}>
            Coba Lagi
          </Button>
        </div>
      )}

      {/* 2. Quick Activity Hero CTA Card (THE single primary terracotta CTA on the dashboard) */}
      <Card className="flex flex-col gap-4 border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold text-text-primary">
            Apa yang sudah Anda kerjakan hari ini?
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            Catat hasil nyata dari aktivitas Anda sekarang tanpa membuka halaman perencanaan.
          </p>
        </div>
        <Button
          variant="primary"
          size="lg"
          onClick={() => openQuickActivity()}
          className="shrink-0"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          Quick Activity
        </Button>
      </Card>

      {/* Main 70/30 Daily-First Grid */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left 70%: Daily Productivity */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* 3. Streak & XP Summary */}
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="flex flex-col justify-between gap-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                      Streak Hari Aktif
                    </p>
                    <p className="mt-1 font-display text-3xl font-bold text-text-primary tabular-nums">
                      {streak.currentStreak}{' '}
                      <span className="font-sans text-sm font-normal text-text-secondary">hari</span>
                    </p>
                  </div>
                  <Badge tone={STREAK_BADGE_TONE[streak.status]}>
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    {LABELS.streakStatus[streak.status]}
                  </Badge>
                </div>
                <p className="text-xs text-text-secondary">
                  Rekor terbaik: <span className="font-semibold text-text-primary tabular-nums">{streak.bestStreak} hari aktif</span>
                </p>
              </Card>

              <Card className="flex flex-col justify-between gap-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                      Level & XP
                    </p>
                    <p className="mt-1 font-display text-3xl font-bold text-text-primary tabular-nums">
                      Level {levelInfo.level}
                    </p>
                  </div>
                  <Badge tone="accent">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {levelInfo.totalXp} XP
                  </Badge>
                </div>
                <ProgressBar
                  value={levelInfo.progressPercent}
                  label={`${levelInfo.xpIntoLevel}/${levelInfo.xpForNextLevel} XP ke Level ${levelInfo.level + 1}`}
                  showValue={false}
                />
              </Card>
            </div>
          )}

          {/* 4. Weekly Activity Calendar / Heatmap */}
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-text-secondary" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-text-primary">
                  Kalender Minggu Ini
                </h2>
              </div>
              <Link
                to="/history"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Lihat semua riwayat
              </Link>
            </div>

            {loading ? (
              <Skeleton className="h-20" />
            ) : (
              <>
                <div className="grid grid-cols-7 gap-2">
                  {streak.weekCalendar.map((day) => {
                    const isToday = day.date === todayStr
                    const bgClass =
                      day.classification === 'completed'
                        ? 'border-success bg-success-soft text-success-text'
                        : day.classification === 'missed'
                          ? 'border-error/40 bg-error-soft text-error-text'
                          : day.classification === 'pending'
                            ? 'border-warning bg-warning-soft text-warning-text'
                            : 'border-border bg-bg text-text-secondary'

                    const statusLabel =
                      day.classification === 'completed'
                        ? `${day.qualifyingActivityCount} aktivitas eligible`
                        : day.classification === 'missed'
                          ? 'Terlewat'
                          : day.classification === 'pending'
                            ? 'Menunggu hari ini'
                            : day.classification === 'rest'
                              ? 'Hari istirahat'
                              : day.classification === 'paused'
                                ? 'Tidak ada plan aktif'
                                : 'Mendatang'

                    return (
                      <div
                        key={day.date}
                        title={`${formatDisplayDate(day.date)} — ${statusLabel}`}
                        className={cn(
                          'flex flex-col items-center justify-center rounded-[8px] border px-1 py-2.5 text-center transition-colors',
                          bgClass,
                          isToday && 'ring-2 ring-primary/30'
                        )}
                      >
                        <span className="text-[11px] font-semibold uppercase">
                          {formatShortDayLabel(day.date)}
                        </span>
                        <span className="mt-0.5 text-sm font-semibold tabular-nums">
                          {formatDayNumber(day.date)}
                        </span>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-success" aria-hidden="true" />
                    Terpenuhi
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-warning" aria-hidden="true" />
                    Menunggu hari ini
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-error" aria-hidden="true" />
                    Terlewat
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border border-border bg-bg" aria-hidden="true" />
                    Istirahat / Dijeda
                  </span>
                </div>
              </>
            )}
          </Card>

          {/* 5. Today's Activity List */}
          <section aria-labelledby="today-activities-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="today-activities-heading"
                className="font-display text-2xl font-bold text-text-primary"
              >
                Aktivitas Hari Ini
              </h2>
              <span className="text-xs font-semibold text-text-secondary tabular-nums">
                {todayActivities.length} tercatat
              </span>
            </div>

            {loading ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-24" />
                <Skeleton className="h-24" />
              </div>
            ) : todayActivities.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="Belum ada aktivitas tercatat hari ini"
                description={
                  activePlans.length === 0
                    ? 'Mulai dengan membuat plan pertama Anda atau langsung catat jurnal aktivitas umum.'
                    : 'Catat satu aktivitas yang terhubung ke plan aktif untuk menjaga streak hari ini.'
                }
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="secondary" onClick={() => openQuickActivity()}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Catat Sekarang
                    </Button>
                    {activePlans.length === 0 && (
                      <Link to="/plans">
                        <Button variant="ghost">Buat Plan Pertama</Button>
                      </Link>
                    )}
                  </div>
                }
              />
            ) : (
              <ul className="flex flex-col gap-3">
                {todayActivities.map((act) => {
                  const linkedPlan = act.plan_id ? planLookup.get(act.plan_id) : null
                  const linkedMsTitle = act.milestone_id
                    ? milestoneLookup.get(act.milestone_id)
                    : null
                  return (
                    <li key={act.id}>
                      <Card className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {act.counts_for_streak ? (
                                <Badge tone="success">
                                  <Flame className="h-3 w-3" aria-hidden="true" />
                                  Streak
                                </Badge>
                              ) : (
                                <Badge tone="neutral">Umum</Badge>
                              )}
                              {linkedPlan && <Badge tone="neutral">{linkedPlan.title}</Badge>}
                              {linkedMsTitle && (
                                <span className="text-xs text-text-secondary">· {linkedMsTitle}</span>
                              )}
                            </div>
                            <h3 className="mt-2 text-base font-semibold text-text-primary">
                              {act.title}
                            </h3>
                            <p className="mt-1 text-sm text-text-secondary whitespace-pre-line">
                              {act.result}
                            </p>
                            {(act.duration_minutes !== null || act.note) && (
                              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-text-secondary">
                                {act.duration_minutes !== null && (
                                  <span className="inline-flex items-center gap-1 tabular-nums">
                                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                    {act.duration_minutes} menit
                                  </span>
                                )}
                                {act.note && <span>Catatan: {act.note}</span>}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openQuickActivity({ editingActivity: act })}
                              aria-label={`Edit aktivitas ${act.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-text-secondary hover:bg-surface-raised hover:text-text-primary cursor-pointer"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingActivity(act)}
                              aria-label={`Hapus aktivitas ${act.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-text-secondary hover:bg-surface-raised hover:text-error-text cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </Card>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right 30%: Goal Tracking & Recent Context */}
        <aside className="flex min-w-0 flex-col gap-6">
          {/* 6. Active Goals Summary */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-text-primary">Goal Aktif</h2>
              <Link
                to="/plans"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                Semua
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <Skeleton className="h-36" />
            ) : activePlans.length === 0 ? (
              <Card className="p-4 text-sm text-text-secondary">
                <p>Belum ada plan aktif. Buat tujuan 1–12 bulan agar progres dan streak Anda terlacak.</p>
                <Link to="/plans" className="mt-3 inline-block">
                  <Button variant="secondary" size="sm">
                    <Target className="h-3.5 w-3.5" aria-hidden="true" />
                    Buat Plan Pertama
                  </Button>
                </Link>
              </Card>
            ) : (
              <div className="flex flex-col gap-3">
                {activePlans.slice(0, 4).map((plan) => {
                  const summary = calculatePlanProgress(plan.milestones)
                  return (
                    <Link key={plan.id} to={`/plans/${plan.id}`} className="block group">
                      <Card
                        interactive
                        className={cn('p-4', getPlanStripeClass(plan.category))}
                      >
                        <p className="text-sm font-semibold text-text-primary group-hover:text-primary transition-colors">
                          {plan.title}
                        </p>
                        <div className="mt-3">
                          <ProgressBar
                            value={summary.progress}
                            label={`${summary.countedMilestones} milestone`}
                          />
                        </div>
                      </Card>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>

          {/* Upcoming Milestone */}
          {upcomingMilestone && (
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                Milestone Terdekat
              </p>
              <Link
                to={`/plans/${upcomingMilestone.plan.id}`}
                className="mt-1.5 block font-semibold text-text-primary hover:text-primary"
              >
                {upcomingMilestone.milestone.title}
              </Link>
              <p className="mt-0.5 text-xs text-text-secondary">
                {upcomingMilestone.plan.title}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                <span>Batas: {formatDisplayDate(upcomingMilestone.milestone.end_date, { shortMonth: true })}</span>
                {isMilestoneOverdue(upcomingMilestone.milestone, todayStr) && (
                  <Badge tone="error">Overdue</Badge>
                )}
              </div>
            </Card>
          )}

          {/* Weekly Review Prompt */}
          <Card className={cn('p-4', isReviewDay && 'border-primary/50 bg-primary-soft')}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
              Evaluasi Mingguan
            </p>
            <p className="mt-1 text-sm font-semibold text-text-primary">
              {isReviewDay
                ? 'Hari ini jadwal evaluasi mingguan Anda.'
                : `Jadwal berikutnya: setiap ${getWeekdayLabel(reviewDayIso)}.`}
            </p>
            <Link to="/reviews" className="mt-3 inline-block">
              <Button variant="secondary" size="sm">
                Buka Evaluasi
              </Button>
            </Link>
          </Card>

          {/* 7. Recent Activities */}
          {recentActivities.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <h2 className="font-display text-lg font-bold text-text-primary">
                Aktivitas Terbaru
              </h2>
              <ul className="divide-y divide-border rounded-[12px] border border-border bg-surface">
                {recentActivities.map((act) => (
                  <li key={act.id} className="px-4 py-3">
                    <p className="text-sm font-semibold text-text-primary truncate">{act.title}</p>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {formatDisplayDate(act.activity_date, { shortMonth: true })}
                      {act.plan_id && planLookup.has(act.plan_id)
                        ? ` · ${planLookup.get(act.plan_id)!.title}`
                        : ' · Umum'}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={deletingActivity !== null}
        title="Hapus aktivitas ini?"
        description={`Aktivitas "${deletingActivity?.title ?? ''}" akan dihapus dari riwayat. Streak akan dihitung ulang otomatis.`}
        destructive
        confirmLabel="Hapus"
        loading={deleteLoading}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeletingActivity(null)}
      />
    </div>
  )
}
