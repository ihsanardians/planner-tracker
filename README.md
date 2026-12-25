# Planner Tracker

Aplikasi web **personal productivity** dengan orientasi **daily-first** dan goal tracking sebagai pendukung. Dibangun dengan sistem desain **Ember Studio** (hangat, minimal, mendukung mode terang & gelap).

> **Target MVP:** Penggunaan pribadi satu pemilik akun dengan struktur database (`user_id` + RLS) yang siap dikembangkan ke multi-user di masa depan.

## Tech Stack
- **Frontend:** React 19 + Vite + TypeScript (strict)
- **Styling:** Tailwind CSS v4 + design tokens Ember Studio (`Playfair Display`, `Source Sans 3`, `Fira Code`)
- **Routing:** React Router
- **Backend / Database / Auth:** Supabase (PostgreSQL + RLS + triggers/RPC)
- **Charts:** Recharts
- **Validasi:** Zod
- **Unit Testing:** Vitest
- **Hosting:** Cloudflare Pages (free tier)
- **Email Reminder Personal:** Google Apps Script + `MailApp` (free tier)

## Fitur Utama
1. **Today / Dashboard (fokus utama 70% harian / 30% goal)** — sapaan & tanggal sesuai timezone, kartu **Quick Activity**, ringkasan streak & XP/level, kalender mingguan, daftar aktivitas hari ini, goal aktif, milestone terdekat, dan pengingat evaluasi mingguan.
2. **Quick Activity Global** — modal cepat dari Dashboard, sidebar, maupun tombol melayang di mobile; filter milestone dinamis berdasarkan plan, dukungan aktivitas umum vs eligible streak, dukungan backdate, serta pencegahan double-submit.
3. **Rencana Saya & Milestone Bulanan** — plan 1–12 bulan, 4 template statis (`English Learning`, `Excel Learning`, `Personal Finance`, `Personal Development`), 4 mode progres (`task`, `metric`, `manual`, `combined` berbobot 100%).
4. **Riwayat Aktivitas** — pencarian, filter rentang waktu (`Hari ini`, `Minggu ini`, `Bulan ini`, `30 hari terakhir`, `Kustom`), filter plan/milestone, pagination, tampilan tabel di desktop dan kartu di mobile.
5. **Evaluasi** — *Weekly Review* (kualitatif, tidak mengubah persentase numerik otomatis) dan *Final Milestone Review* (memperbarui status milestone & menyimpan histori).
6. **Pencapaian** — total XP dari ledger `xp_events`, level (tiap 100 XP), grafik XP 14 hari terakhir, serta 8 badge (terbuka & terkunci).
7. **Pengaturan** — timezone (default `Asia/Jakarta`), hari aktif streak (perubahan berlaku mulai besok agar riwayat masa lalu tetap akurat), hari evaluasi mingguan, email reminder, pilihan tema (`Sistem`, `Terang`, `Gelap`), dan **ekspor backup JSON manual**.

---

## 1. Setup Lokal

```bash
npm install
cp .env.example .env.local
```

Isi `.env.local` dengan URL dan **anon/publishable key** dari project Supabase Anda:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_or_anon_key
```

> **Keamanan:** Jangan pernah menaruh `SUPABASE_SERVICE_ROLE_KEY` di `.env.local`, variabel `VITE_*`, atau repository publik.

Jalankan aplikasi lokal:

```bash
npm run dev
```

Perintah pengujian & verifikasi:

```bash
npm test          # Vitest unit tests (date, progress, streak, level)
npm run typecheck # TypeScript strict check
npm run lint      # ESLint
npm run build     # Production build ke dist/
```

---

## 2. Konfigurasi Supabase

1. Buat project baru di [Supabase](https://supabase.com/) (Free tier).
2. Jalankan file migration SQL secara berurutan melalui **SQL Editor** (atau Supabase CLI `supabase db push`):
   - `supabase/migrations/20261224000001_initial_schema.sql`
   - `supabase/migrations/20261224000002_rls_and_functions.sql`
   - `supabase/migrations/20261225000001_grant_privileges.sql`
3. Buka **Authentication → Providers → Email**:
   - Matikan **Allow new users to sign up** (public sign-up dinonaktifkan pada MVP).
4. Buat akun pemilik secara manual di **Authentication → Users → Add user**.
5. Salin `Project URL` dan `publishable key` (atau `anon public key`) dari **Project Settings → API** ke `.env.local`.

### Jaminan Keamanan Database
- Row Level Security (RLS) aktif pada **seluruh** tabel data pengguna.
- Composite foreign key memastikan `milestone_id` selalu milik `plan_id` dan `user_id` yang sama.
- `counts_for_streak` dihitung oleh trigger database (`BEFORE INSERT/UPDATE`), bukan dipercaya dari client.
- `xp_events` dan `user_achievements` bersifat **read-only** bagi client; reward diberikan secara idempotent (`UNIQUE (user_id, event_key)`) lewat trigger dan RPC `evaluate_my_streak_badges()`.

### Batasan Free Tier & Backup Manual
- Supabase Free dapat menjeda (*pause*) project setelah periode tidak aktif.
- Gunakan tombol **Ekspor JSON** di halaman **Pengaturan** secara berkala sebagai backup manual.

---

## 3. Setup Email Reminder Personal (Google Apps Script)

Mekanisme ini khusus penggunaan pribadi pada MVP:

1. Buka [Google Apps Script](https://script.google.com/) dan buat project baru yang hanya dapat diakses pemilik akun.
2. Salin isi file `scripts/google-apps-script/Code.gs` ke editor.
3. Buka **Project Settings → Script Properties**, lalu tambahkan:
   - `SUPABASE_URL`: URL project Supabase Anda.
   - `SUPABASE_SERVICE_ROLE_KEY`: *service role key* (hanya di Script Properties privat, **tidak pernah** di frontend).
   - `REMINDER_USER_ID`: UUID akun Anda dari Supabase Auth → Users.
   - `APP_URL`: URL deployment Cloudflare Pages (opsional).
4. Buka menu **Triggers → Add Trigger**:
   - Function: `sendDailyPlannerReminder`
   - Event source: `Time-driven`
   - Type: `Hour timer` (setiap 1 jam) atau `Day timer` sesuai preferensi.
5. Aktifkan reminder dan pilih jam di halaman **Pengaturan** aplikasi.

> **Catatan:** Trigger Google Apps Script tidak menjamin menit pengiriman yang presisi. Setiap tanggal maksimal mengirim 1 email dan hasilnya dicatat pada tabel `reminder_logs` (`sent`, `failed`, atau `skipped`). Untuk pengembangan SaaS publik di masa depan, ganti dengan backend scheduler dan layanan email transaksional resmi.

---

## 4. Deployment ke Cloudflare Pages

1. Push repository ini ke GitHub (pastikan `.env.local` **tidak** ter-commit).
2. Buka **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Pengaturan build:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Tambahkan **Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
5. Deploy! Untuk routing SPA (`react-router-dom`), Cloudflare Pages secara otomatis mengarahkan route tak dikenal ke `index.html` jika tidak ada `404.html`. Tambahkan redirect URL deployment ke daftar **Authentication → URL Configuration** di Supabase.

---

## 5. Struktur Folder

```text
supabase/migrations/          # Schema PostgreSQL, RLS, trigger & RPC idempotent
scripts/google-apps-script/   # Script email reminder personal (Code.gs)
src/
  app/                        # Providers (Auth, AppData) & React Router
  components/
    activity/                 # QuickActivityModal
    layout/                   # AppShell (sidebar, mobile bottom nav & FAB)
    plans/                    # CreatePlanModal (scratch & static templates)
    ui/                       # Primitives Ember Studio (Button, Card, Modal, dsb.)
  lib/                        # Supabase client, date utils, i18n, theme, Zod schemas
  pages/                      # Dashboard, Plans, PlanDetail, History, Reviews, Achievements, Settings, Login, Onboarding
  services/                   # Supabase data services + pure calculation engines
  templates/                  # 4 template plan statis
  types/                      # TypeScript database & domain types
  styles/                     # Tailwind v4 + Ember Studio tokens (light & dark)
  __tests__/                  # Vitest unit tests
```
