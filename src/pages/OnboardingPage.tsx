import { CalendarCheck2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppData, useAuth } from '@/app/providers'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { FieldWrapper, Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { getTodayInTimezone } from '@/lib/date'
import { LABELS } from '@/lib/i18n'
import { saveProfileAndSettings, upsertScheduleHistory } from '@/services/settingsService'
import { cn } from '@/lib/utils'

const COMMON_TIMEZONES = [
  'Asia/Jakarta',
  'Asia/Makassar',
  'Asia/Jayapura',
  'Asia/Singapore',
  'UTC',
]

export function OnboardingPage() {
  const { user } = useAuth()
  const { refreshAll } = useAppData()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [displayName, setDisplayName] = useState('')
  const [timezone, setTimezone] = useState('Asia/Jakarta')
  const [activeWeekdays, setActiveWeekdays] = useState<number[]>([1, 2, 3, 4, 5])
  const [weeklyReviewDay, setWeeklyReviewDay] = useState(7)
  const [reminderEnabled, setReminderEnabled] = useState(false)
  const [reminderTime, setReminderTime] = useState('20:00')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleDay = (iso: number) => {
    setActiveWeekdays((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort((a, b) => a - b)
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) return
    setError(null)
    setSaving(true)
    try {
      await saveProfileAndSettings(user.id, {
        display_name: displayName.trim() || null,
        timezone,
        weekly_review_day: weeklyReviewDay,
        reminder_enabled: reminderEnabled,
        reminder_time: reminderTime,
        onboarding_completed: true,
      })
      const today = getTodayInTimezone(timezone)
      await upsertScheduleHistory(user.id, activeWeekdays, today)
      await refreshAll({ silent: true })
      showToast('Pengaturan awal berhasil disimpan.', 'success')
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-[540px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[12px] bg-primary text-on-primary">
            <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl font-bold text-text-primary">Selamat datang</h1>
          <p className="mt-2 text-sm text-text-secondary">
            Atur preferensi singkat agar streak, tanggal, dan evaluasi mingguan akurat sejak hari pertama.
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {error && (
              <div
                role="alert"
                className="rounded-[8px] border border-error bg-error-soft px-3 py-2 text-sm text-error-text"
              >
                {error}
              </div>
            )}

            <FieldWrapper label="Nama Panggilan (opsional)" htmlFor="onb-name">
              <Input
                id="onb-name"
                placeholder="Misalnya: Raka"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </FieldWrapper>

            <div className="grid gap-4 sm:grid-cols-2">
              <FieldWrapper label="Timezone" htmlFor="onb-tz">
                <Select id="onb-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </FieldWrapper>

              <FieldWrapper label="Hari Evaluasi Mingguan" htmlFor="onb-review-day">
                <Select
                  id="onb-review-day"
                  value={weeklyReviewDay}
                  onChange={(e) => setWeeklyReviewDay(Number(e.target.value))}
                >
                  {LABELS.weekdays.map((d) => (
                    <option key={d.iso} value={d.iso}>
                      {d.long}
                    </option>
                  ))}
                </Select>
              </FieldWrapper>
            </div>

            <FieldWrapper
              label="Hari Aktif Streak"
              hint="Hari di luar pilihan ini menjadi hari istirahat (tidak menambah & tidak memutus streak)."
            >
              <div className="flex flex-wrap gap-2">
                {LABELS.weekdays.map((day) => {
                  const selected = activeWeekdays.includes(day.iso)
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => toggleDay(day.iso)}
                      aria-pressed={selected}
                      className={cn(
                        'rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors cursor-pointer border',
                        selected
                          ? 'border-primary bg-primary text-on-primary'
                          : 'border-border bg-surface-raised text-text-secondary hover:text-text-primary'
                      )}
                    >
                      {day.short}
                    </button>
                  )
                })}
              </div>
            </FieldWrapper>

            <div className="rounded-[8px] border border-border bg-bg p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded"
                />
                <div className="flex-1">
                  <span className="text-sm font-semibold text-text-primary">
                    Aktifkan email reminder (opsional)
                  </span>
                  <p className="mt-0.5 text-xs text-text-secondary">
                    Default nonaktif sampai Anda menyelesaikan setup Google Apps Script.
                  </p>
                </div>
              </label>
              {reminderEnabled && (
                <div className="mt-3 pl-7">
                  <FieldWrapper label="Jam Reminder" htmlFor="onb-time">
                    <Input
                      id="onb-time"
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className="max-w-[160px]"
                    />
                  </FieldWrapper>
                </div>
              )}
            </div>

            <Button type="submit" variant="primary" size="lg" loading={saving} className="w-full">
              Simpan & Mulai
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
