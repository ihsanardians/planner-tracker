import { ChevronDown, Flame, Info } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useAppData, useAuth } from '@/app/providers'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { FieldWrapper, Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { buildActivitySchema } from '@/lib/validations/schemas'
import { createActivity, updateActivity } from '@/services/activityService'
import { isPlanEligibleOnDate } from '@/services/streakService'
import type { Activity } from '@/types/database'

export function QuickActivityModal() {
  const { quickActivityState, closeQuickActivity, todayStr } = useAppData()
  const editing = quickActivityState.editingActivity

  const formKey = [
    quickActivityState.open ? 'open' : 'closed',
    editing?.id ?? 'new',
    quickActivityState.defaultPlanId ?? '',
    quickActivityState.defaultMilestoneId ?? '',
    quickActivityState.defaultDate ?? todayStr,
  ].join('|')

  return (
    <Modal
      open={quickActivityState.open}
      onClose={closeQuickActivity}
      title={editing ? 'Edit Aktivitas' : 'Quick Activity'}
      description="Catat pekerjaan hari ini tanpa perlu berpindah halaman."
      size="md"
    >
      {quickActivityState.open && (
        <QuickActivityForm
          key={formKey}
          editing={editing}
          defaultPlanId={quickActivityState.defaultPlanId}
          defaultMilestoneId={quickActivityState.defaultMilestoneId}
          defaultDate={quickActivityState.defaultDate}
          onClose={closeQuickActivity}
        />
      )}
    </Modal>
  )
}

function QuickActivityForm({
  editing,
  defaultPlanId,
  defaultMilestoneId,
  defaultDate,
  onClose,
}: {
  editing: Activity | null
  defaultPlanId: string | null
  defaultMilestoneId: string | null
  defaultDate: string | null
  onClose: () => void
}) {
  const { user } = useAuth()
  const { plans, todayStr, refreshAll } = useAppData()
  const { showToast } = useToast()

  const [activityDate, setActivityDate] = useState(editing?.activity_date ?? defaultDate ?? todayStr)
  const [title, setTitle] = useState(editing?.title ?? '')
  const [result, setResult] = useState(editing?.result ?? '')
  const [planId, setPlanId] = useState(editing?.plan_id ?? defaultPlanId ?? '')
  const [milestoneId, setMilestoneId] = useState(editing?.milestone_id ?? defaultMilestoneId ?? '')
  const [durationMinutes, setDurationMinutes] = useState(
    editing && editing.duration_minutes !== null ? String(editing.duration_minutes) : ''
  )
  const [note, setNote] = useState(editing?.note ?? '')
  const [showOptional, setShowOptional] = useState(
    Boolean(editing && (editing.duration_minutes !== null || editing.note))
  )
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const selectablePlans = useMemo(
    () => plans.filter((p) => p.status !== 'archived' || p.id === planId),
    [plans, planId]
  )

  const selectedPlan = useMemo(
    () => selectablePlans.find((p) => p.id === planId) ?? null,
    [selectablePlans, planId]
  )

  const availableMilestones = useMemo(
    () => selectedPlan?.milestones.filter((m) => m.status !== 'paused' || m.id === milestoneId) ?? [],
    [selectedPlan, milestoneId]
  )

  const isBackdated = Boolean(activityDate && activityDate < todayStr)
  const willCountForStreak = useMemo(() => {
    if (!selectedPlan || !activityDate) return false
    return isPlanEligibleOnDate(selectedPlan, activityDate)
  }, [selectedPlan, activityDate])

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId)
    if (!nextPlanId) {
      setMilestoneId('')
    } else {
      const nextPlan = selectablePlans.find((p) => p.id === nextPlanId)
      if (!nextPlan?.milestones.some((m) => m.id === milestoneId)) {
        setMilestoneId('')
      }
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || submitting) return

    setFieldErrors({})
    setFormError(null)

    const parsedDuration =
      durationMinutes.trim() === '' ? null : Number(durationMinutes.trim())

    const schema = buildActivitySchema(todayStr)
    const validation = schema.safeParse({
      activity_date: activityDate,
      title,
      result,
      plan_id: planId || null,
      milestone_id: planId && milestoneId ? milestoneId : null,
      duration_minutes:
        parsedDuration !== null && Number.isNaN(parsedDuration) ? -1 : parsedDuration,
      note: note.trim() || null,
    })

    if (!validation.success) {
      const errors: Record<string, string> = {}
      for (const issue of validation.error.issues) {
        const key = String(issue.path[0] ?? 'form')
        if (!errors[key]) errors[key] = issue.message
      }
      setFieldErrors(errors)
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        activity_date: validation.data.activity_date,
        title: validation.data.title,
        result: validation.data.result,
        plan_id: validation.data.plan_id ?? null,
        milestone_id: validation.data.milestone_id ?? null,
        duration_minutes: validation.data.duration_minutes ?? null,
        note: validation.data.note ?? null,
      }

      if (editing) {
        await updateActivity(user.id, editing.id, payload)
        showToast('Aktivitas berhasil diperbarui.', 'success')
      } else {
        await createActivity(user.id, payload)
        showToast(
          willCountForStreak
            ? 'Aktivitas tersimpan dan dihitung untuk streak.'
            : 'Aktivitas umum berhasil disimpan.',
          'success'
        )
      }

      onClose()
      await refreshAll({ silent: true, evaluateBadges: true })
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan aktivitas. Input Anda tetap dipertahankan.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      {formError && (
        <div
          role="alert"
          className="rounded-[8px] border border-error bg-error-soft px-3 py-2 text-sm text-error-text"
        >
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {willCountForStreak ? (
          <Badge tone="success">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            Dihitung untuk streak (+10 XP maks 1×/hari)
          </Badge>
        ) : (
          <Badge tone="neutral">
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
            {selectedPlan
              ? 'Tanggal di luar rentang / status plan tidak eligible'
              : 'Aktivitas umum — tidak dihitung untuk streak'}
          </Badge>
        )}
        {isBackdated && <Badge tone="warning">Dicatat terlambat</Badge>}
      </div>

      <FieldWrapper
        label="Tanggal Aktivitas"
        htmlFor="qa-date"
        required
        error={fieldErrors.activity_date}
      >
        <Input
          id="qa-date"
          type="date"
          max={todayStr}
          value={activityDate}
          onChange={(e) => setActivityDate(e.target.value)}
          hasError={Boolean(fieldErrors.activity_date)}
        />
      </FieldWrapper>

      <FieldWrapper
        label="Judul Aktivitas"
        htmlFor="qa-title"
        required
        error={fieldErrors.title}
      >
        <Input
          id="qa-title"
          placeholder="Contoh: Latihan listening podcast 20 menit"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          hasError={Boolean(fieldErrors.title)}
          autoFocus={!editing}
        />
      </FieldWrapper>

      <FieldWrapper
        label="Hasil yang Dikerjakan"
        htmlFor="qa-result"
        required
        error={fieldErrors.result}
      >
        <Textarea
          id="qa-result"
          placeholder="Apa hasil konkret yang sudah selesai?"
          value={result}
          onChange={(e) => setResult(e.target.value)}
          hasError={Boolean(fieldErrors.result)}
        />
      </FieldWrapper>

      <FieldWrapper
        label="Plan Terkait"
        htmlFor="qa-plan"
        hint="Pilih plan aktif agar aktivitas memenuhi syarat streak. Kosongkan untuk jurnal umum."
        error={fieldErrors.plan_id}
      >
        <Select
          id="qa-plan"
          value={planId}
          onChange={(e) => handlePlanChange(e.target.value)}
        >
          <option value="">Aktivitas umum (tanpa plan)</option>
          {selectablePlans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.title}
              {plan.status !== 'active' ? ` (${plan.status})` : ''}
            </option>
          ))}
        </Select>
      </FieldWrapper>

      {selectedPlan && (
        <FieldWrapper
          label="Milestone Terkait (opsional)"
          htmlFor="qa-milestone"
          error={fieldErrors.milestone_id}
        >
          <Select
            id="qa-milestone"
            value={milestoneId}
            onChange={(e) => setMilestoneId(e.target.value)}
          >
            <option value="">Tidak dihubungkan ke milestone tertentu</option>
            {availableMilestones.map((ms) => (
              <option key={ms.id} value={ms.id}>
                Bulan {ms.period_index}: {ms.title}
              </option>
            ))}
          </Select>
        </FieldWrapper>
      )}

      <button
        type="button"
        onClick={() => setShowOptional((v) => !v)}
        aria-expanded={showOptional}
        className="es-press flex items-center justify-between rounded-[10px] border border-border bg-bg px-3.5 py-2.5 text-sm font-semibold text-text-secondary hover:bg-surface hover:text-text-primary cursor-pointer"
      >
        <span>Detail opsional (durasi & catatan)</span>
        <ChevronDown
          className={`h-4 w-4 transition-transform duration-350 ${showOptional ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <div className="es-accordion" data-open={showOptional ? 'true' : 'false'}>
        <div>
          <div className="grid gap-4 pt-1 sm:grid-cols-[180px_1fr]">
            <FieldWrapper
              label="Durasi (menit)"
              htmlFor="qa-duration"
              error={fieldErrors.duration_minutes}
            >
              <Input
                id="qa-duration"
                type="number"
                min={0}
                max={1440}
                inputMode="numeric"
                placeholder="30"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                hasError={Boolean(fieldErrors.duration_minutes)}
              />
            </FieldWrapper>
            <FieldWrapper label="Catatan" htmlFor="qa-note" error={fieldErrors.note}>
              <Input
                id="qa-note"
                placeholder="Insight atau hal yang perlu diingat"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </FieldWrapper>
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onClose} disabled={submitting}>
          Batal
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {editing ? 'Simpan Perubahan' : 'Simpan Aktivitas'}
        </Button>
      </div>
    </form>
  )
}
