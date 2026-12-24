import { Award, CheckCircle2, Flame, Lock, Sparkles, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAppData } from '@/app/providers'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { addDays, formatDisplayDate, listDateRange } from '@/lib/date'
import { getXpEventLabel } from '@/services/rewardService'
import { cn } from '@/lib/utils'

export function AchievementsPage() {
  const {
    plans,
    xpEvents,
    achievementDefs,
    userAchievements,
    streak,
    levelInfo,
    todayStr,
  } = useAppData()

  const unlockedMap = useMemo(
    () => new Map(userAchievements.map((u) => [u.achievement_code, u.unlocked_at])),
    [userAchievements]
  )

  const unlockedDefs = achievementDefs.filter((d) => unlockedMap.has(d.code))
  const lockedDefs = achievementDefs.filter((d) => !unlockedMap.has(d.code))

  const completedPlans = useMemo(
    () => plans.filter((p) => p.status === 'completed'),
    [plans]
  )
  const achievedMilestones = useMemo(
    () =>
      plans.flatMap((p) =>
        p.milestones
          .filter((m) => m.status === 'achieved')
          .map((m) => ({ planTitle: p.title, milestone: m }))
      ),
    [plans]
  )

  // Real XP chart data over last 14 days from xp_events ledger
  const xpChartData = useMemo(() => {
    const start = addDays(todayStr, -13)
    const dates = listDateRange(start, todayStr)
    const byDate = new Map<string, number>()
    for (const ev of xpEvents) {
      const dateKey = ev.activity_date ?? ev.created_at.slice(0, 10)
      byDate.set(dateKey, (byDate.get(dateKey) ?? 0) + ev.xp_delta)
    }
    return dates.map((d) => ({
      date: d,
      label: d.slice(8),
      xp: byDate.get(d) ?? 0,
    }))
  }, [xpEvents, todayStr])

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
          Gamification Suportif
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-text-primary sm:text-4xl">
          Pencapaian
        </h1>
        <p className="mt-1.5 text-sm text-text-secondary">
          Seluruh XP, level, streak, dan badge dihitung langsung dari buku besar aktivitas Anda — tanpa angka palsu.
        </p>
      </header>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
              Total XP
            </span>
            <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-text-primary tabular-nums">
            {levelInfo.totalXp} XP
          </p>
          <div className="mt-3">
            <ProgressBar
              value={levelInfo.progressPercent}
              label={`Level ${levelInfo.level} · ${levelInfo.xpRemaining} XP lagi ke Level ${levelInfo.level + 1}`}
              showValue={false}
            />
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
              Streak Saat Ini
            </span>
            <Flame className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-text-primary tabular-nums">
            {streak.currentStreak} <span className="font-sans text-sm font-normal text-text-secondary">hari</span>
          </p>
          <p className="mt-2 text-xs text-text-secondary">
            Rekor terbaik: <span className="font-semibold text-text-primary tabular-nums">{streak.bestStreak} hari aktif</span>
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
              Badge Terbuka
            </span>
            <Trophy className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-text-primary tabular-nums">
            {unlockedDefs.length}/{achievementDefs.length}
          </p>
          <p className="mt-2 text-xs text-text-secondary">
            {achievedMilestones.length} milestone & {completedPlans.length} plan tuntas
          </p>
        </Card>
      </div>

      {/* XP Chart (Recharts) */}
      <Card className="p-5">
        <h2 className="font-display text-xl font-bold text-text-primary">
          XP 14 Hari Terakhir
        </h2>
        <p className="mt-0.5 text-xs text-text-secondary">
          Berdasarkan catatan ledger <code>xp_events</code>.
        </p>
        <div className="mt-4 h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={xpChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <XAxis dataKey="label" tick={{ fill: '#78716C', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#78716C', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '8px',
                  color: 'var(--color-text-primary)',
                  fontSize: '12px',
                }}
                formatter={(value) => [`+${String(value)} XP`, 'Perolehan']}
                labelFormatter={(label) => `Tanggal ${String(label)}`}
              />
              <Bar dataKey="xp" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Badges */}
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold text-text-primary">Daftar Badge</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[...unlockedDefs, ...lockedDefs].map((def) => {
            const unlockedAt = unlockedMap.get(def.code)
            const isUnlocked = Boolean(unlockedAt)
            return (
              <Card
                key={def.code}
                className={cn(
                  'flex flex-col gap-2.5 p-4',
                  isUnlocked ? 'border-accent/60 bg-accent-soft/30' : 'opacity-80'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full',
                      isUnlocked
                        ? 'bg-accent-soft text-accent-text'
                        : 'bg-surface-raised text-text-secondary'
                    )}
                  >
                    {isUnlocked ? <Award className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                  </div>
                  <Badge tone={isUnlocked ? 'success' : 'neutral'}>
                    {isUnlocked ? 'Terbuka' : 'Terkunci'}
                  </Badge>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">{def.title_id}</h3>
                  <p className="mt-0.5 text-xs text-text-secondary leading-snug">
                    {def.description_id}
                  </p>
                </div>
                {unlockedAt && (
                  <p className="mt-auto text-[11px] text-text-secondary">
                    Diraih: {formatDisplayDate(unlockedAt.slice(0, 10), { shortMonth: true })}
                  </p>
                )}
              </Card>
            )
          })}
        </div>
      </section>

      {/* Completed Milestones & Plans + XP Ledger */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-display text-xl font-bold text-text-primary">
            Milestone & Plan Selesai
          </h2>
          {completedPlans.length === 0 && achievedMilestones.length === 0 ? (
            <p className="mt-3 text-sm text-text-secondary">
              Belum ada milestone atau plan yang diselesaikan.
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2.5">
              {completedPlans.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-bg px-3 py-2 text-sm"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-text-primary">
                    <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                    {p.title}
                  </span>
                  <Badge tone="accent">Plan (+100 XP)</Badge>
                </li>
              ))}
              {achievedMilestones.map(({ planTitle, milestone }) => (
                <li
                  key={milestone.id}
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-bg px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-text-primary">{milestone.title}</p>
                    <p className="truncate text-xs text-text-secondary">{planTitle}</p>
                  </div>
                  <Badge tone="success">Milestone</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-display text-xl font-bold text-text-primary">
            Riwayat XP Terbaru
          </h2>
          {xpEvents.length === 0 ? (
            <p className="mt-3 text-sm text-text-secondary">
              Belum ada catatan XP. Catat aktivitas terhubung ke plan untuk meraih +10 XP pertama.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {xpEvents.slice(0, 10).map((ev) => (
                <li key={ev.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-text-primary">
                      {getXpEventLabel(ev.event_type)}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {formatDisplayDate(ev.activity_date ?? ev.created_at.slice(0, 10), {
                        shortMonth: true,
                      })}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-success-text tabular-nums">
                    +{ev.xp_delta} XP
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
