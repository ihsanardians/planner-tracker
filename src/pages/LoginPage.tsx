import { CalendarCheck2, ShieldAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/app/providers'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { FieldWrapper, Input } from '@/components/ui/Input'
import { LABELS } from '@/lib/i18n'
import { isSupabaseConfigured } from '@/lib/supabase'

export function LoginPage() {
  const { user, signIn, sessionExpiredMessage } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (user) {
    return <Navigate to="/" replace />
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password) {
      setError('Email dan kata sandi wajib diisi.')
      return
    }
    setSubmitting(true)
    try {
      await signIn(email.trim(), password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke akun.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[12px] bg-primary text-on-primary">
            <CalendarCheck2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl font-bold text-text-primary">{LABELS.appName}</h1>
          <p className="mt-2 text-sm text-text-secondary">
            Ruang tenang untuk mencatat aktivitas harian dan menjaga ritme tujuan Anda.
          </p>
        </div>

        <Card className="p-6">
          {!isSupabaseConfigured ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-2.5 rounded-[8px] border border-warning bg-warning-soft p-3 text-sm text-warning-text">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Konfigurasi Supabase belum lengkap</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Salin file <code>.env.example</code> menjadi <code>.env.local</code>, lalu isi{' '}
                    <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>{' '}
                    (atau <code>VITE_SUPABASE_ANON_KEY</code>) dari project Supabase Anda.
                  </p>
                </div>
              </div>
              <pre className="overflow-x-auto rounded-[8px] border border-border bg-bg p-3 font-mono text-xs text-text-primary">
                {`VITE_SUPABASE_URL=https://xxx.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...`}
              </pre>
              <p className="text-xs text-text-secondary">
                Jangan pernah memasukkan <code>service_role</code> key ke frontend. Lihat{' '}
                <code>README.md</code> untuk panduan setup lengkap dan migrasi SQL.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {sessionExpiredMessage && (
                <div
                  role="alert"
                  className="rounded-[8px] border border-warning bg-warning-soft px-3 py-2 text-sm text-warning-text"
                >
                  {sessionExpiredMessage}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-[8px] border border-error bg-error-soft px-3 py-2 text-sm text-error-text"
                >
                  {error}
                </div>
              )}

              <FieldWrapper label="Email" htmlFor="login-email" required>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@contoh.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </FieldWrapper>

              <FieldWrapper label="Kata Sandi" htmlFor="login-password" required>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </FieldWrapper>

              <Button type="submit" variant="primary" size="lg" loading={submitting} className="mt-2 w-full">
                Masuk
              </Button>

              <p className="text-center text-xs text-text-secondary">
                Akses pribadi. Pendaftaran akun publik dinonaktifkan pada MVP.
              </p>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}
