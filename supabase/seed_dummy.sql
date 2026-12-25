-- ============================================================================
-- Planner Tracker — OPTIONAL Dummy Seed Data (for local/dev testing ONLY)
-- Jalankan di Supabase Dashboard -> SQL Editor SETELAH ketiga migration selesai.
-- Aman dijalankan ulang: akan dilewati jika plan dummy sudah ada.
-- ============================================================================

DO $$
DECLARE
  v_user_id UUID;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Jakarta')::DATE;

  v_plan_english UUID := gen_random_uuid();
  v_plan_excel UUID := gen_random_uuid();
  v_plan_finance UUID := gen_random_uuid();

  v_ms_en_1 UUID := gen_random_uuid();
  v_ms_en_2 UUID := gen_random_uuid();
  v_ms_en_3 UUID := gen_random_uuid();

  v_ms_ex_1 UUID := gen_random_uuid();
  v_ms_ex_2 UUID := gen_random_uuid();

  v_ms_fi_1 UUID := gen_random_uuid();

  v_d DATE;
  v_i INTEGER;
  v_week_start DATE := v_today - (EXTRACT(ISODOW FROM v_today)::INTEGER - 1);
  v_prev_week_start DATE := v_week_start - 7;
  v_streak_count INTEGER := 0;
  v_best_streak INTEGER := 0;
  v_has_act BOOLEAN;
BEGIN
  -- Ambil user pertama dari Supabase Auth
  SELECT id INTO v_user_id
  FROM auth.users
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Belum ada user di auth.users. Buat akun terlebih dahulu di Authentication -> Users.';
  END IF;

  -- Hindari duplikasi jika script dijalankan dua kali
  IF EXISTS (
    SELECT 1 FROM public.plans
    WHERE user_id = v_user_id
      AND title = 'English Learning — Speaking & Listening'
  ) THEN
    RAISE NOTICE 'Data dummy sudah ada untuk user %. Tidak ada baris baru ditambahkan.', v_user_id;
    RETURN;
  END IF;

  -- 1. Profile, Settings & Jadwal Aktif (Senin-Jumat sejak 60 hari lalu)
  INSERT INTO public.profiles (id, display_name)
  VALUES (v_user_id, 'Ihsan')
  ON CONFLICT (id) DO UPDATE
    SET display_name = COALESCE(NULLIF(public.profiles.display_name, ''), EXCLUDED.display_name);

  INSERT INTO public.user_settings (user_id, timezone, weekly_review_day, reminder_enabled, reminder_time, onboarding_completed)
  VALUES (v_user_id, 'Asia/Jakarta', 7, FALSE, '20:00', TRUE)
  ON CONFLICT (user_id) DO UPDATE
    SET onboarding_completed = TRUE,
        timezone = 'Asia/Jakarta';

  INSERT INTO public.user_schedule_history (user_id, active_weekdays, effective_from)
  VALUES (v_user_id, ARRAY[1, 2, 3, 4, 5]::SMALLINT[], v_today - 60)
  ON CONFLICT (user_id, effective_from) DO NOTHING;

  -- 2. Plans (2 aktif, 1 dijeda)
  INSERT INTO public.plans (id, user_id, title, description, category, start_date, duration_months, end_date, status)
  VALUES
    (
      v_plan_english,
      v_user_id,
      'English Learning — Speaking & Listening',
      'Meningkatkan pemahaman listening dan kepercayaan diri berbicara Bahasa Inggris untuk konteks kerja harian.',
      'Learning & Skills',
      v_today - 35,
      3,
      ((v_today - 35) + INTERVAL '3 months' - INTERVAL '1 day')::DATE,
      'active'
    ),
    (
      v_plan_excel,
      v_user_id,
      'Mahir Excel untuk Analisis Kerja',
      'Menguasai formula lookup, pembersihan data, PivotTable, dan pembuatan mini dashboard laporan.',
      'Career',
      v_today - 18,
      2,
      ((v_today - 18) + INTERVAL '2 months' - INTERVAL '1 day')::DATE,
      'active'
    ),
    (
      v_plan_finance,
      v_user_id,
      'Penataan Arus Kas Pribadi',
      'Audit pengeluaran rutin dan penyusunan alokasi dana darurat.',
      'Financial',
      v_today - 45,
      2,
      ((v_today - 45) + INTERVAL '2 months' - INTERVAL '1 day')::DATE,
      'paused'
    );

  -- 3. Milestones
  INSERT INTO public.milestones
    (id, user_id, plan_id, title, description, period_index, start_date, end_date, progress_mode, manual_progress, task_weight, metric_weight, manual_weight, status, final_reviewed_at)
  VALUES
    (
      v_ms_en_1, v_user_id, v_plan_english,
      'Fondasi Kosakata & Listening',
      'Kuasai 150 kosakata kerja inti dan rutin mendengarkan konten pendek.',
      1, v_today - 35, v_today - 6,
      'combined', NULL, 50, 50, 0,
      'achieved', NOW() - INTERVAL '5 days'
    ),
    (
      v_ms_en_2, v_user_id, v_plan_english,
      'Grammar Praktis & Shadowing',
      'Terapkan pola kalimat inti dan biasakan latihan shadowing harian.',
      2, v_today - 5, v_today + 24,
      'combined', NULL, 50, 50, 0,
      'in_progress', NULL
    ),
    (
      v_ms_en_3, v_user_id, v_plan_english,
      'Kelancaran Speaking Harian',
      'Mampu menjelaskan progres kerja 2 menit tanpa banyak jeda.',
      3, v_today + 25, ((v_today - 35) + INTERVAL '3 months' - INTERVAL '1 day')::DATE,
      'metric', NULL, NULL, NULL, NULL,
      'upcoming', NULL
    ),
    (
      v_ms_ex_1, v_user_id, v_plan_excel,
      'Formula Pencarian & Rapikan Data',
      'SUMIFS, COUNTIFS, IF bertingkat, dan XLOOKUP pada dataset nyata.',
      1, v_today - 18, v_today + 11,
      'task', NULL, NULL, NULL, NULL,
      'in_progress', NULL
    ),
    (
      v_ms_ex_2, v_user_id, v_plan_excel,
      'PivotTable & Mini Dashboard',
      'Bangun 1 workbook dashboard ringkasan penjualan interaktif.',
      2, v_today + 12, ((v_today - 18) + INTERVAL '2 months' - INTERVAL '1 day')::DATE,
      'combined', NULL, 60, 40, 0,
      'upcoming', NULL
    ),
    (
      v_ms_fi_1, v_user_id, v_plan_finance,
      'Audit Transaksi 30 Hari',
      'Kelompokkan seluruh pemasukan dan pengeluaran rutin.',
      1, v_today - 45, v_today - 16,
      'manual', 35, NULL, NULL, NULL,
      'paused', NULL
    );

  -- 4. Milestone Items (Tasks & Metrics — trigger akan memberi +5 XP per task selesai)
  INSERT INTO public.milestone_items
    (user_id, milestone_id, item_type, title, target_value, current_value, unit, is_completed, completed_at, sort_order)
  VALUES
    -- English M1 (Achieved)
    (v_user_id, v_ms_en_1, 'task', 'Susun daftar 150 kosakata kerja harian', NULL, 0, NULL, TRUE, NOW() - INTERVAL '25 days', 0),
    (v_user_id, v_ms_en_1, 'task', 'Rangkum 4 video/podcast pendek Bahasa Inggris', NULL, 0, NULL, TRUE, NOW() - INTERVAL '10 days', 1),
    (v_user_id, v_ms_en_1, 'metric', 'Sesi listening selesai', 20, 20, 'sesi', FALSE, NULL, 2),
    -- English M2 (In Progress)
    (v_user_id, v_ms_en_2, 'task', 'Review 5 tenses utama untuk komunikasi kerja', NULL, 0, NULL, TRUE, NOW() - INTERVAL '3 days', 0),
    (v_user_id, v_ms_en_2, 'task', 'Tulis 4 jurnal singkat Bahasa Inggris', NULL, 0, NULL, TRUE, NOW() - INTERVAL '1 day', 1),
    (v_user_id, v_ms_en_2, 'task', 'Koreksi pola kalimat pasif dari tulisan minggu lalu', NULL, 0, NULL, FALSE, NULL, 2),
    (v_user_id, v_ms_en_2, 'task', 'Rekam rangkuman rapat mingguan (2 menit)', NULL, 0, NULL, FALSE, NULL, 3),
    (v_user_id, v_ms_en_2, 'metric', 'Sesi shadowing selesai', 15, 9, 'sesi', FALSE, NULL, 4),
    (v_user_id, v_ms_en_2, 'metric', 'Frasa baru dicatat', 100, 62, 'frasa', FALSE, NULL, 5),
    -- English M3 (Upcoming)
    (v_user_id, v_ms_en_3, 'metric', 'Latihan monolog 2 menit', 15, 0, 'rekaman', FALSE, NULL, 0),
    -- Excel M1 (In Progress)
    (v_user_id, v_ms_ex_1, 'task', 'Latihan SUMIFS, COUNTIFS, dan IF bertingkat', NULL, 0, NULL, TRUE, NOW() - INTERVAL '12 days', 0),
    (v_user_id, v_ms_ex_1, 'task', 'Latihan XLOOKUP dan INDEX-MATCH', NULL, 0, NULL, TRUE, NOW() - INTERVAL '4 days', 1),
    (v_user_id, v_ms_ex_1, 'task', 'Bersihkan 1 dataset penjualan dengan fungsi teks & tanggal', NULL, 0, NULL, FALSE, NULL, 2),
    -- Excel M2 (Upcoming)
    (v_user_id, v_ms_ex_2, 'task', 'Buat 3 PivotTable dengan slicer', NULL, 0, NULL, FALSE, NULL, 0),
    (v_user_id, v_ms_ex_2, 'metric', 'Studi kasus dashboard selesai', 3, 0, 'kasus', FALSE, NULL, 1);

  -- 5. Activities pada hari-hari kerja 14 hari terakhir (otomatis hitung streak & +10 XP/hari)
  FOR v_i IN REVERSE 13..1 LOOP
    v_d := v_today - v_i;
    -- Hanya isi hari kerja (Sen-Jum) agar streak beruntun terbentuk alami
    IF EXTRACT(ISODOW FROM v_d)::INTEGER BETWEEN 1 AND 5 THEN
      IF v_i % 2 = 0 THEN
        INSERT INTO public.activities (user_id, plan_id, milestone_id, activity_date, title, result, duration_minutes, note)
        VALUES (
          v_user_id, v_plan_english, v_ms_en_2, v_d,
          'Latihan listening & shadowing podcast',
          'Menyelesaikan 1 episode pendek (15 menit) dan mencatat 8 frasa baru untuk percakapan kerja.',
          25,
          'Fokus ke intonasi kalimat tanya.'
        );
      ELSE
        INSERT INTO public.activities (user_id, plan_id, milestone_id, activity_date, title, result, duration_minutes, note)
        VALUES (
          v_user_id, v_plan_excel, v_ms_ex_1, v_d,
          'Latihan formula lookup Excel',
          'Menerapkan XLOOKUP dan SUMIFS pada contoh dataset penjualan 200 baris tanpa error #N/A.',
          35,
          NULL
        );
      END IF;
    END IF;
  END LOOP;

  -- Aktivitas HARI INI (1 linked plan untuk streak aktif, 1 aktivitas umum)
  INSERT INTO public.activities (user_id, plan_id, milestone_id, activity_date, title, result, duration_minutes, note)
  VALUES
    (
      v_user_id, v_plan_english, v_ms_en_2, v_today,
      'Shadowing artikel berita teknologi',
      'Melatih pengucapan 2 paragraf berita dan menulis ringkasan singkat dalam Bahasa Inggris.',
      20,
      'Terasa lebih lancar dibanding minggu lalu.'
    ),
    (
      v_user_id, NULL, NULL, v_today,
      'Merapikan meja kerja & catatan mingguan',
      'Menyusun ulang daftar prioritas kerja akhir pekan.',
      15,
      'Aktivitas umum untuk menjaga fokus.'
    );

  -- 6. Reviews (2 Weekly Review + 1 Final Milestone Review)
  INSERT INTO public.reviews
    (user_id, plan_id, milestone_id, review_type, week_start, week_end, review_date, status, what_went_well, what_went_wrong, blockers, next_actions)
  VALUES
    (
      v_user_id, v_plan_english, v_ms_en_2, 'weekly',
      v_prev_week_start, v_prev_week_start + 6, v_prev_week_start + 6,
      'on_track',
      'Berhasil konsisten listening 5 hari kerja berturut-turut tanpa bolong.',
      'Latihan menulis jurnal sempat tertunda ke malam hari.',
      'Jadwal rapat siang cukup padat.',
      'Jadwalkan sesi menulis singkat 15 menit setiap pagi sebelum membuka email.'
    ),
    (
      v_user_id, v_plan_excel, v_ms_ex_1, 'weekly',
      v_week_start, v_week_start + 6, v_today,
      'at_risk',
      'Paham konsep XLOOKUP dan SUMIFS lebih cepat dari perkiraan.',
      'Belum mulai membersihkan dataset latihan terakhir.',
      'Perlu mencari contoh dataset mentah yang realistis.',
      'Gunakan dataset penjualan contoh dan selesaikan tahap pembersihan akhir pekan ini.'
    );

  INSERT INTO public.reviews
    (user_id, plan_id, milestone_id, review_type, review_date, outcome, result_achieved, not_achieved, blockers, lessons_learned, next_actions)
  VALUES
    (
      v_user_id, v_plan_english, v_ms_en_1, 'final',
      v_today - 6, 'achieved',
      'Target 20 sesi listening dan 150 kosakata kerja inti tercapai seluruhnya.',
      'Beberapa catatan audio belum sempat dirapikan ke flashcard.',
      'Kadang kelelahan jika belajar lewat pukul 21:00.',
      'Sesi pendek 20 menit jauh lebih konsisten daripada maraton 2 jam sekali seminggu.',
      'Lanjut ke milestone 2 dengan fokus shadowing dan kalimat aktif.'
    );

  -- 7. Hitung streak terbaik dari aktivitas dummy untuk unlock badge streak (mis. streak_7)
  FOR v_d IN SELECT d::DATE FROM generate_series(v_today - 35, v_today, INTERVAL '1 day') d LOOP
    IF EXTRACT(ISODOW FROM v_d)::INTEGER BETWEEN 1 AND 5 THEN
      SELECT EXISTS (
        SELECT 1 FROM public.activities a
        WHERE a.user_id = v_user_id
          AND a.activity_date = v_d
          AND a.counts_for_streak = TRUE
      ) INTO v_has_act;

      IF v_has_act THEN
        v_streak_count := v_streak_count + 1;
        IF v_streak_count > v_best_streak THEN
          v_best_streak := v_streak_count;
        END IF;
      ELSIF v_d < v_today THEN
        v_streak_count := 0;
      END IF;
    END IF;
  END LOOP;

  IF v_best_streak >= 7 THEN
    PERFORM public.internal_unlock_achievement(v_user_id, 'streak_7');
  END IF;

  RAISE NOTICE 'Seed dummy berhasil untuk user % (best streak: % hari aktif).', v_user_id, v_best_streak;
END $$;

-- ============================================================================
-- OPSIONAL: Jika nanti ingin menghapus SEMUA data dummy untuk mulai bersih:
-- DELETE FROM public.reviews;
-- DELETE FROM public.activities;
-- DELETE FROM public.plans;
-- DELETE FROM public.xp_events;
-- DELETE FROM public.user_achievements;
-- ============================================================================
