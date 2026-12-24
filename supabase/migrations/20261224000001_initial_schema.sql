-- Planner Tracker — Initial Schema Migration (v1.0)
-- Designed for single-owner MVP with full user_id isolation for future SaaS expansion.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Helper: auto-update updated_at column
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. profiles
-- ---------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. user_settings
-- ISO weekday: 1 = Monday ... 7 = Sunday (default weekly review = 7 / Sunday)
-- ---------------------------------------------------------------------------
CREATE TABLE public.user_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  weekly_review_day SMALLINT NOT NULL DEFAULT 7 CHECK (weekly_review_day BETWEEN 1 AND 7),
  reminder_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  reminder_time TIME NOT NULL DEFAULT '20:00',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. user_schedule_history
-- Tracks active weekdays over time so edits do not retroactively alter past days.
-- ---------------------------------------------------------------------------
CREATE TABLE public.user_schedule_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  active_weekdays SMALLINT[] NOT NULL DEFAULT ARRAY[1, 2, 3, 4, 5]::SMALLINT[],
  effective_from DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_active_weekdays_valid CHECK (
    array_length(active_weekdays, 1) IS NULL OR (
      active_weekdays <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::SMALLINT[]
    )
  ),
  CONSTRAINT uq_user_schedule_effective UNIQUE (user_id, effective_from)
);

CREATE INDEX idx_schedule_history_user_date
  ON public.user_schedule_history(user_id, effective_from DESC);

-- ---------------------------------------------------------------------------
-- 4. plans
-- ---------------------------------------------------------------------------
CREATE TABLE public.plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT,
  category TEXT NOT NULL CHECK (
    category IN (
      'Career',
      'Learning & Skills',
      'Financial',
      'Health & Fitness',
      'Personal Development',
      'Other'
    )
  ),
  start_date DATE NOT NULL,
  duration_months SMALLINT NOT NULL CHECK (duration_months BETWEEN 1 AND 12),
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'paused', 'completed', 'archived')
  ),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_plans_date_range CHECK (end_date >= start_date),
  CONSTRAINT uq_plans_id_user UNIQUE (id, user_id)
);

CREATE INDEX idx_plans_user_status ON public.plans(user_id, status);

CREATE TRIGGER trg_plans_updated_at
  BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. milestones
-- ---------------------------------------------------------------------------
CREATE TABLE public.milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT,
  period_index SMALLINT NOT NULL CHECK (period_index >= 1),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  progress_mode TEXT NOT NULL DEFAULT 'task' CHECK (
    progress_mode IN ('task', 'metric', 'manual', 'combined')
  ),
  manual_progress NUMERIC(5, 2) CHECK (manual_progress IS NULL OR (manual_progress >= 0 AND manual_progress <= 100)),
  task_weight NUMERIC(5, 2) CHECK (task_weight IS NULL OR (task_weight >= 0 AND task_weight <= 100)),
  metric_weight NUMERIC(5, 2) CHECK (metric_weight IS NULL OR (metric_weight >= 0 AND metric_weight <= 100)),
  manual_weight NUMERIC(5, 2) CHECK (manual_weight IS NULL OR (manual_weight >= 0 AND manual_weight <= 100)),
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (
    status IN (
      'upcoming',
      'in_progress',
      'achieved',
      'partially_achieved',
      'not_achieved',
      'paused'
    )
  ),
  final_reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_milestones_date_range CHECK (end_date >= start_date),
  CONSTRAINT chk_milestones_combined_weights CHECK (
    progress_mode <> 'combined' OR (
      COALESCE(task_weight, 0) + COALESCE(metric_weight, 0) + COALESCE(manual_weight, 0) = 100
      AND (
        (CASE WHEN task_weight IS NOT NULL AND task_weight > 0 THEN 1 ELSE 0 END) +
        (CASE WHEN metric_weight IS NOT NULL AND metric_weight > 0 THEN 1 ELSE 0 END) +
        (CASE WHEN manual_weight IS NOT NULL AND manual_weight > 0 THEN 1 ELSE 0 END)
      ) >= 2
    )
  ),
  CONSTRAINT uq_milestones_id_user UNIQUE (id, user_id),
  CONSTRAINT uq_milestones_id_plan_user UNIQUE (id, plan_id, user_id),
  CONSTRAINT fk_milestones_plan_user FOREIGN KEY (plan_id, user_id)
    REFERENCES public.plans(id, user_id) ON DELETE CASCADE
);

CREATE INDEX idx_milestones_user_plan_date
  ON public.milestones(user_id, plan_id, start_date);

CREATE TRIGGER trg_milestones_updated_at
  BEFORE UPDATE ON public.milestones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. milestone_items (tasks & metrics)
-- ---------------------------------------------------------------------------
CREATE TABLE public.milestone_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  milestone_id UUID NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('task', 'metric')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT,
  target_value NUMERIC CHECK (item_type <> 'metric' OR (target_value IS NOT NULL AND target_value > 0)),
  current_value NUMERIC DEFAULT 0 CHECK (current_value IS NULL OR current_value >= 0),
  unit TEXT,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  due_date DATE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_milestone_items_milestone_user FOREIGN KEY (milestone_id, user_id)
    REFERENCES public.milestones(id, user_id) ON DELETE CASCADE
);

CREATE INDEX idx_milestone_items_user_milestone_order
  ON public.milestone_items(user_id, milestone_id, sort_order);

CREATE TRIGGER trg_milestone_items_updated_at
  BEFORE UPDATE ON public.milestone_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. activities
-- Composite FK guarantees milestone belongs to selected plan and same user.
-- ---------------------------------------------------------------------------
CREATE TABLE public.activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID,
  milestone_id UUID,
  activity_date DATE NOT NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  result TEXT NOT NULL CHECK (char_length(trim(result)) > 0),
  duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  note TEXT,
  counts_for_streak BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_activity_milestone_requires_plan CHECK (
    milestone_id IS NULL OR plan_id IS NOT NULL
  ),
  CONSTRAINT fk_activities_plan_user FOREIGN KEY (plan_id, user_id)
    REFERENCES public.plans(id, user_id) ON DELETE SET NULL (plan_id),
  CONSTRAINT fk_activities_milestone_plan_user FOREIGN KEY (milestone_id, plan_id, user_id)
    REFERENCES public.milestones(id, plan_id, user_id) ON DELETE SET NULL (milestone_id)
);

CREATE INDEX idx_activities_user_date
  ON public.activities(user_id, activity_date DESC);

CREATE INDEX idx_activities_user_plan_milestone
  ON public.activities(user_id, plan_id, milestone_id);

CREATE TRIGGER trg_activities_updated_at
  BEFORE UPDATE ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 8. reviews (weekly & final milestone reviews)
-- ---------------------------------------------------------------------------
CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL,
  milestone_id UUID,
  review_type TEXT NOT NULL CHECK (review_type IN ('weekly', 'final')),
  week_start DATE,
  week_end DATE,
  review_date DATE NOT NULL,
  status TEXT CHECK (status IS NULL OR status IN ('on_track', 'at_risk', 'behind', 'paused')),
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('achieved', 'partially_achieved', 'not_achieved')),
  what_went_well TEXT,
  what_went_wrong TEXT,
  blockers TEXT,
  result_achieved TEXT,
  not_achieved TEXT,
  lessons_learned TEXT,
  next_actions TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_reviews_type_fields CHECK (
    (review_type = 'weekly' AND status IS NOT NULL AND week_start IS NOT NULL AND week_end IS NOT NULL)
    OR
    (review_type = 'final' AND outcome IS NOT NULL AND milestone_id IS NOT NULL)
  ),
  CONSTRAINT fk_reviews_plan_user FOREIGN KEY (plan_id, user_id)
    REFERENCES public.plans(id, user_id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_milestone_plan_user FOREIGN KEY (milestone_id, plan_id, user_id)
    REFERENCES public.milestones(id, plan_id, user_id) ON DELETE SET NULL (milestone_id)
);

CREATE INDEX idx_reviews_user_date
  ON public.reviews(user_id, review_date DESC);

CREATE TRIGGER trg_reviews_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 9. xp_events (append-only idempotent XP ledger)
-- ---------------------------------------------------------------------------
CREATE TABLE public.xp_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  event_type TEXT NOT NULL,
  source_id UUID,
  activity_date DATE,
  xp_delta INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_xp_events_user_key UNIQUE (user_id, event_key)
);

CREATE INDEX idx_xp_events_user_created
  ON public.xp_events(user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 10. achievement_definitions (reference catalog, seeded)
-- ---------------------------------------------------------------------------
CREATE TABLE public.achievement_definitions (
  code TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('streak', 'milestone')),
  title_id TEXT NOT NULL,
  description_id TEXT NOT NULL,
  title_en TEXT NOT NULL,
  description_en TEXT NOT NULL,
  threshold INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT INTO public.achievement_definitions
  (code, category, title_id, description_id, title_en, description_en, threshold, sort_order)
VALUES
  ('first_plan_created', 'milestone', 'Rencana Pertama', 'Membuat plan pertama Anda.', 'First Plan Created', 'Create your first plan.', 1, 1),
  ('first_activity_logged', 'milestone', 'Langkah Awal', 'Mencatat aktivitas pertama yang terhubung ke plan.', 'First Activity Logged', 'Log your first activity linked to a plan.', 1, 2),
  ('first_milestone_achieved', 'milestone', 'Milestone Tercapai', 'Menyelesaikan milestone pertama dengan status tercapai.', 'First Milestone Achieved', 'Achieve your first milestone.', 1, 3),
  ('first_plan_completed', 'milestone', 'Tujuan Tuntas', 'Menyelesaikan seluruh plan pertama Anda.', 'First Plan Completed', 'Complete your first plan.', 1, 4),
  ('streak_7', 'streak', 'Konsisten 7 Hari', 'Menjaga streak selama 7 hari aktif berturut-turut.', '7-Day Streak', 'Maintain a streak for 7 consecutive active days.', 7, 5),
  ('streak_30', 'streak', 'Ritme 30 Hari', 'Menjaga streak selama 30 hari aktif berturut-turut.', '30-Day Streak', 'Maintain a streak for 30 consecutive active days.', 30, 6),
  ('streak_60', 'streak', 'Disiplin 60 Hari', 'Menjaga streak selama 60 hari aktif berturut-turut.', '60-Day Streak', 'Maintain a streak for 60 consecutive active days.', 60, 7),
  ('streak_100', 'streak', 'Master 100 Hari', 'Menjaga streak selama 100 hari aktif berturut-turut.', '100-Day Streak', 'Maintain a streak for 100 consecutive active days.', 100, 8)
ON CONFLICT (code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 11. user_achievements
-- ---------------------------------------------------------------------------
CREATE TABLE public.user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_code TEXT NOT NULL REFERENCES public.achievement_definitions(code) ON DELETE RESTRICT,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_achievements_code UNIQUE (user_id, achievement_code)
);

-- ---------------------------------------------------------------------------
-- 12. reminder_logs
-- ---------------------------------------------------------------------------
CREATE TABLE public.reminder_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
  sent_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_reminder_logs_user_date UNIQUE (user_id, reminder_date)
);

CREATE INDEX idx_reminder_logs_user_date
  ON public.reminder_logs(user_id, reminder_date DESC);
