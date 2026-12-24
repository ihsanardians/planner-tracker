import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAppData, useAuth } from '@/app/providers'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { FieldWrapper, Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { useToast } from '@/components/ui/Toast'
import { formatDisplayDate } from '@/lib/date'
import { getPlanStripeClass, LABELS } from '@/lib/i18n'
import {
  metricItemSchema,
  milestoneFormSchema,
  taskItemSchema,
} from '@/lib/validations/schemas'
import {
  createMilestone,
  createMilestoneItem,
  deleteMilestone,
  deleteMilestoneItem,
  updateMilestone,
  updateMilestoneItem,
} from '@/services/milestoneService'
import { changePlanStatus, deletePlan } from '@/services/planService'
import {
  calculateMetricItemPercent,
  calculateMilestoneProgress,
  calculatePlanProgress,
  isMilestoneOverdue,
  isPlanOverdue,
} from '@/services/progressService'
import type {
  MilestoneProgressMode,
  MilestoneStatus,
  MilestoneWithItems,
  PlanStatus,
} from '@/types/database'
import { cn } from '@/lib/utils'

export function PlanDetailPage() {
  const { planId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { plans, todayStr, refreshAll, openQuickActivity } = useAppData()
  const { showToast } = useToast()

  const plan = useMemo(() => plans.find((p) => p.id === planId) ?? null, [plans, planId])

  const [msModalOpen, setMsModalOpen] = useState(false)
  const [editingMs, setEditingMs] = useState<MilestoneWithItems | null>(null)
  const [confirmPlanAction, setConfirmPlanAction] = useState<PlanStatus | 'delete' | null>(null)
  const [confirmDeleteMs, setConfirmDeleteMs] = useState<MilestoneWithItems | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  // Add item inline state per milestone
  const [addingItemFor, setAddingItemFor] = useState<{
    milestoneId: string
    type: 'task' | 'metric'
  } | null>(null)
  const [itemTitle, setItemTitle] = useState('')
  const [itemTarget, setItemTarget] = useState('10')
  const [itemUnit, setItemUnit] = useState('sesi')
  const [itemError, setItemError] = useState<string | null>(null)

  if (!plan) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-5 w-5" />}
        title="Plan tidak ditemukan"
        description="Plan mungkin telah dihapus atau belum dimuat."
        action={
          <Link to="/plans">
            <Button variant="secondary">Kembali ke Rencana Saya</Button>
          </Link>
        }
      />
    )
  }

  const summary = calculatePlanProgress(plan.milestones)
  const planOverdue = isPlanOverdue(plan, todayStr)

  const handlePlanAction = async () => {
    if (!user || !confirmPlanAction) return
    setActionLoading(true)
    try {
      if (confirmPlanAction === 'delete') {
        await deletePlan(user.id, plan.id)
        await refreshAll({ silent: true })
        showToast('Plan berhasil dihapus.', 'success')
        navigate('/plans', { replace: true })
      } else {
        await changePlanStatus(user.id, plan.id, confirmPlanAction)
        await refreshAll({ silent: true, evaluateBadges: true })
        showToast(`Status plan diubah menjadi ${LABELS.planStatus[confirmPlanAction]}.`, 'success')
      }
      setConfirmPlanAction(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui plan.', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteMs = async () => {
    if (!user || !confirmDeleteMs) return
    setActionLoading(true)
    try {
      await deleteMilestone(user.id, confirmDeleteMs.id)
      await refreshAll({ silent: true })
      showToast('Milestone berhasil dihapus.', 'success')
      setConfirmDeleteMs(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus milestone.', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleToggleTask = async (itemId: string, currentlyCompleted: boolean) => {
    if (!user) return
    try {
      await updateMilestoneItem(user.id, itemId, {
        is_completed: !currentlyCompleted,
        completed_at: !currentlyCompleted ? new Date().toISOString() : null,
      })
      await refreshAll({ silent: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui tugas.', 'error')
    }
  }

  const handleUpdateMetricValue = async (itemId: string, nextValue: number) => {
    if (!user || Number.isNaN(nextValue) || nextValue < 0) return
    try {
      await updateMilestoneItem(user.id, itemId, { current_value: nextValue })
      await refreshAll({ silent: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui indikator.', 'error')
    }
  }

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !addingItemFor) return
    setItemError(null)

    if (addingItemFor.type === 'task') {
      const parsed = taskItemSchema.safeParse({ title: itemTitle })
      if (!parsed.success) {
        setItemError(parsed.error.issues[0]?.message ?? 'Judul wajib diisi.')
        return
      }
      try {
        await createMilestoneItem(user.id, {
          milestone_id: addingItemFor.milestoneId,
          item_type: 'task',
          title: parsed.data.title,
        })
        setAddingItemFor(null)
        setItemTitle('')
        await refreshAll({ silent: true })
        showToast('Tugas ditambahkan.', 'success')
      } catch (err) {
        setItemError(err instanceof Error ? err.message : 'Gagal menambah tugas.')
      }
    } else {
      const parsed = metricItemSchema.safeParse({
        title: itemTitle,
        target_value: Number(itemTarget),
        current_value: 0,
        unit: itemUnit,
      })
      if (!parsed.success) {
        setItemError(parsed.error.issues[0]?.message ?? 'Data indikator tidak valid.')
        return
      }
      try {
        await createMilestoneItem(user.id, {
          milestone_id: addingItemFor.milestoneId,
          item_type: 'metric',
          title: parsed.data.title,
          target_value: parsed.data.target_value,
          current_value: 0,
          unit: parsed.data.unit,
        })
        setAddingItemFor(null)
        setItemTitle('')
        await refreshAll({ silent: true })
        showToast('Indikator ditambahkan.', 'success')
      } catch (err) {
        setItemError(err instanceof Error ? err.message : 'Gagal menambah indikator.')
      }
    }
  }

  const handleDeleteItem = async (itemId: string) => {
    if (!user) return
    try {
      await deleteMilestoneItem(user.id, itemId)
      await refreshAll({ silent: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus item.', 'error')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          to="/plans"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-text-secondary hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke Rencana Saya
        </Link>
      </div>

      {/* Plan Summary Header */}
      <Card className={cn('p-6', getPlanStripeClass(plan.category))}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{LABELS.category[plan.category]}</Badge>
              <Badge
                tone={
                  plan.status === 'active'
                    ? 'success'
                    : plan.status === 'completed'
                      ? 'accent'
                      : 'warning'
                }
              >
                {LABELS.planStatus[plan.status]}
              </Badge>
              {planOverdue && <Badge tone="error">Melewati Tanggal Akhir</Badge>}
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold text-text-primary">
              {plan.title}
            </h1>
            {plan.description && (
              <p className="mt-1.5 max-w-2xl text-sm text-text-secondary leading-relaxed">
                {plan.description}
              </p>
            )}
            <p className="mt-3 text-xs text-text-secondary">
              {formatDisplayDate(plan.start_date)} – {formatDisplayDate(plan.end_date)} ({plan.duration_months} bulan)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => openQuickActivity({ defaultPlanId: plan.id })}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Catat Aktivitas
            </Button>
            {plan.status === 'active' && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setConfirmPlanAction('paused')}>
                  <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Jeda
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setConfirmPlanAction('completed')}>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Selesaikan
                </Button>
              </>
            )}
            {plan.status === 'paused' && (
              <Button variant="secondary" size="sm" onClick={() => setConfirmPlanAction('active')}>
                <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Lanjutkan
              </Button>
            )}
            {plan.status !== 'archived' && (
              <Button variant="ghost" size="sm" onClick={() => setConfirmPlanAction('archived')}>
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                Arsipkan
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setConfirmPlanAction('delete')}>
              <Trash2 className="h-3.5 w-3.5 text-error-text" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="mt-5">
          <ProgressBar
            value={summary.progress}
            label={`Progres plan (${summary.countedMilestones} milestone dihitung rata-rata berbobot sama; ${summary.pausedMilestones} dijeda)`}
          />
        </div>

        {plan.status === 'active' && summary.isAllMilestonesCompleted && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-success bg-success-soft px-4 py-3 text-sm text-success-text">
            <span>Semua milestone aktif sudah tercapai. Ingin menandai plan ini sebagai Selesai (+100 XP)?</span>
            <Button variant="secondary" size="sm" onClick={() => setConfirmPlanAction('completed')}>
              Tandai Selesai
            </Button>
          </div>
        )}
      </Card>

      {/* Milestones Section */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-text-primary">Milestone Bulanan</h2>
            <p className="text-sm text-text-secondary">
              Aktivitas harian tidak otomatis mengubah angka progres — perbarui tugas, indikator, atau nilai manual di sini.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditingMs(null)
              setMsModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Milestone
          </Button>
        </div>

        {plan.milestones.length === 0 ? (
          <EmptyState
            icon={<Plus className="h-5 w-5" />}
            title="Belum ada milestone"
            description="Tambahkan milestone bulanan untuk memecah rencana ini menjadi target yang terukur."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {plan.milestones.map((ms) => {
              const breakdown = calculateMilestoneProgress(ms, ms.items)
              const overdue = isMilestoneOverdue(ms, todayStr)
              const tasks = ms.items.filter((i) => i.item_type === 'task')
              const metrics = ms.items.filter((i) => i.item_type === 'metric')

              return (
                <Card key={ms.id} className="p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="neutral">Bulan {ms.period_index}</Badge>
                        <Badge
                          tone={
                            ms.status === 'achieved'
                              ? 'success'
                              : ms.status === 'in_progress'
                                ? 'accent'
                                : ms.status === 'not_achieved'
                                  ? 'error'
                                  : 'neutral'
                          }
                        >
                          {LABELS.milestoneStatus[ms.status]}
                        </Badge>
                        {overdue && <Badge tone="error">Overdue</Badge>}
                        <Badge tone="neutral">{LABELS.progressMode[ms.progress_mode]}</Badge>
                      </div>
                      <h3 className="mt-2 font-display text-xl font-bold text-text-primary">
                        {ms.title}
                      </h3>
                      {ms.description && (
                        <p className="mt-1 text-sm text-text-secondary">{ms.description}</p>
                      )}
                      <p className="mt-1.5 text-xs text-text-secondary">
                        {formatDisplayDate(ms.start_date, { shortMonth: true })} –{' '}
                        {formatDisplayDate(ms.end_date, { shortMonth: true })}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          openQuickActivity({ defaultPlanId: plan.id, defaultMilestoneId: ms.id })
                        }
                      >
                        Catat
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingMs(ms)
                          setMsModalOpen(true)
                        }}
                      >
                        Edit
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteMs(ms)}>
                        <Trash2 className="h-3.5 w-3.5 text-error-text" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  {/* Progress & breakdown */}
                  <div className="mt-4">
                    <ProgressBar
                      value={breakdown.progress}
                      label={
                        breakdown.mode === 'combined'
                          ? `Gabungan (Tugas ${breakdown.weights.task}%, Indikator ${breakdown.weights.metric}%, Manual ${breakdown.weights.manual}%)`
                          : LABELS.progressMode[breakdown.mode]
                      }
                    />
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-text-secondary">
                      <span>
                        Tugas: {breakdown.taskCompleted}/{breakdown.taskTotal}
                        {breakdown.taskProgress !== null ? ` (${Math.round(breakdown.taskProgress)}%)` : ''}
                      </span>
                      <span>
                        Indikator: {breakdown.metricCount}
                        {breakdown.metricProgress !== null ? ` (${Math.round(breakdown.metricProgress)}%)` : ''}
                      </span>
                      {(breakdown.mode === 'manual' || breakdown.weights.manual > 0) && (
                        <span>
                          Manual: {breakdown.manualProgress !== null ? `${Math.round(breakdown.manualProgress)}%` : 'Belum diatur'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Tasks & Metrics lists */}
                  <div className="mt-4 grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-text-primary">Checklist Tugas</h4>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingItemFor({ milestoneId: ms.id, type: 'task' })
                            setItemTitle('')
                            setItemError(null)
                          }}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          + Tugas
                        </button>
                      </div>
                      {tasks.length === 0 ? (
                        <p className="text-xs text-text-secondary">Belum ada tugas.</p>
                      ) : (
                        <ul className="flex flex-col gap-1.5">
                          {tasks.map((task) => (
                            <li
                              key={task.id}
                              className="flex items-start justify-between gap-2 rounded-[8px] border border-border bg-bg px-3 py-2 text-sm"
                            >
                              <label className="flex flex-1 items-start gap-2.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={task.is_completed}
                                  onChange={() => void handleToggleTask(task.id, task.is_completed)}
                                  className="mt-0.5 h-4 w-4 rounded"
                                />
                                <span
                                  className={cn(
                                    'leading-snug',
                                    task.is_completed && 'line-through text-text-secondary'
                                  )}
                                >
                                  {task.title}
                                </span>
                              </label>
                              <button
                                type="button"
                                onClick={() => void handleDeleteItem(task.id)}
                                aria-label={`Hapus tugas ${task.title}`}
                                className="text-text-secondary hover:text-error-text cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-text-primary">Indikator Numerik</h4>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingItemFor({ milestoneId: ms.id, type: 'metric' })
                            setItemTitle('')
                            setItemTarget('10')
                            setItemUnit('sesi')
                            setItemError(null)
                          }}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          + Indikator
                        </button>
                      </div>
                      {metrics.length === 0 ? (
                        <p className="text-xs text-text-secondary">Belum ada indikator numerik.</p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {metrics.map((metric) => {
                            const pct = calculateMetricItemPercent(metric)
                            return (
                              <li
                                key={metric.id}
                                className="rounded-[8px] border border-border bg-bg p-3 text-sm"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-semibold text-text-primary">{metric.title}</span>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteItem(metric.id)}
                                    aria-label={`Hapus indikator ${metric.title}`}
                                    className="text-text-secondary hover:text-error-text cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <div className="mt-2 flex items-center gap-2">
                                  <Input
                                    type="number"
                                    min={0}
                                    step="any"
                                    defaultValue={metric.current_value ?? 0}
                                    aria-label={`Nilai saat ini untuk ${metric.title}`}
                                    onBlur={(e) => {
                                      const val = Number(e.target.value)
                                      if (val !== (metric.current_value ?? 0)) {
                                        void handleUpdateMetricValue(metric.id, val)
                                      }
                                    }}
                                    className="h-8 w-24 text-sm"
                                  />
                                  <span className="text-xs text-text-secondary tabular-nums">
                                    / {metric.target_value} {metric.unit} ({pct !== null ? `${Math.round(pct)}%` : '-'})
                                  </span>
                                </div>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Inline add task/metric form */}
                  {addingItemFor?.milestoneId === ms.id && (
                    <form
                      onSubmit={handleAddItem}
                      className="mt-4 rounded-[8px] border border-border bg-surface-raised p-3"
                    >
                      <p className="mb-2 text-xs font-semibold text-text-primary">
                        Tambah {addingItemFor.type === 'task' ? 'Tugas Baru' : 'Indikator Baru'}
                      </p>
                      {itemError && (
                        <p className="mb-2 text-xs text-error-text" role="alert">
                          {itemError}
                        </p>
                      )}
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          placeholder={
                            addingItemFor.type === 'task'
                              ? 'Judul tugas...'
                              : 'Nama indikator (mis: Sesi latihan)...'
                          }
                          value={itemTitle}
                          onChange={(e) => setItemTitle(e.target.value)}
                          className="h-9 text-sm flex-1"
                          autoFocus
                        />
                        {addingItemFor.type === 'metric' && (
                          <>
                            <Input
                              type="number"
                              min={0.1}
                              step="any"
                              placeholder="Target"
                              value={itemTarget}
                              onChange={(e) => setItemTarget(e.target.value)}
                              className="h-9 w-24 text-sm"
                            />
                            <Input
                              placeholder="Satuan"
                              value={itemUnit}
                              onChange={(e) => setItemUnit(e.target.value)}
                              className="h-9 w-24 text-sm"
                            />
                          </>
                        )}
                        <div className="flex gap-1.5">
                          <Button type="submit" variant="primary" size="sm">
                            Simpan
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setAddingItemFor(null)}
                          >
                            Batal
                          </Button>
                        </div>
                      </div>
                    </form>
                  )}
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <MilestoneFormModal
        open={msModalOpen}
        onClose={() => setMsModalOpen(false)}
        planId={plan.id}
        planStartDate={plan.start_date}
        planEndDate={plan.end_date}
        nextPeriodIndex={plan.milestones.length + 1}
        editing={editingMs}
      />

      <ConfirmDialog
        open={confirmPlanAction !== null}
        title={
          confirmPlanAction === 'delete'
            ? 'Hapus plan ini?'
            : confirmPlanAction === 'archived'
              ? 'Arsipkan plan ini?'
              : confirmPlanAction === 'completed'
                ? 'Tandai plan selesai?'
                : 'Ubah status plan?'
        }
        description={
          confirmPlanAction === 'delete'
            ? 'Semua milestone dan item di dalamnya akan dihapus permanen. Aktivitas historis tetap tersimpan tanpa tautan plan.'
            : confirmPlanAction === 'completed'
              ? 'Plan akan ditandai selesai. Penyelesaian pertama kali memberikan +100 XP.'
              : 'Anda dapat mengaktifkan kembali plan ini kapan saja.'
        }
        destructive={confirmPlanAction === 'delete'}
        confirmLabel={confirmPlanAction === 'delete' ? 'Hapus Permanen' : 'Ya, Lanjutkan'}
        loading={actionLoading}
        onConfirm={() => void handlePlanAction()}
        onCancel={() => setConfirmPlanAction(null)}
      />

      <ConfirmDialog
        open={confirmDeleteMs !== null}
        title="Hapus milestone ini?"
        description={`Milestone "${confirmDeleteMs?.title ?? ''}" beserta seluruh tugas/indikatornya akan dihapus.`}
        destructive
        confirmLabel="Hapus"
        loading={actionLoading}
        onConfirm={() => void handleDeleteMs()}
        onCancel={() => setConfirmDeleteMs(null)}
      />
    </div>
  )
}

function MilestoneFormModal({
  open,
  onClose,
  planId,
  planStartDate,
  planEndDate,
  nextPeriodIndex,
  editing,
}: {
  open: boolean
  onClose: () => void
  planId: string
  planStartDate: string
  planEndDate: string
  nextPeriodIndex: number
  editing: MilestoneWithItems | null
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Milestone' : 'Tambah Milestone'}
      size="md"
    >
      {open && (
        <MilestoneFormInner
          key={editing?.id ?? `new-${nextPeriodIndex}`}
          onClose={onClose}
          planId={planId}
          planStartDate={planStartDate}
          planEndDate={planEndDate}
          nextPeriodIndex={nextPeriodIndex}
          editing={editing}
        />
      )}
    </Modal>
  )
}

function MilestoneFormInner({
  onClose,
  planId,
  planStartDate,
  planEndDate,
  nextPeriodIndex,
  editing,
}: {
  onClose: () => void
  planId: string
  planStartDate: string
  planEndDate: string
  nextPeriodIndex: number
  editing: MilestoneWithItems | null
}) {
  const { user } = useAuth()
  const { refreshAll } = useAppData()
  const { showToast } = useToast()

  const [title, setTitle] = useState(editing?.title ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [startDate, setStartDate] = useState(editing?.start_date ?? planStartDate)
  const [endDate, setEndDate] = useState(editing?.end_date ?? planEndDate)
  const [mode, setMode] = useState<MilestoneProgressMode>(editing?.progress_mode ?? 'task')
  const [manualProgress, setManualProgress] = useState(String(editing?.manual_progress ?? 0))
  const [taskWeight, setTaskWeight] = useState(String(editing?.task_weight ?? 50))
  const [metricWeight, setMetricWeight] = useState(String(editing?.metric_weight ?? 50))
  const [manualWeight, setManualWeight] = useState(String(editing?.manual_weight ?? 0))
  const [status, setStatus] = useState<MilestoneStatus>(editing?.status ?? 'upcoming')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || saving) return
    setError(null)

    const parsed = milestoneFormSchema.safeParse({
      title,
      description,
      start_date: startDate,
      end_date: endDate,
      progress_mode: mode,
      manual_progress: mode === 'manual' || mode === 'combined' ? Number(manualProgress) : null,
      task_weight: mode === 'combined' ? Number(taskWeight) : null,
      metric_weight: mode === 'combined' ? Number(metricWeight) : null,
      manual_weight: mode === 'combined' ? Number(manualWeight) : null,
      status,
    })

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Periksa kembali isian milestone.')
      return
    }

    setSaving(true)
    try {
      if (editing) {
        await updateMilestone(user.id, editing.id, {
          ...parsed.data,
          description: parsed.data.description || null,
        })
        showToast('Milestone diperbarui.', 'success')
      } else {
        await createMilestone(user.id, {
          plan_id: planId,
          period_index: nextPeriodIndex,
          ...parsed.data,
          description: parsed.data.description || null,
        })
        showToast('Milestone baru ditambahkan.', 'success')
      }
      await refreshAll({ silent: true })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan milestone.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && (
          <div role="alert" className="rounded-[8px] border border-error bg-error-soft px-3 py-2 text-sm text-error-text">
            {error}
          </div>
        )}

        <FieldWrapper label="Judul Milestone" htmlFor="ms-title" required>
          <Input id="ms-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </FieldWrapper>

        <FieldWrapper label="Deskripsi / Target Hasil" htmlFor="ms-desc">
          <Textarea id="ms-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </FieldWrapper>

        <div className="grid gap-3 sm:grid-cols-2">
          <FieldWrapper label="Mulai" htmlFor="ms-start" required>
            <Input id="ms-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </FieldWrapper>
          <FieldWrapper label="Selesai" htmlFor="ms-end" required>
            <Input id="ms-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </FieldWrapper>
        </div>

        {(startDate < planStartDate || endDate > planEndDate) && (
          <p className="rounded-[8px] border border-warning bg-warning-soft px-3 py-2 text-xs text-warning-text">
            Perhatian: tanggal milestone berada di luar rentang plan ({planStartDate} s/d {planEndDate}).
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <FieldWrapper label="Mode Progres" htmlFor="ms-mode">
            <Select id="ms-mode" value={mode} onChange={(e) => setMode(e.target.value as MilestoneProgressMode)}>
              {(['task', 'metric', 'manual', 'combined'] as const).map((m) => (
                <option key={m} value={m}>
                  {LABELS.progressMode[m]}
                </option>
              ))}
            </Select>
          </FieldWrapper>
          <FieldWrapper label="Status" htmlFor="ms-status">
            <Select id="ms-status" value={status} onChange={(e) => setStatus(e.target.value as MilestoneStatus)}>
              {(['upcoming', 'in_progress', 'achieved', 'partially_achieved', 'not_achieved', 'paused'] as const).map(
                (s) => (
                  <option key={s} value={s}>
                    {LABELS.milestoneStatus[s]}
                  </option>
                )
              )}
            </Select>
          </FieldWrapper>
        </div>

        {(mode === 'manual' || mode === 'combined') && (
          <FieldWrapper label="Progres Manual (0–100%)" htmlFor="ms-manual">
            <Input
              id="ms-manual"
              type="number"
              min={0}
              max={100}
              value={manualProgress}
              onChange={(e) => setManualProgress(e.target.value)}
            />
          </FieldWrapper>
        )}

        {mode === 'combined' && (
          <div className="rounded-[8px] border border-border bg-bg p-3">
            <p className="mb-2 text-xs font-semibold text-text-primary">
              Bobot Gabungan (total wajib 100%, minimal 2 sumber &gt; 0%)
            </p>
            <div className="grid grid-cols-3 gap-2">
              <FieldWrapper label="Tugas %" htmlFor="ms-wt">
                <Input id="ms-wt" type="number" min={0} max={100} value={taskWeight} onChange={(e) => setTaskWeight(e.target.value)} className="h-9 text-sm" />
              </FieldWrapper>
              <FieldWrapper label="Indikator %" htmlFor="ms-wm">
                <Input id="ms-wm" type="number" min={0} max={100} value={metricWeight} onChange={(e) => setMetricWeight(e.target.value)} className="h-9 text-sm" />
              </FieldWrapper>
              <FieldWrapper label="Manual %" htmlFor="ms-wa">
                <Input id="ms-wa" type="number" min={0} max={100} value={manualWeight} onChange={(e) => setManualWeight(e.target.value)} className="h-9 text-sm" />
              </FieldWrapper>
            </div>
          </div>
        )}

        <div className="mt-2 flex justify-end gap-2 border-t border-border pt-4">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Simpan Milestone
          </Button>
        </div>
      </form>
  )
}
