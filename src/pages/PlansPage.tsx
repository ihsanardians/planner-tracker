import { ArrowRight, Plus, Target } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAppData } from '@/app/providers'
import { CreatePlanModal } from '@/components/plans/CreatePlanModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState, Skeleton } from '@/components/ui/EmptyState'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { formatDisplayDate } from '@/lib/date'
import { getPlanStripeClass, LABELS } from '@/lib/i18n'
import { calculatePlanProgress, isPlanOverdue } from '@/services/progressService'
import type { PlanStatus } from '@/types/database'
import { cn } from '@/lib/utils'

type FilterTab = PlanStatus | 'all'

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'active', label: 'Aktif' },
  { id: 'paused', label: 'Dijeda' },
  { id: 'completed', label: 'Selesai' },
  { id: 'archived', label: 'Diarsipkan' },
  { id: 'all', label: 'Semua' },
]

export function PlansPage() {
  const { plans, loading, error, todayStr, refreshAll } = useAppData()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<FilterTab>('active')
  const [createOpen, setCreateOpen] = useState(false)

  const filteredPlans = useMemo(
    () => (activeTab === 'all' ? plans : plans.filter((p) => p.status === activeTab)),
    [plans, activeTab]
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
            Perencanaan 1–12 Bulan
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-text-primary sm:text-4xl">
            Rencana Saya
          </h1>
          <p className="mt-1.5 text-sm text-text-secondary">
            Kelola goal jangka menengah dan pecah menjadi milestone bulanan yang realistis.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Buat Plan
        </Button>
      </div>

      {/* Horizontal underline tabs */}
      <div role="tablist" aria-label="Filter status plan" className="flex gap-1 overflow-x-auto border-b border-border">
        {FILTER_TABS.map((tab) => {
          const count = tab.id === 'all' ? plans.length : plans.filter((p) => p.status === tab.id).length
          const isSelected = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'relative flex items-center gap-1.5 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer',
                isSelected
                  ? 'text-primary'
                  : 'text-text-secondary hover:bg-surface-raised hover:text-text-primary'
              )}
            >
              <span>{tab.label}</span>
              <span className="text-xs opacity-75 tabular-nums">({count})</span>
              {isSelected && (
                <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-primary" aria-hidden="true" />
              )}
            </button>
          )
        })}
      </div>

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

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:gap-6">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : filteredPlans.length === 0 ? (
        <EmptyState
          icon={<Target className="h-5 w-5" />}
          title={activeTab === 'active' ? 'Belum ada plan aktif' : 'Tidak ada plan pada status ini'}
          description="Buat rencana 1–12 bulan dari awal atau gunakan template statis yang siap disesuaikan."
          action={
            <Button variant="secondary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Buat Plan Pertama
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:gap-6">
          {filteredPlans.map((plan) => {
            const summary = calculatePlanProgress(plan.milestones)
            const overdue = isPlanOverdue(plan, todayStr)
            return (
              <Link key={plan.id} to={`/plans/${plan.id}`} className="group block">
                <Card interactive className={cn('flex h-full flex-col gap-4', getPlanStripeClass(plan.category))}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="neutral">{LABELS.category[plan.category]}</Badge>
                        {plan.status !== 'active' && (
                          <Badge tone={plan.status === 'completed' ? 'success' : 'warning'}>
                            {LABELS.planStatus[plan.status]}
                          </Badge>
                        )}
                        {overdue && <Badge tone="error">Melewati Target</Badge>}
                      </div>
                      <h2 className="mt-2 font-display text-xl font-bold text-text-primary group-hover:text-primary transition-colors">
                        {plan.title}
                      </h2>
                      {plan.description && (
                        <p className="mt-1 line-clamp-2 text-sm text-text-secondary">
                          {plan.description}
                        </p>
                      )}
                    </div>
                    <ArrowRight
                      className="mt-1 h-4 w-4 shrink-0 text-text-secondary transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="mt-auto flex flex-col gap-3">
                    <ProgressBar
                      value={summary.progress}
                      label={
                        summary.countedMilestones > 0
                          ? `Progres plan (${summary.countedMilestones} milestone berbobot sama)`
                          : 'Belum ada milestone aktif'
                      }
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                      <span>
                        {formatDisplayDate(plan.start_date, { shortMonth: true })} –{' '}
                        {formatDisplayDate(plan.end_date, { shortMonth: true })}
                      </span>
                      <span className="tabular-nums">
                        {summary.achievedMilestones}/{summary.countedMilestones} tercapai
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}

      <CreatePlanModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(planId) => navigate(`/plans/${planId}`)}
      />
    </div>
  )
}
