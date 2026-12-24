import { Layers, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useAppData, useAuth } from '@/app/providers'
import { Button } from '@/components/ui/Button'
import { FieldWrapper, Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { calculatePlanEndDate, formatDisplayDate, generateMonthlyPeriods } from '@/lib/date'
import { LABELS } from '@/lib/i18n'
import { planFormSchema } from '@/lib/validations/schemas'
import { createPlanWithMilestones, type CreateMilestoneSeed } from '@/services/planService'
import { PLAN_TEMPLATES, type PlanTemplate } from '@/templates/planTemplates'
import { PLAN_CATEGORIES, type PlanCategory } from '@/types/database'
import { cn } from '@/lib/utils'

interface CreatePlanModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (planId: string) => void
}

type CreationMode = 'scratch' | 'template'

interface EditableMilestoneDraft {
  period_index: number
  title: string
  description: string
  start_date: string
  end_date: string
  progress_mode: CreateMilestoneSeed['progress_mode']
  task_weight?: number | null
  metric_weight?: number | null
  manual_weight?: number | null
  items?: CreateMilestoneSeed['items']
}

function buildDrafts(
  startDate: string,
  durationMonths: number,
  template: PlanTemplate | null
): EditableMilestoneDraft[] {
  const periods = generateMonthlyPeriods(startDate, durationMonths)
  return periods.map((p, idx) => {
    const tplMs = template?.milestones[idx]
    return {
      period_index: p.period_index,
      title: tplMs?.title ?? `Milestone Bulan ${p.period_index}`,
      description: tplMs?.description ?? '',
      start_date: p.start_date,
      end_date: p.end_date,
      progress_mode: tplMs?.progress_mode ?? 'task',
      task_weight: tplMs?.task_weight ?? null,
      metric_weight: tplMs?.metric_weight ?? null,
      manual_weight: tplMs?.manual_weight ?? null,
      items: tplMs?.items.map((it) => ({
        item_type: it.item_type,
        title: it.title,
        target_value: it.target_value ?? null,
        current_value: 0,
        unit: it.unit ?? null,
      })),
    }
  })
}

export function CreatePlanModal({ open, onClose, onCreated }: CreatePlanModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Buat Plan Baru"
      description="Rencanakan tujuan 1–12 bulan dengan milestone bulanan yang dapat disesuaikan."
      size="lg"
    >
      {open && <CreatePlanForm onClose={onClose} onCreated={onCreated} />}
    </Modal>
  )
}

function CreatePlanForm({ onClose, onCreated }: Omit<CreatePlanModalProps, 'open'>) {
  const { user } = useAuth()
  const { todayStr, refreshAll } = useAppData()
  const { showToast } = useToast()

  const [mode, setMode] = useState<CreationMode>('scratch')
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<PlanCategory>('Personal Development')
  const [startDate, setStartDate] = useState(todayStr)
  const [durationMonths, setDurationMonths] = useState(3)
  const [drafts, setDrafts] = useState<EditableMilestoneDraft[]>(() => buildDrafts(todayStr, 3, null))
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const selectedTemplate = useMemo(
    () => (mode === 'template' ? PLAN_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? null : null),
    [mode, selectedTemplateId]
  )

  const computedEndDate = useMemo(() => {
    try {
      return calculatePlanEndDate(startDate, durationMonths)
    } catch {
      return startDate
    }
  }, [startDate, durationMonths])

  const applyTemplate = (tpl: PlanTemplate) => {
    setSelectedTemplateId(tpl.id)
    setTitle(tpl.name)
    setDescription(tpl.description)
    setCategory(tpl.category)
    setDurationMonths(tpl.suggestedDurationMonths)
    setDrafts(buildDrafts(startDate, tpl.suggestedDurationMonths, tpl))
  }

  const regenerateDrafts = (nextStart: string, nextDuration: number, tpl: PlanTemplate | null) => {
    if (!nextStart || nextDuration < 1 || nextDuration > 12) return
    setDrafts(buildDrafts(nextStart, nextDuration, tpl))
  }

  const updateDraft = (idx: number, patch: Partial<EditableMilestoneDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)))
  }

  const removeDraft = (idx: number) => {
    setDrafts((prev) =>
      prev.filter((_, i) => i !== idx).map((d, i) => ({ ...d, period_index: i + 1 }))
    )
  }

  const addDraft = () => {
    setDrafts((prev) => [
      ...prev,
      {
        period_index: prev.length + 1,
        title: `Milestone Bulan ${prev.length + 1}`,
        description: '',
        start_date: startDate,
        end_date: computedEndDate,
        progress_mode: 'task',
      },
    ])
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || submitting) return

    setErrors({})
    setFormError(null)

    const parsed = planFormSchema.safeParse({
      title,
      description,
      category,
      start_date: startDate,
      duration_months: durationMonths,
      end_date: computedEndDate,
    })

    if (!parsed.success) {
      const nextErr: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form')
        if (!nextErr[key]) nextErr[key] = issue.message
      }
      setErrors(nextErr)
      return
    }

    const emptyMs = drafts.find((d) => !d.title.trim())
    if (emptyMs) {
      setFormError(`Judul milestone bulan ${emptyMs.period_index} tidak boleh kosong.`)
      return
    }

    setSubmitting(true)
    try {
      const plan = await createPlanWithMilestones(
        user.id,
        {
          title: parsed.data.title,
          description: parsed.data.description || null,
          category: parsed.data.category,
          start_date: parsed.data.start_date,
          duration_months: parsed.data.duration_months,
          end_date: parsed.data.end_date,
        },
        drafts.map((d) => ({
          ...d,
          description: d.description || null,
        }))
      )

      await refreshAll({ silent: true })
      showToast(`Plan "${plan.title}" berhasil dibuat dengan ${drafts.length} milestone.`, 'success')
      onClose()
      onCreated?.(plan.id)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat plan.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        {formError && (
          <div
            role="alert"
            className="rounded-[8px] border border-error bg-error-soft px-3 py-2 text-sm text-error-text"
          >
            {formError}
          </div>
        )}

        {/* Mode selector: Start from scratch / Use template */}
        <div className="grid grid-cols-2 gap-2 rounded-[8px] border border-border bg-bg p-1">
          <button
            type="button"
            onClick={() => {
              setMode('scratch')
              setSelectedTemplateId('')
            }}
            className={cn(
              'rounded-[6px] py-2 text-sm font-semibold transition-colors cursor-pointer',
              mode === 'scratch'
                ? 'bg-surface text-text-primary shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            Mulai dari awal
          </button>
          <button
            type="button"
            onClick={() => setMode('template')}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[6px] py-2 text-sm font-semibold transition-colors cursor-pointer',
              mode === 'template'
                ? 'bg-surface text-text-primary shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            Gunakan template
          </button>
        </div>

        {mode === 'template' && (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {PLAN_TEMPLATES.map((tpl) => {
              const selected = selectedTemplateId === tpl.id
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={cn(
                    'flex flex-col items-start rounded-[12px] border p-3.5 text-left transition-colors cursor-pointer',
                    selected
                      ? 'border-primary bg-primary-soft'
                      : 'border-border bg-bg hover:bg-surface-raised'
                  )}
                >
                  <span className="text-sm font-semibold text-text-primary">{tpl.name}</span>
                  <span className="mt-1 text-xs text-text-secondary leading-snug">
                    {tpl.description}
                  </span>
                  <span className="mt-2 text-xs text-neutral">
                    {LABELS.category[tpl.category]} · {tpl.suggestedDurationMonths} bulan
                  </span>
                </button>
              )
            })}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FieldWrapper label="Judul Plan" htmlFor="cp-title" required error={errors.title}>
            <Input
              id="cp-title"
              placeholder="Contoh: Mahir Excel untuk Analisis Kerja"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              hasError={Boolean(errors.title)}
            />
          </FieldWrapper>

          <FieldWrapper label="Kategori" htmlFor="cp-category" required>
            <Select
              id="cp-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as PlanCategory)}
            >
              {PLAN_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {LABELS.category[cat]}
                </option>
              ))}
            </Select>
          </FieldWrapper>
        </div>

        <FieldWrapper label="Deskripsi (opsional)" htmlFor="cp-desc">
          <Textarea
            id="cp-desc"
            placeholder="Apa alasan dan hasil akhir yang ingin Anda capai?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FieldWrapper>

        <div className="grid gap-4 sm:grid-cols-3">
          <FieldWrapper label="Tanggal Mulai" htmlFor="cp-start" required error={errors.start_date}>
            <Input
              id="cp-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value)
                regenerateDrafts(e.target.value, durationMonths, selectedTemplate)
              }}
            />
          </FieldWrapper>

          <FieldWrapper
            label="Durasi (bulan)"
            htmlFor="cp-duration"
            required
            error={errors.duration_months}
          >
            <Select
              id="cp-duration"
              value={durationMonths}
              onChange={(e) => {
                const next = Number(e.target.value)
                setDurationMonths(next)
                regenerateDrafts(startDate, next, selectedTemplate)
              }}
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {m} bulan
                </option>
              ))}
            </Select>
          </FieldWrapper>

          <FieldWrapper label="Tanggal Selesai (otomatis)">
            <div className="flex h-11 items-center rounded-[8px] border border-border bg-bg px-3 text-sm text-text-secondary">
              {formatDisplayDate(computedEndDate, { shortMonth: true })}
            </div>
          </FieldWrapper>
        </div>

        {/* Editable milestone periods */}
        <div className="border-t border-border pt-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-text-primary">
                Periode Milestone ({drafts.length})
              </h2>
              <p className="text-xs text-text-secondary">
                Tanggal dihitung otomatis per bulan. Anda dapat mengubah judul atau menghapus periode.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={addDraft}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah
            </Button>
          </div>

          <div className="flex max-h-[260px] flex-col gap-2.5 overflow-y-auto pr-1">
            {drafts.map((draft, idx) => (
              <div
                key={`${draft.period_index}-${idx}`}
                className="flex flex-col gap-2 rounded-[10px] border border-border bg-bg p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-text-secondary">
                    Periode {draft.period_index} · {formatDisplayDate(draft.start_date, { shortMonth: true })} –{' '}
                    {formatDisplayDate(draft.end_date, { shortMonth: true })}
                  </span>
                  {drafts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeDraft(idx)}
                      aria-label={`Hapus milestone periode ${draft.period_index}`}
                      className="text-text-secondary hover:text-error-text cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <Input
                  value={draft.title}
                  onChange={(e) => updateDraft(idx, { title: e.target.value })}
                  placeholder="Judul milestone"
                  className="h-9 text-sm"
                />
                {draft.items && draft.items.length > 0 && (
                  <p className="text-xs text-text-secondary">
                    Termasuk {draft.items.length} item template ({LABELS.progressMode[draft.progress_mode]})
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            Simpan Plan
          </Button>
        </div>
      </form>
  )
}
