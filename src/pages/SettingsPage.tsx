import { Download, Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAppData, useAuth } from '@/app/providers'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { FieldWrapper, Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { addDays, formatDisplayDate } from '@/lib/date'
import { LABELS } from '@/lib/i18n'
import {
  applyColorScheme,
  getStoredColorScheme,
  getSystemPrefersDark,
  initThemeSyncListener,
  type ColorSchemePreference,
} from '@/lib/theme'
import { settingsSchema } from '@/lib/validations/schemas'
import {
  saveProfileAndSettings,
  upsertScheduleHistory,
} from '@/services/settingsService'
import { getActiveWeekdaysForDate } from '@/services/streakService'
import { cn } from '@/lib/utils'

const TIMEZONES = [
  'Asia/Jakarta',
  'Asia/Makassar',
  'Asia/Jayapura',
  'Asia/Singapore',
  'UTC',
]

export function SettingsPage() {
  const {
    profile,
    settings,
    scheduleHistory,
    plans,
    activities,
    reviews,
    xpEvents,
    reminderLogs,
    todayStr,
  } = useAppData()
  const { showToast } = useToast()

  const [colorScheme, setColorScheme] = useState<ColorSchemePreference>(getStoredColorScheme)
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark)

  useEffect(() => {
    const cleanup = initThemeSyncListener(setColorScheme)
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return cleanup
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => {
      cleanup()
      mq.removeEventListener('change', onChange)
    }
  }, [])

  const handleThemeChange = (pref: ColorSchemePreference) => {
    setColorScheme(pref)
    applyColorScheme(pref)
  }

  const handleExportBackup = () => {
    const backup = {
      exported_at: new Date().toISOString(),
      app: 'Planner Tracker',
      version: '1.0',
      profile,
      settings,
      scheduleHistory,
      plans,
      activities,
      reviews,
      xpEvents,
    }
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `planner-tracker-backup-${todayStr}.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Backup JSON berhasil diunduh.', 'success')
  }

  const formKey = [
    profile?.updated_at ?? '',
    settings?.updated_at ?? '',
    scheduleHistory[0]?.id ?? '',
  ].join('|')

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
          Preferensi Akun
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-text-primary sm:text-4xl">
          Pengaturan
        </h1>
        <p className="mt-1.5 text-sm text-text-secondary">
          Kelola jadwal hari aktif, timezone, pengingat email personal, tema tampilan, dan backup manual.
        </p>
      </header>

      <SettingsForm key={formKey} />

      {/* Theme Appearance (3-state control in Settings per design best practices) */}
      <Card className="p-5 flex flex-col gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-text-primary">Tampilan</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Pilih tema warna untuk aplikasi. Mode terang dan gelap dirancang khusus dengan palet hangat Ember Studio.
          </p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {([
            {
              id: 'system' as const,
              label: `Sistem (${systemDark ? 'Gelap' : 'Terang'})`,
              icon: Monitor,
            },
            { id: 'light' as const, label: 'Terang', icon: Sun },
            { id: 'dark' as const, label: 'Gelap', icon: Moon },
          ]).map((opt) => {
            const Icon = opt.icon
            const active = colorScheme === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleThemeChange(opt.id)}
                aria-pressed={active}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-[8px] border px-4 py-2.5 text-sm font-semibold cursor-pointer transition-colors',
                  active
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-bg text-text-secondary hover:bg-surface-raised hover:text-text-primary'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {opt.label}
              </button>
            )
          })}
        </div>
      </Card>

      {/* Reminder Logs */}
      {reminderLogs.length > 0 && (
        <Card className="p-5">
          <h2 className="font-display text-xl font-bold text-text-primary">Log Reminder Terakhir</h2>
          <ul className="mt-3 flex flex-col gap-1.5 text-xs">
            {reminderLogs.slice(0, 10).map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-2 border-b border-border pb-2 last:border-0 last:pb-0">
                <span className="text-text-secondary">
                  {formatDisplayDate(log.reminder_date, { shortMonth: true })}
                  {log.error_message ? ` — ${log.error_message}` : ''}
                </span>
                <Badge
                  tone={
                    log.status === 'sent'
                      ? 'success'
                      : log.status === 'failed'
                        ? 'error'
                        : 'neutral'
                  }
                >
                  {log.status}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Manual JSON Backup */}
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-text-primary">Backup Data Manual</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Unduh salinan JSON berisi seluruh rencana, milestone, aktivitas, review, dan riwayat XP Anda.
          </p>
        </div>
        <Button variant="secondary" onClick={handleExportBackup} className="shrink-0">
          <Download className="h-4 w-4" aria-hidden="true" />
          Ekspor JSON
        </Button>
      </Card>
    </div>
  )
}

function SettingsForm() {
  const { user } = useAuth()
  const { profile, settings, scheduleHistory, todayStr, refreshAll } = useAppData()
  const { showToast } = useToast()

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '')
  const [timezone, setTimezone] = useState(settings?.timezone ?? 'Asia/Jakarta')
  const [weeklyReviewDay, setWeeklyReviewDay] = useState(settings?.weekly_review_day ?? 7)
  const [activeWeekdays, setActiveWeekdays] = useState<number[]>(() =>
    getActiveWeekdaysForDate(addDays(todayStr, 1), scheduleHistory)
  )
  const [reminderEnabled, setReminderEnabled] = useState(settings?.reminder_enabled ?? false)
  const [reminderTime, setReminderTime] = useState((settings?.reminder_time ?? '20:00').slice(0, 5))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleDay = (iso: number) => {
    setActiveWeekdays((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort((a, b) => a - b)
    )
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || saving) return
    setError(null)

    const parsed = settingsSchema.safeParse({
      display_name: displayName,
      timezone,
      weekly_review_day: weeklyReviewDay,
      active_weekdays: activeWeekdays,
      reminder_enabled: reminderEnabled,
      reminder_time: reminderTime,
    })

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Periksa kembali pengaturan.')
      return
    }

    setSaving(true)
    try {
      await saveProfileAndSettings(user.id, {
        display_name: parsed.data.display_name || null,
        timezone: parsed.data.timezone,
        weekly_review_day: parsed.data.weekly_review_day,
        reminder_enabled: parsed.data.reminder_enabled,
        reminder_time: parsed.data.reminder_time,
        onboarding_completed: true,
      })

      // Rule FR-02: schedule changes apply starting tomorrow so past streak days never shift retroactively
      const tomorrow = addDays(todayStr, 1)
      await upsertScheduleHistory(user.id, parsed.data.active_weekdays, tomorrow)

      await refreshAll({ silent: true })
      showToast('Pengaturan disimpan. Perubahan jadwal aktif berlaku mulai besok.', 'success')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-6">
      {error && (
        <div role="alert" className="rounded-[12px] border border-error bg-error-soft px-4 py-3 text-sm text-error-text">
          {error}
        </div>
      )}

      <Card className="p-5 flex flex-col gap-4">
        <h2 className="font-display text-xl font-bold text-text-primary">Profil & Waktu</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <FieldWrapper label="Nama Tampilan" htmlFor="set-name">
            <Input
              id="set-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Nama panggilan Anda"
            />
          </FieldWrapper>
          <FieldWrapper label="Email Akun (dari Supabase Auth)">
            <Input value={user?.email ?? ''} disabled />
          </FieldWrapper>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FieldWrapper label="Timezone" htmlFor="set-tz">
            <Select id="set-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </FieldWrapper>
          <FieldWrapper label="Hari Evaluasi Mingguan" htmlFor="set-revday">
            <Select
              id="set-revday"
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
      </Card>

      <Card className="p-5 flex flex-col gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-text-primary">Jadwal Hari Aktif</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Perubahan jadwal mulai berlaku <strong>besok ({formatDisplayDate(addDays(todayStr, 1))})</strong> agar riwayat streak masa lalu tidak berubah retroaktif.
          </p>
        </div>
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
                  'rounded-full border px-4 py-1.5 text-sm font-semibold cursor-pointer transition-colors',
                  selected
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border bg-surface-raised text-text-secondary hover:text-text-primary'
                )}
              >
                {day.long}
              </button>
            )
          })}
        </div>
        {scheduleHistory.length > 0 && (
          <div className="rounded-[8px] border border-border bg-bg p-3 text-xs text-text-secondary">
            <p className="font-semibold text-text-primary">Riwayat Jadwal Terakhir</p>
            <ul className="mt-1.5 flex flex-col gap-1">
              {scheduleHistory.slice(0, 3).map((h) => (
                <li key={h.id}>
                  Berlaku {formatDisplayDate(h.effective_from, { shortMonth: true })}:{' '}
                  {h.active_weekdays.length === 0
                    ? 'Semua hari istirahat'
                    : h.active_weekdays
                        .map((iso) => LABELS.weekdays.find((d) => d.iso === iso)?.short)
                        .join(', ')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card className="p-5 flex flex-col gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-text-primary">
            Email Reminder Personal
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            Menggunakan Google Apps Script + MailApp (gratis untuk penggunaan pribadi). Trigger waktu Apps Script bersifat perkiraan.
          </p>
        </div>
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={reminderEnabled}
            onChange={(e) => setReminderEnabled(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded"
          />
          <div>
            <span className="text-sm font-semibold text-text-primary">
              Aktifkan pengingat harian
            </span>
            <p className="text-xs text-text-secondary">
              Hanya dikirim pada hari aktif jika ada plan eligible dan belum ada aktivitas eligible hari itu.
            </p>
          </div>
        </label>
        <FieldWrapper label="Jam Pengingat (waktu lokal)" htmlFor="set-remtime" className="max-w-[200px]">
          <Input
            id="set-remtime"
            type="time"
            value={reminderTime}
            onChange={(e) => setReminderTime(e.target.value)}
          />
        </FieldWrapper>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" variant="primary" size="lg" loading={saving}>
          Simpan Pengaturan
        </Button>
      </div>
    </form>
  )
}
