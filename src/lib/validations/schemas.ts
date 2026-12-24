import { z } from 'zod'
import { isValidDateStr } from '@/lib/date'

const dateStringSchema = z
  .string()
  .min(1, 'Tanggal wajib diisi.')
  .refine(isValidDateStr, 'Format tanggal tidak valid (YYYY-MM-DD).')

export const planFormSchema = z.object({
  title: z.string().trim().min(1, 'Judul rencana wajib diisi.').max(140, 'Judul maksimal 140 karakter.'),
  description: z.string().trim().max(1000, 'Deskripsi maksimal 1000 karakter.').optional(),
  category: z.enum([
    'Career',
    'Learning & Skills',
    'Financial',
    'Health & Fitness',
    'Personal Development',
    'Other',
  ]),
  start_date: dateStringSchema,
  duration_months: z
    .number()
    .int('Durasi harus berupa angka bulat.')
    .min(1, 'Durasi minimal 1 bulan.')
    .max(12, 'Durasi maksimal 12 bulan.'),
  end_date: dateStringSchema,
})

export const milestoneFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Judul milestone wajib diisi.').max(140),
    description: z.string().trim().max(1000).optional(),
    start_date: dateStringSchema,
    end_date: dateStringSchema,
    progress_mode: z.enum(['task', 'metric', 'manual', 'combined']),
    manual_progress: z.number().min(0, 'Minimal 0%.').max(100, 'Maksimal 100%.').nullable().optional(),
    task_weight: z.number().min(0).max(100).nullable().optional(),
    metric_weight: z.number().min(0).max(100).nullable().optional(),
    manual_weight: z.number().min(0).max(100).nullable().optional(),
    status: z.enum([
      'upcoming',
      'in_progress',
      'achieved',
      'partially_achieved',
      'not_achieved',
      'paused',
    ]),
  })
  .refine((data) => data.end_date >= data.start_date, {
    message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
    path: ['end_date'],
  })
  .superRefine((data, ctx) => {
    if (data.progress_mode === 'combined') {
      const tw = data.task_weight ?? 0
      const mw = data.metric_weight ?? 0
      const aw = data.manual_weight ?? 0
      const activeCount = [tw, mw, aw].filter((w) => w > 0).length
      if (activeCount < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['task_weight'],
          message: 'Mode gabungan memerlukan minimal 2 sumber dengan bobot lebih dari 0%.',
        })
      }
      if (Math.abs(tw + mw + aw - 100) > 0.01) {
        ctx.addIssue({
          code: 'custom',
          path: ['task_weight'],
          message: 'Total bobot harus tepat 100%.',
        })
      }
    }
  })

export const taskItemSchema = z.object({
  title: z.string().trim().min(1, 'Judul tugas wajib diisi.').max(200),
  description: z.string().trim().max(500).optional(),
  due_date: z.string().optional().refine((v) => !v || isValidDateStr(v), 'Tanggal tidak valid.'),
})

export const metricItemSchema = z.object({
  title: z.string().trim().min(1, 'Nama indikator wajib diisi.').max(200),
  description: z.string().trim().max(500).optional(),
  target_value: z.number().gt(0, 'Target harus lebih besar dari 0.'),
  current_value: z.number().min(0, 'Nilai saat ini tidak boleh negatif.'),
  unit: z.string().trim().min(1, 'Satuan wajib diisi.').max(40),
})

export function buildActivitySchema(maxDate: string) {
  return z
    .object({
      activity_date: dateStringSchema.refine(
        (d) => d <= maxDate,
        `Tanggal aktivitas tidak boleh di masa depan (maksimal ${maxDate}).`
      ),
      title: z.string().trim().min(1, 'Judul aktivitas wajib diisi.').max(160),
      result: z.string().trim().min(1, 'Hasil aktivitas wajib diisi.').max(2000),
      plan_id: z.string().nullable().optional(),
      milestone_id: z.string().nullable().optional(),
      duration_minutes: z
        .number()
        .int('Durasi harus berupa angka bulat menit.')
        .min(0, 'Durasi tidak boleh negatif.')
        .max(1440, 'Durasi maksimal 1440 menit.')
        .nullable()
        .optional(),
      note: z.string().trim().max(2000).nullable().optional(),
    })
    .refine((d) => !d.milestone_id || Boolean(d.plan_id), {
      message: 'Pilih plan terlebih dahulu sebelum memilih milestone.',
      path: ['milestone_id'],
    })
}

export const weeklyReviewSchema = z.object({
  plan_id: z.string().min(1, 'Pilih plan terkait.'),
  milestone_id: z.string().nullable().optional(),
  review_date: dateStringSchema,
  week_start: dateStringSchema,
  week_end: dateStringSchema,
  status: z.enum(['on_track', 'at_risk', 'behind', 'paused']),
  what_went_well: z.string().trim().min(1, 'Isi apa yang berjalan baik.').max(2000),
  what_went_wrong: z.string().trim().max(2000).optional(),
  blockers: z.string().trim().max(2000).optional(),
  next_actions: z.string().trim().min(1, 'Isi langkah berikutnya.').max(2000),
})

export const finalReviewSchema = z.object({
  plan_id: z.string().min(1, 'Pilih plan terkait.'),
  milestone_id: z.string().min(1, 'Pilih milestone yang dievaluasi.'),
  review_date: dateStringSchema,
  outcome: z.enum(['achieved', 'partially_achieved', 'not_achieved']),
  result_achieved: z.string().trim().min(1, 'Isi hasil yang berhasil dicapai.').max(2000),
  not_achieved: z.string().trim().max(2000).optional(),
  blockers: z.string().trim().max(2000).optional(),
  lessons_learned: z.string().trim().max(2000).optional(),
  next_actions: z.string().trim().max(2000).optional(),
})

export const settingsSchema = z.object({
  display_name: z.string().trim().max(80).optional(),
  timezone: z.string().trim().min(1, 'Timezone wajib dipilih.'),
  weekly_review_day: z.number().int().min(1).max(7),
  active_weekdays: z.array(z.number().int().min(1).max(7)),
  reminder_enabled: z.boolean(),
  reminder_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Format jam harus JJ:MM.'),
})
