import {
  ArrowRight,
  CalendarCheck2,
  Clock,
  Edit3,
  Flame,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAppData, useAuth } from '@/app/providers'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, Skeleton } from '@/components/ui/EmptyState'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { useToast } from '@/components/ui/Toast'
import {
  addDays,
  formatDayNumber,
  formatDisplayDate,
  formatShortDayLabel,
  getGreetingInTimezone,
  getIsoWeekday,
  listDateRange,
} from '@/lib/date'
import { getWeekdayLabel, LABELS } from '@/lib/i18n'
import { deleteActivity } from '@/services/activityService'
import { calculatePlanProgress, isMilestoneOverdue } from '@/services/progressService'
import type { Activity, PlanCategory } from '@/types/database'
import { cn } from '@/lib/utils'

const STREAK_BADGE_TONE = {
  active: 'success',
  pending: 'warning',
  paused: 'neutral',
  broken: 'error',
} as const

const DONUT_COLORS = ['#9a3412', '#c2410c', '#d97706', '#d6b8a6', '#b8a99e', '#e7dfd8']

function SparkBars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1)
  return (
    <div className="mt-4 flex h-9 items-end gap-1.5" aria-hidden="true">
      {values.map((val, idx) => {
        const ratio = val / max
        const heightPct = val === 0 ? 18 : Math.max(24, Math.round(ratio * 100))
        const tone =
          val === 0
            ? 'var(--spark-1)'
            : ratio >= 0.85
              ? 'var(--spark-5)'
              : ratio >= 0.6
                ? 'var(--spark-4)'
                : ratio >= 0.35
                  ? 'var(--spark-3)'
                  : 'var(--spark-2)'
        return (
          <div
            key={idx}
            className="es-spark-bar flex-1 rounded-[3px] hover:brightness-95"
            style={
              {
                height: `${heightPct}%`,
                backgroundColor: tone,
                '--bar-delay': `${idx * 65}ms`,
              } as CSSProperties
            }
          />
        )
      })}
    </div>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const {
    loading,
    error,
    profile,
    settings,
    plans,
    activities,
    xpEvents,
    timezone,
    todayStr,
    streak,
    levelInfo,
    refreshAll,
    openQuickActivity,
  } = useAppData()
  const { showToast } = useToast()

  const [chartMetric, setChartMetric] = useState<'activities' | 'xp'>('activities')
  const [deletingActivity, setDeletingActivity] = useState<Activity | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const displayName = profile?.display_name || user?.email?.split('@')[0] || ''
  const greeting = getGreetingInTimezone(timezone)

  const activePlans = useMemo(() => plans.filter((p) => p.status === 'active'), [plans])
  const planLookup = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans])
  const milestoneLookup = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of plans) {
      for (const m of p.milestones) map.set(m.id, m.title)
    }
    return map
  }, [plans])

  const todayActivities = useMemo(
    () => activities.filter((a) => a.activity_date === todayStr),
    [activities, todayStr]
  )

  const recentActivities = useMemo(
    () => activities.filter((a) => a.activity_date !== todayStr).slice(0, 4),
    [activities, todayStr]
  )

  const avgActiveProgress = useMemo(() => {
    const values = activePlans
      .map((p) => calculatePlanProgress(p.milestones).progress)
      .filter((v): v is number => v !== null)
    if (values.length === 0) return null
    return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length)
  }, [activePlans])

  // Real 7-day & 14-day series computed directly from Supabase data
  const last14DaysData = useMemo(() => {
    const dates = listDateRange(addDays(todayStr, -13), todayStr)
    const countByDate = new Map<string, number>()
    const xpByDate = new Map<string, number>()
    const minutesByDate = new Map<string, number>()

    for (const act of activities) {
      countByDate.set(act.activity_date, (countByDate.get(act.activity_date) ?? 0) + 1)
      minutesByDate.set(
        act.activity_date,
        (minutesByDate.get(act.activity_date) ?? 0) + (act.duration_minutes ?? 0)
      )
    }
    for (const ev of xpEvents) {
      const k = ev.activity_date ?? ev.created_at.slice(0, 10)
      xpByDate.set(k, (xpByDate.get(k) ?? 0) + ev.xp_delta)
    }

    return dates.map((d) => ({
      date: d,
      label: `${formatDayNumber(d)}`,
      activities: countByDate.get(d) ?? 0,
      xp: xpByDate.get(d) ?? 0,
      minutes: minutesByDate.get(d) ?? 0,
    }))
  }, [activities, xpEvents, todayStr])

  const last7ActivityCounts = last14DaysData.slice(-7).map((d) => d.activities)
  const last7XpCounts = last14DaysData.slice(-7).map((d) => d.xp)
  const last7Minutes = last14DaysData.slice(-7).map((d) => d.minutes)
  const last7StreakBars = streak.weekCalendar.map((d) =>
    d.classification === 'completed' ? 4 + d.qualifyingActivityCount : d.classification === 'pending' ? 2 : 0
  )

  const weekActivityTotal = last7ActivityCounts.reduce((s, n) => s + n, 0)

  // Donut: Category allocation of active plans
  const categoryAllocation = useMemo(() => {
    const counts = new Map<PlanCategory, number>()
    for (const p of activePlans) {
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1)
    }
    const total = activePlans.length
    return [...counts.entries()]
      .map(([cat, count]) => ({
        category: cat,
        label: LABELS.category[cat],
        count,
        percent: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count)
  }, [activePlans])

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
    <div className="flex flex-col gap-6 lg:gap-7">
      {/* Editorial Atelier Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
            {formatDisplayDate(todayStr, { weekday: true })} · {timezone}
          </p>
          <h1 className="font-display-italic mt-1 text-3xl font-semibold text-text-primary sm:text-[42px] sm:leading-[1.1]">
            {greeting}
            {displayName ? `, ${displayName}` : ''}
          </h1>
          <p className="mt-1.5 text-sm text-text-secondary">
            Menjaga ritme harian yang tenang, satu progres kecil dalam satu waktu.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => openQuickActivity()}
          className="self-start sm:self-auto lg:hidden"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Quick Activity
        </Button>
      </header>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-error bg-error-soft px-4 py-3 text-sm text-error-text"
        >
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void refreshAll()}>
            Coba Lagi
          </Button>
        </div>
      )}

      {/* 4 Blush-Linen KPI Cards with Real Terracotta Spark Bars */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-5">
          <Skeleton className="h-36 rounded-[16px]" />
          <Skeleton className="h-36 rounded-[16px]" />
          <Skeleton className="h-36 rounded-[16px]" />
          <Skeleton className="h-36 rounded-[16px]" />
        </div>
      ) : (
        <section aria-label="Ringkasan hari ini" className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-5">
          {/* Card 1: Streak */}
          <div
            className="es-card-blush es-card-interactive es-reveal p-4 sm:p-5"
            style={{ '--reveal-delay': '80ms' } as CSSProperties}
          >
            <div className="flex items-start justify-between gap-2">
              <Flame className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <Badge tone={STREAK_BADGE_TONE[streak.status]} className="px-2.5 py-0.5 text-[11px]">
                {LABELS.streakStatus[streak.status]}
              </Badge>
            </div>
            <p className="mt-3 text-xs text-text-secondary">Streak Aktif</p>
            <p className="mt-0.5 font-display text-3xl font-semibold leading-none text-text-primary tabular-nums sm:text-[34px]">
              {streak.currentStreak}
              <span className="ml-1 font-sans text-xs font-normal text-text-secondary">hari</span>
            </p>
            <SparkBars values={last7StreakBars} />
          </div>

          {/* Card 2: Today's Activities */}
          <div
            className="es-card-blush es-card-interactive es-reveal p-4 sm:p-5"
            style={{ '--reveal-delay': '160ms' } as CSSProperties}
          >
            <div className="flex items-start justify-between gap-2">
              <CalendarCheck2 className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <Badge tone="neutral" className="bg-primary-soft text-primary px-2.5 py-0.5 text-[11px]">
                {weekActivityTotal} / 7hr
              </Badge>
            </div>
            <p className="mt-3 text-xs text-text-secondary">Aktivitas Hari Ini</p>
            <p className="mt-0.5 font-display text-3xl font-semibold leading-none text-text-primary tabular-nums sm:text-[34px]">
              {todayActivities.length}
            </p>
            <SparkBars values={last7ActivityCounts} />
          </div>

          {/* Card 3: Level & XP */}
          <div
            className="es-card-blush es-card-interactive es-reveal p-4 sm:p-5"
            style={{ '--reveal-delay': '240ms' } as CSSProperties}
          >
            <div className="flex items-start justify-between gap-2">
              <Sparkles className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <Badge tone="accent" className="px-2.5 py-0.5 text-[11px]">
                Level {levelInfo.level}
              </Badge>
            </div>
            <p className="mt-3 text-xs text-text-secondary">Total XP</p>
            <p className="mt-0.5 font-display text-3xl font-semibold leading-none text-text-primary tabular-nums sm:text-[34px]">
              {levelInfo.totalXp}
            </p>
            <SparkBars values={last7XpCounts} />
          </div>

          {/* Card 4: Active Plans */}
          <div
            className="es-card-blush es-card-interactive es-reveal p-4 sm:p-5"
            style={{ '--reveal-delay': '320ms' } as CSSProperties}
          >
            <div className="flex items-start justify-between gap-2">
              <Target className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <Badge tone="neutral" className="bg-primary-soft text-primary px-2.5 py-0.5 text-[11px]">
                {avgActiveProgress !== null ? `${avgActiveProgress}% rata²` : 'Belum diatur'}
              </Badge>
            </div>
            <p className="mt-3 text-xs text-text-secondary">Goal Aktif</p>
            <p className="mt-0.5 font-display text-3xl font-semibold leading-none text-text-primary tabular-nums sm:text-[34px]">
              {activePlans.length}
            </p>
            <SparkBars values={last7Minutes} />
          </div>
        </section>
      )}

      {/* Middle 2-Column Showcase Row (Curve Chart + Donut Category Allocation) */}
      <div
        className="es-reveal grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]"
        style={{ '--reveal-delay': '260ms' } as CSSProperties}
      >
        {/* Crisp Elevated White Curve Card */}
        <div className="es-card-elevated flex flex-col p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display-italic text-xl font-semibold text-text-primary sm:text-2xl">
                Ritme 14 Hari Terakhir
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Visualisasi konsistensi {chartMetric === 'activities' ? 'aktivitas tercatat' : 'perolehan XP'} dari data Anda.
              </p>
            </div>
            <div className="inline-flex rounded-full bg-surface p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setChartMetric('activities')}
                className={cn(
                  'rounded-full px-3 py-1 transition-colors cursor-pointer',
                  chartMetric === 'activities'
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                )}
              >
                Aktivitas
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('xp')}
                className={cn(
                  'rounded-full px-3 py-1 transition-colors cursor-pointer',
                  chartMetric === 'xp'
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                )}
              >
                XP
              </button>
            </div>
          </div>

          <div className="mt-5 h-56 w-full">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={last14DaysData} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="emberAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" strokeOpacity={0.6} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--color-neutral)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--color-neutral)', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--color-card-elevated)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '10px',
                      color: 'var(--color-text-primary)',
                      fontSize: '12px',
                      boxShadow: '0 6px 20px var(--color-shadow-soft)',
                    }}
                    formatter={(value) => [
                      chartMetric === 'activities' ? `${String(value)} aktivitas` : `+${String(value)} XP`,
                      chartMetric === 'activities' ? 'Tercatat' : 'Perolehan',
                    ]}
                    labelFormatter={(label) => `Tanggal ${String(label)}`}
                  />
                  <Area
                    type="monotone"
                    dataKey={chartMetric}
                    stroke="var(--color-primary)"
                    strokeWidth={2.5}
                    fill="url(#emberAreaFill)"
                    isAnimationActive
                    animationDuration={1050}
                    animationEasing="ease-out"
                    activeDot={{ r: 5, fill: 'var(--color-primary)', stroke: 'var(--color-card-elevated)', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Inline Week Calendar Strip */}
          {!loading && (
            <div className="mt-4 border-t border-border pt-4">
              <div className="grid grid-cols-7 gap-2">
                {streak.weekCalendar.map((day) => {
                  const isToday = day.date === todayStr
                  const pillClass =
                    day.classification === 'completed'
                      ? 'bg-primary text-on-primary'
                      : day.classification === 'missed'
                        ? 'bg-error-soft text-error-text'
                        : day.classification === 'pending'
                          ? 'bg-warning-soft text-warning-text'
                          : 'bg-surface text-text-secondary'
                  return (
                    <div
                      key={day.date}
                      title={`${formatDisplayDate(day.date)}`}
                      className={cn(
                        'flex flex-col items-center justify-center rounded-[10px] py-1.5 text-center transition-colors',
                        pillClass,
                        isToday && 'ring-2 ring-primary/35 ring-offset-2 ring-offset-card-elevated'
                      )}
                    >
                      <span className="text-[10px] font-semibold uppercase opacity-85">
                        {formatShortDayLabel(day.date)}
                      </span>
                      <span className="text-xs font-semibold tabular-nums">
                        {formatDayNumber(day.date)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Soft Blush Category Allocation Donut Card */}
        <div className="es-card-blush flex flex-col justify-between p-5 sm:p-6">
          <h2 className="font-display-italic text-center text-xl font-semibold text-text-primary sm:text-2xl">
            Alokasi Kategori
          </h2>

          {loading ? (
            <Skeleton className="my-6 h-44 w-full" />
          ) : activePlans.length === 0 ? (
            <div className="my-6 flex flex-col items-center text-center">
              <div className="flex h-28 w-28 items-center justify-center rounded-full border-[12px] border-track text-center">
                <div>
                  <p className="font-display text-2xl font-bold text-text-primary">0</p>
                  <p className="text-[10px] uppercase tracking-wide text-text-secondary">Plan Aktif</p>
                </div>
              </div>
              <p className="mt-4 text-xs text-text-secondary">
                Buat plan pertama Anda untuk melihat distribusi kategori tujuan.
              </p>
              <Link to="/plans" className="mt-3">
                <Button variant="secondary" size="sm">Buat Plan</Button>
              </Link>
            </div>
          ) : (
            <>
              <div className="relative mx-auto my-3 h-48 w-full max-w-[210px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryAllocation}
                      dataKey="count"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="none"
                      isAnimationActive
                      animationDuration={1100}
                    >
                      {categoryAllocation.map((entry, idx) => (
                        <Cell key={entry.category} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--color-card-elevated)',
                        border: '1px solid var(--color-border)',
                        borderRadius: '10px',
                        color: 'var(--color-text-primary)',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-3xl font-bold leading-none text-text-primary tabular-nums">
                    {activePlans.length}
                  </span>
                  <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
                    Plan Aktif
                  </span>
                </div>
              </div>

              <ul className="flex flex-col gap-2 text-xs">
                {categoryAllocation.map((item, idx) => (
                  <li key={item.category} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-text-secondary">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="font-semibold text-text-primary tabular-nums">{item.percent}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {/* Bottom Row: Today's Activities (Primary Daily Focus) + Active Goals Sidebar */}
      <div
        className="es-reveal grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]"
        style={{ '--reveal-delay': '360ms' } as CSSProperties}
      >
        {/* Today's Activities List */}
        <section aria-labelledby="today-activities-heading" className="es-card-elevated p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="today-activities-heading"
                className="font-display-italic text-xl font-semibold text-text-primary sm:text-2xl"
              >
                Aktivitas Hari Ini
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Rekor streak terbaik Anda: <strong className="text-text-primary">{streak.bestStreak} hari aktif</strong>
              </p>
            </div>
            <Link to="/history" className="text-xs font-semibold text-primary hover:underline">
              Lihat Semua Riwayat
            </Link>
          </div>

          {loading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : todayActivities.length === 0 ? (
            <EmptyState
              icon={<CalendarCheck2 className="h-5 w-5" />}
              title="Belum ada aktivitas tercatat hari ini"
              description="Catat satu aktivitas yang terhubung ke plan aktif agar streak hari ini terpenuhi."
              className="border-border bg-bg"
              action={
                <Button variant="secondary" onClick={() => openQuickActivity()}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Catat Aktivitas
                </Button>
              }
            />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {todayActivities.map((act) => {
                const linkedPlan = act.plan_id ? planLookup.get(act.plan_id) : null
                const linkedMs = act.milestone_id ? milestoneLookup.get(act.milestone_id) : null
                return (
                  <li
                    key={act.id}
                    className="es-press flex items-start gap-3.5 rounded-[14px] bg-surface p-3.5 hover:bg-surface-raised/75 hover:shadow-sm"
                  >
                    <div
                      className={cn(
                        'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]',
                        act.counts_for_streak
                          ? 'bg-primary-soft text-primary'
                          : 'bg-card-elevated text-text-secondary'
                      )}
                    >
                      {act.counts_for_streak ? (
                        <Flame className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-text-primary">{act.title}</h3>
                        <Badge tone={act.counts_for_streak ? 'success' : 'neutral'} className="px-2 py-0.5 text-[10px] uppercase tracking-wide">
                          {act.counts_for_streak ? 'Streak' : 'Umum'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-text-secondary leading-relaxed whitespace-pre-line">
                        {act.result}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-text-secondary">
                        <span>{linkedPlan ? linkedPlan.title : 'Jurnal umum'}</span>
                        {linkedMs && <span>· {linkedMs}</span>}
                        {act.duration_minutes !== null && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {act.duration_minutes} mnt
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openQuickActivity({ editingActivity: act })}
                        aria-label={`Edit aktivitas ${act.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-text-secondary hover:bg-card-elevated hover:text-text-primary cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingActivity(act)}
                        aria-label={`Hapus aktivitas ${act.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-text-secondary hover:bg-card-elevated hover:text-error-text cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {recentActivities.length > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                Sebelumnya
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {recentActivities.map((act) => (
                  <li key={act.id} className="rounded-[10px] border border-border bg-bg px-3 py-2 text-xs">
                    <p className="font-semibold text-text-primary truncate">{act.title}</p>
                    <p className="mt-0.5 text-text-secondary">
                      {formatDisplayDate(act.activity_date, { shortMonth: true })}
                      {act.plan_id && planLookup.has(act.plan_id) ? ` · ${planLookup.get(act.plan_id)!.title}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Right Column: Active Goals & Weekly Review */}
        <aside className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display-italic text-xl font-semibold text-text-primary">
                Goal Aktif
              </h2>
              <Link
                to="/plans"
                className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-primary hover:underline"
              >
                Lihat Semua
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>

            {activePlans.length === 0 ? (
              <div className="es-card-blush p-4 text-sm text-text-secondary">
                <p>Belum ada plan aktif. Mulai rencanakan tujuan 1–12 bulan Anda.</p>
                <Link to="/plans" className="mt-3 inline-block">
                  <Button variant="secondary" size="sm">Buat Plan</Button>
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {activePlans.slice(0, 4).map((plan) => {
                  const summary = calculatePlanProgress(plan.milestones)
                  return (
                    <Link key={plan.id} to={`/plans/${plan.id}`} className="group block">
                      <div className="es-card-blush es-card-interactive flex flex-col gap-3 p-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-card-elevated text-primary shadow-sm">
                            <Target className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-text-primary group-hover:text-primary transition-colors">
                              {plan.title}
                            </p>
                            <p className="text-xs text-text-secondary">
                              {LABELS.category[plan.category]} · {summary.countedMilestones} milestone
                            </p>
                          </div>
                          <Badge tone="accent" className="px-2 py-0.5 text-[10px] uppercase">
                            {summary.progress !== null ? `${Math.round(summary.progress)}%` : 'Baru'}
                          </Badge>
                        </div>
                        <ProgressBar value={summary.progress} showValue={false} />
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {upcomingMilestone && (
            <div className="es-card-elevated p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                Milestone Terdekat
              </p>
              <Link
                to={`/plans/${upcomingMilestone.plan.id}`}
                className="mt-1.5 block font-semibold text-text-primary hover:text-primary"
              >
                {upcomingMilestone.milestone.title}
              </Link>
              <p className="mt-0.5 text-xs text-text-secondary">{upcomingMilestone.plan.title}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                <span>Batas {formatDisplayDate(upcomingMilestone.milestone.end_date, { shortMonth: true })}</span>
                {isMilestoneOverdue(upcomingMilestone.milestone, todayStr) && (
                  <Badge tone="error">Overdue</Badge>
                )}
              </div>
            </div>
          )}

          <div
            className={cn(
              'es-card-blush p-4',
              isReviewDay && 'border-primary/40 bg-primary-soft'
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
              Evaluasi Mingguan
            </p>
            <p className="mt-1 text-sm font-semibold text-text-primary">
              {isReviewDay
                ? 'Hari ini jadwal evaluasi mingguan Anda.'
                : `Jadwal berikutnya: setiap ${getWeekdayLabel(reviewDayIso)}.`}
            </p>
            <Link to="/reviews" className="mt-3 inline-block">
              <Button variant="secondary" size="sm">Buka Evaluasi</Button>
            </Link>
          </div>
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
