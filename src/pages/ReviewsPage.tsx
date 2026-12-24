import { ClipboardCheck, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useAppData, useAuth } from '@/app/providers'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { FieldWrapper, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { formatDisplayDate, getWeekBounds } from '@/lib/date'
import { LABELS } from '@/lib/i18n'
import { finalReviewSchema, weeklyReviewSchema } from '@/lib/validations/schemas'
import {
  createFinalReview,
  createWeeklyReview,
  deleteReview,
} from '@/services/reviewService'
import type { FinalReviewOutcome, Review, WeeklyReviewStatus } from '@/types/database'
import { cn } from '@/lib/utils'

export function ReviewsPage() {
  const { user } = useAuth()
  const { plans, reviews, todayStr, refreshAll } = useAppData()
  const { showToast } = useToast()

  const [tab, setTab] = useState<'weekly' | 'final'>('weekly')
  const [modalOpen, setModalOpen] = useState(false)
  const [deleting, setDeleting] = useState<Review | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const planLookup = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans])
  const milestoneLookup = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of plans) {
      for (const m of p.milestones) map.set(m.id, m.title)
    }
    return map
  }, [plans])

  const filteredReviews = useMemo(
    () => reviews.filter((r) => r.review_type === tab),
    [reviews, tab]
  )

  const handleDelete = async () => {
    if (!user || !deleting) return
    setDeleteLoading(true)
    try {
      await deleteReview(user.id, deleting.id)
      await refreshAll({ silent: true })
      showToast('Review dihapus.', 'success')
      setDeleting(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus review.', 'error')
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
            Refleksi Terstruktur
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-text-primary sm:text-4xl">
            Evaluasi
          </h1>
          <p className="mt-1.5 text-sm text-text-secondary">
            Evaluasi mingguan bersifat kualitatif dan tidak mengubah angka progres secara otomatis. Final review memperbarui status milestone.
          </p>
        </div>
        <Button variant="primary" onClick={() => setModalOpen(true)} disabled={plans.length === 0}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {tab === 'weekly' ? 'Buat Weekly Review' : 'Buat Final Review'}
        </Button>
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label="Jenis evaluasi" className="flex gap-1 border-b border-border">
        {([
          { id: 'weekly', label: 'Weekly Review' },
          { id: 'final', label: 'Final Milestone Review' },
        ] as const).map((t) => {
          const isSelected = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setTab(t.id)}
              className={cn(
                'relative px-4 py-2.5 text-sm font-semibold cursor-pointer transition-colors',
                isSelected ? 'text-primary' : 'text-text-secondary hover:bg-surface-raised hover:text-text-primary'
              )}
            >
              {t.label}
              {isSelected && <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-primary" />}
            </button>
          )
        })}
      </div>

      {filteredReviews.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-5 w-5" />}
          title={tab === 'weekly' ? 'Belum ada weekly review' : 'Belum ada final review'}
          description={
            plans.length === 0
              ? 'Buat plan terlebih dahulu agar dapat melakukan evaluasi berkala.'
              : 'Setiap review tersimpan sebagai riwayat historis dan tidak menimpa review sebelumnya.'
          }
          action={
            plans.length > 0 ? (
              <Button variant="secondary" onClick={() => setModalOpen(true)}>
                Tulis Evaluasi Pertama
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {filteredReviews.map((rev) => {
            const plan = planLookup.get(rev.plan_id)
            const msTitle = rev.milestone_id ? milestoneLookup.get(rev.milestone_id) : null
            return (
              <Card key={rev.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {rev.review_type === 'weekly' && rev.status && (
                        <Badge
                          tone={
                            rev.status === 'on_track'
                              ? 'success'
                              : rev.status === 'at_risk'
                                ? 'warning'
                                : rev.status === 'behind'
                                  ? 'error'
                                  : 'neutral'
                          }
                        >
                          {LABELS.weeklyStatus[rev.status]}
                        </Badge>
                      )}
                      {rev.review_type === 'final' && rev.outcome && (
                        <Badge
                          tone={
                            rev.outcome === 'achieved'
                              ? 'success'
                              : rev.outcome === 'partially_achieved'
                                ? 'warning'
                                : 'error'
                          }
                        >
                          {LABELS.finalOutcome[rev.outcome]}
                        </Badge>
                      )}
                      <span className="text-xs text-text-secondary">
                        {formatDisplayDate(rev.review_date)}
                      </span>
                      {rev.week_start && rev.week_end && (
                        <span className="text-xs text-text-secondary">
                          (Periode: {formatDisplayDate(rev.week_start, { shortMonth: true })} –{' '}
                          {formatDisplayDate(rev.week_end, { shortMonth: true })})
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 font-display text-xl font-bold text-text-primary">
                      {plan?.title ?? 'Plan'}
                    </h2>
                    {msTitle && <p className="text-xs text-text-secondary">Milestone: {msTitle}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleting(rev)}
                    aria-label="Hapus review"
                    className="p-1.5 text-text-secondary hover:text-error-text cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
                  {rev.what_went_well && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                        Berjalan Baik
                      </p>
                      <p className="mt-1 text-text-primary whitespace-pre-line">{rev.what_went_well}</p>
                    </div>
                  )}
                  {rev.result_achieved && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                        Hasil Tercapai
                      </p>
                      <p className="mt-1 text-text-primary whitespace-pre-line">{rev.result_achieved}</p>
                    </div>
                  )}
                  {rev.what_went_wrong && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                        Kurang Optimal
                      </p>
                      <p className="mt-1 text-text-primary whitespace-pre-line">{rev.what_went_wrong}</p>
                    </div>
                  )}
                  {rev.not_achieved && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                        Belum Tercapai
                      </p>
                      <p className="mt-1 text-text-primary whitespace-pre-line">{rev.not_achieved}</p>
                    </div>
                  )}
                  {rev.blockers && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                        Kendala / Blocker
                      </p>
                      <p className="mt-1 text-text-primary whitespace-pre-line">{rev.blockers}</p>
                    </div>
                  )}
                  {rev.lessons_learned && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                        Pelajaran Utama
                      </p>
                      <p className="mt-1 text-text-primary whitespace-pre-line">{rev.lessons_learned}</p>
                    </div>
                  )}
                  {rev.next_actions && (
                    <div className="sm:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                        Langkah Berikutnya
                      </p>
                      <p className="mt-1 text-text-primary whitespace-pre-line">{rev.next_actions}</p>
                    </div>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <ReviewFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        type={tab}
        todayStr={todayStr}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Hapus evaluasi ini?"
        description="Catatan evaluasi akan dihapus permanen dari riwayat."
        destructive
        confirmLabel="Hapus"
        loading={deleteLoading}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}

function ReviewFormModal({
  open,
  onClose,
  type,
  todayStr,
}: {
  open: boolean
  onClose: () => void
  type: 'weekly' | 'final'
  todayStr: string
}) {
  const { user } = useAuth()
  const { plans, refreshAll } = useAppData()
  const { showToast } = useToast()

  const week = getWeekBounds(todayStr)
  const [planId, setPlanId] = useState(plans[0]?.id ?? '')
  const [milestoneId, setMilestoneId] = useState('')
  const [status, setStatus] = useState<WeeklyReviewStatus>('on_track')
  const [outcome, setOutcome] = useState<FinalReviewOutcome>('achieved')
  const [whatWentWell, setWhatWentWell] = useState('')
  const [whatWentWrong, setWhatWentWrong] = useState('')
  const [resultAchieved, setResultAchieved] = useState('')
  const [notAchieved, setNotAchieved] = useState('')
  const [blockers, setBlockers] = useState('')
  const [lessons, setLessons] = useState('')
  const [nextActions, setNextActions] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedPlan = plans.find((p) => p.id === (planId || plans[0]?.id))
  const effectivePlanId = selectedPlan?.id ?? ''
  const milestones = selectedPlan?.milestones ?? []

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || saving) return
    setError(null)

    if (type === 'weekly') {
      const parsed = weeklyReviewSchema.safeParse({
        plan_id: effectivePlanId,
        milestone_id: milestoneId || null,
        review_date: todayStr,
        week_start: week.week_start,
        week_end: week.week_end,
        status,
        what_went_well: whatWentWell,
        what_went_wrong: whatWentWrong,
        blockers,
        next_actions: nextActions,
      })
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Periksa kembali isian.')
        return
      }
      setSaving(true)
      try {
        await createWeeklyReview(user.id, parsed.data)
        await refreshAll({ silent: true })
        showToast('Weekly review tersimpan.', 'success')
        onClose()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menyimpan review.')
      } finally {
        setSaving(false)
      }
    } else {
      const parsed = finalReviewSchema.safeParse({
        plan_id: effectivePlanId,
        milestone_id: milestoneId,
        review_date: todayStr,
        outcome,
        result_achieved: resultAchieved,
        not_achieved: notAchieved,
        blockers,
        lessons_learned: lessons,
        next_actions: nextActions,
      })
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Periksa kembali isian.')
        return
      }
      setSaving(true)
      try {
        await createFinalReview(user.id, parsed.data)
        await refreshAll({ silent: true })
        showToast('Final review tersimpan & status milestone diperbarui.', 'success')
        onClose()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menyimpan final review.')
      } finally {
        setSaving(false)
      }
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={type === 'weekly' ? 'Buat Weekly Review' : 'Buat Final Milestone Review'}
      description={
        type === 'weekly'
          ? `Periode minggu ini: ${formatDisplayDate(week.week_start, { shortMonth: true })} – ${formatDisplayDate(week.week_end, { shortMonth: true })}`
          : 'Outcome akan memperbarui status milestone. Status Tercapai pertama kali memberi +50 XP.'
      }
      size="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && (
          <div role="alert" className="rounded-[8px] border border-error bg-error-soft px-3 py-2 text-sm text-error-text">
            {error}
          </div>
        )}

        <FieldWrapper label="Plan" htmlFor="rev-plan" required>
          <Select
            id="rev-plan"
            value={effectivePlanId}
            onChange={(e) => {
              setPlanId(e.target.value)
              setMilestoneId('')
            }}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
        </FieldWrapper>

        <FieldWrapper label="Milestone" htmlFor="rev-ms" required={type === 'final'}>
          <Select id="rev-ms" value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
            <option value="">{type === 'final' ? 'Pilih milestone...' : 'Opsional (semua milestone)'}</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                Bulan {m.period_index}: {m.title}
              </option>
            ))}
          </Select>
        </FieldWrapper>

        {type === 'weekly' ? (
          <>
            <FieldWrapper label="Status Kualitatif" htmlFor="rev-status" required>
              <Select id="rev-status" value={status} onChange={(e) => setStatus(e.target.value as WeeklyReviewStatus)}>
                {(['on_track', 'at_risk', 'behind', 'paused'] as const).map((s) => (
                  <option key={s} value={s}>
                    {LABELS.weeklyStatus[s]}
                  </option>
                ))}
              </Select>
            </FieldWrapper>
            <FieldWrapper label="Apa yang berjalan baik?" htmlFor="rev-well" required>
              <Textarea id="rev-well" value={whatWentWell} onChange={(e) => setWhatWentWell(e.target.value)} />
            </FieldWrapper>
            <FieldWrapper label="Apa yang kurang optimal?" htmlFor="rev-wrong">
              <Textarea id="rev-wrong" value={whatWentWrong} onChange={(e) => setWhatWentWrong(e.target.value)} />
            </FieldWrapper>
          </>
        ) : (
          <>
            <FieldWrapper label="Outcome Milestone" htmlFor="rev-outcome" required>
              <Select id="rev-outcome" value={outcome} onChange={(e) => setOutcome(e.target.value as FinalReviewOutcome)}>
                {(['achieved', 'partially_achieved', 'not_achieved'] as const).map((o) => (
                  <option key={o} value={o}>
                    {LABELS.finalOutcome[o]}
                  </option>
                ))}
              </Select>
            </FieldWrapper>
            <FieldWrapper label="Hasil yang dicapai" htmlFor="rev-achieved" required>
              <Textarea id="rev-achieved" value={resultAchieved} onChange={(e) => setResultAchieved(e.target.value)} />
            </FieldWrapper>
            <FieldWrapper label="Yang belum tercapai" htmlFor="rev-not">
              <Textarea id="rev-not" value={notAchieved} onChange={(e) => setNotAchieved(e.target.value)} />
            </FieldWrapper>
            <FieldWrapper label="Pelajaran utama" htmlFor="rev-lessons">
              <Textarea id="rev-lessons" value={lessons} onChange={(e) => setLessons(e.target.value)} />
            </FieldWrapper>
          </>
        )}

        <FieldWrapper label="Kendala / Blocker" htmlFor="rev-blockers">
          <Textarea id="rev-blockers" value={blockers} onChange={(e) => setBlockers(e.target.value)} />
        </FieldWrapper>

        <FieldWrapper label="Langkah Berikutnya" htmlFor="rev-next" required={type === 'weekly'}>
          <Textarea id="rev-next" value={nextActions} onChange={(e) => setNextActions(e.target.value)} />
        </FieldWrapper>

        <div className="mt-2 flex justify-end gap-2 border-t border-border pt-4">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Simpan Evaluasi
          </Button>
        </div>
      </form>
    </Modal>
  )
}
