-- Planner Tracker — Row Level Security Policies & Trusted Server-Side Logic (v1.0)
-- Ensures clients cannot spoof user_id, counts_for_streak, xp_delta, or achievements.

-- ---------------------------------------------------------------------------
-- 1. Enable RLS on all tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_schedule_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestone_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_logs ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (id = auth.uid());
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- user_settings
CREATE POLICY "user_settings_select_own" ON public.user_settings
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "user_settings_insert_own" ON public.user_settings
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "user_settings_update_own" ON public.user_settings
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- user_schedule_history
CREATE POLICY "schedule_history_select_own" ON public.user_schedule_history
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "schedule_history_insert_own" ON public.user_schedule_history
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "schedule_history_update_own" ON public.user_schedule_history
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "schedule_history_delete_own" ON public.user_schedule_history
  FOR DELETE USING (user_id = auth.uid());

-- plans
CREATE POLICY "plans_select_own" ON public.plans
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "plans_insert_own" ON public.plans
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "plans_update_own" ON public.plans
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "plans_delete_own" ON public.plans
  FOR DELETE USING (user_id = auth.uid());

-- milestones
CREATE POLICY "milestones_select_own" ON public.milestones
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "milestones_insert_own" ON public.milestones
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "milestones_update_own" ON public.milestones
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "milestones_delete_own" ON public.milestones
  FOR DELETE USING (user_id = auth.uid());

-- milestone_items
CREATE POLICY "milestone_items_select_own" ON public.milestone_items
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "milestone_items_insert_own" ON public.milestone_items
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "milestone_items_update_own" ON public.milestone_items
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "milestone_items_delete_own" ON public.milestone_items
  FOR DELETE USING (user_id = auth.uid());

-- activities
CREATE POLICY "activities_select_own" ON public.activities
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "activities_insert_own" ON public.activities
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "activities_update_own" ON public.activities
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "activities_delete_own" ON public.activities
  FOR DELETE USING (user_id = auth.uid());

-- reviews
CREATE POLICY "reviews_select_own" ON public.reviews
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "reviews_insert_own" ON public.reviews
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "reviews_update_own" ON public.reviews
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "reviews_delete_own" ON public.reviews
  FOR DELETE USING (user_id = auth.uid());

-- xp_events: READ-ONLY for authenticated users (mutations only via trusted triggers/RPC)
CREATE POLICY "xp_events_select_own" ON public.xp_events
  FOR SELECT USING (user_id = auth.uid());

-- achievement_definitions: READ-ONLY catalog for authenticated users
CREATE POLICY "achievement_definitions_select_auth" ON public.achievement_definitions
  FOR SELECT TO authenticated USING (TRUE);

-- user_achievements: READ-ONLY for authenticated users (unlocked via trusted triggers/RPC)
CREATE POLICY "user_achievements_select_own" ON public.user_achievements
  FOR SELECT USING (user_id = auth.uid());

-- reminder_logs: READ-ONLY for authenticated users (written by private reminder scheduler)
CREATE POLICY "reminder_logs_select_own" ON public.reminder_logs
  FOR SELECT USING (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. Trusted Triggers: Initialize profile & settings on new auth user
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. Trusted Helper: Idempotent XP and Achievement awards
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.internal_award_xp(
  p_user_id UUID,
  p_event_key TEXT,
  p_event_type TEXT,
  p_xp_delta INTEGER,
  p_source_id UUID DEFAULT NULL,
  p_activity_date DATE DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.xp_events (user_id, event_key, event_type, source_id, activity_date, xp_delta)
  VALUES (p_user_id, p_event_key, p_event_type, p_source_id, p_activity_date, p_xp_delta)
  ON CONFLICT (user_id, event_key) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.internal_unlock_achievement(
  p_user_id UUID,
  p_code TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_achievements (user_id, achievement_code)
  VALUES (p_user_id, p_code)
  ON CONFLICT (user_id, achievement_code) DO NOTHING;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Activities: Validate & compute counts_for_streak server-side
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_and_compute_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tz TEXT;
  v_today DATE;
  v_plan_eligible BOOLEAN := FALSE;
BEGIN
  SELECT COALESCE(timezone, 'Asia/Jakarta') INTO v_tz
  FROM public.user_settings
  WHERE user_id = NEW.user_id;

  IF v_tz IS NULL THEN
    v_tz := 'Asia/Jakarta';
  END IF;

  v_today := (NOW() AT TIME ZONE v_tz)::DATE;

  IF NEW.activity_date > v_today THEN
    RAISE EXCEPTION 'Tanggal aktivitas tidak boleh di masa depan (% > %).', NEW.activity_date, v_today;
  END IF;

  IF NEW.plan_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.plans p
      WHERE p.id = NEW.plan_id
        AND p.user_id = NEW.user_id
        AND p.status IN ('active', 'completed')
        AND NEW.activity_date BETWEEN p.start_date AND p.end_date
    ) INTO v_plan_eligible;
  END IF;

  NEW.counts_for_streak := v_plan_eligible;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_activities_before_write
  BEFORE INSERT OR UPDATE OF plan_id, milestone_id, activity_date
  ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.validate_and_compute_activity();

CREATE OR REPLACE FUNCTION public.award_activity_rewards()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.counts_for_streak THEN
    PERFORM public.internal_award_xp(
      NEW.user_id,
      'daily_activity:' || NEW.activity_date::TEXT,
      'daily_activity',
      10,
      NEW.id,
      NEW.activity_date
    );
    PERFORM public.internal_unlock_achievement(NEW.user_id, 'first_activity_logged');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_activities_after_write
  AFTER INSERT OR UPDATE OF plan_id, activity_date, counts_for_streak
  ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.award_activity_rewards();

-- ---------------------------------------------------------------------------
-- 5. Milestone items (tasks): Idempotent +5 XP on first completion
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.award_task_rewards()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.item_type = 'task' AND NEW.is_completed THEN
    PERFORM public.internal_award_xp(
      NEW.user_id,
      'task_completed:' || NEW.id::TEXT,
      'task_completed',
      5,
      NEW.id,
      NULL
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_milestone_items_after_write
  AFTER INSERT OR UPDATE OF is_completed
  ON public.milestone_items
  FOR EACH ROW EXECUTE FUNCTION public.award_task_rewards();

-- ---------------------------------------------------------------------------
-- 6. Milestones: Idempotent +50 XP on first achieved status
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.award_milestone_rewards()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'achieved' THEN
    PERFORM public.internal_award_xp(
      NEW.user_id,
      'milestone_achieved:' || NEW.id::TEXT,
      'milestone_achieved',
      50,
      NEW.id,
      NULL
    );
    PERFORM public.internal_unlock_achievement(NEW.user_id, 'first_milestone_achieved');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_milestones_after_write
  AFTER INSERT OR UPDATE OF status
  ON public.milestones
  FOR EACH ROW EXECUTE FUNCTION public.award_milestone_rewards();

-- ---------------------------------------------------------------------------
-- 7. Plans: First plan badge + idempotent +100 XP on first completion
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.award_plan_rewards()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.internal_unlock_achievement(NEW.user_id, 'first_plan_created');
  END IF;

  IF NEW.status = 'completed' THEN
    PERFORM public.internal_award_xp(
      NEW.user_id,
      'plan_completed:' || NEW.id::TEXT,
      'plan_completed',
      100,
      NEW.id,
      NULL
    );
    PERFORM public.internal_unlock_achievement(NEW.user_id, 'first_plan_completed');
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_plans_after_write
  AFTER INSERT OR UPDATE OF status
  ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.award_plan_rewards();

-- ---------------------------------------------------------------------------
-- 8. Server-side streak badge evaluator (no spoofable client parameters)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.evaluate_my_streak_badges()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_tz TEXT := 'Asia/Jakarta';
  v_today DATE;
  v_min_date DATE;
  v_d DATE;
  v_iso_dow SMALLINT;
  v_active_days SMALLINT[];
  v_has_plan BOOLEAN;
  v_has_activity BOOLEAN;
  v_current INTEGER := 0;
  v_best INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT COALESCE(timezone, 'Asia/Jakarta') INTO v_tz
  FROM public.user_settings
  WHERE user_id = v_user_id;

  v_today := (NOW() AT TIME ZONE v_tz)::DATE;

  SELECT MIN(start_date) INTO v_min_date
  FROM public.plans
  WHERE user_id = v_user_id AND status IN ('active', 'completed');

  IF v_min_date IS NULL OR v_min_date > v_today THEN
    RETURN 0;
  END IF;

  v_d := v_min_date;
  WHILE v_d <= v_today LOOP
    SELECT h.active_weekdays INTO v_active_days
    FROM public.user_schedule_history h
    WHERE h.user_id = v_user_id AND h.effective_from <= v_d
    ORDER BY h.effective_from DESC
    LIMIT 1;

    IF v_active_days IS NULL THEN
      v_active_days := ARRAY[1, 2, 3, 4, 5]::SMALLINT[];
    END IF;

    v_iso_dow := EXTRACT(ISODOW FROM v_d)::SMALLINT;

    SELECT EXISTS (
      SELECT 1 FROM public.plans p
      WHERE p.user_id = v_user_id
        AND p.status IN ('active', 'completed')
        AND v_d BETWEEN p.start_date AND p.end_date
    ) INTO v_has_plan;

    IF v_has_plan AND v_iso_dow = ANY(v_active_days) THEN
      SELECT EXISTS (
        SELECT 1 FROM public.activities a
        WHERE a.user_id = v_user_id
          AND a.activity_date = v_d
          AND a.counts_for_streak = TRUE
      ) INTO v_has_activity;

      IF v_has_activity THEN
        v_current := v_current + 1;
        IF v_current > v_best THEN
          v_best := v_current;
        END IF;
      ELSIF v_d < v_today THEN
        v_current := 0;
      END IF;
    END IF;

    v_d := v_d + 1;
  END LOOP;

  IF v_best >= 7 THEN
    PERFORM public.internal_unlock_achievement(v_user_id, 'streak_7');
  END IF;
  IF v_best >= 30 THEN
    PERFORM public.internal_unlock_achievement(v_user_id, 'streak_30');
  END IF;
  IF v_best >= 60 THEN
    PERFORM public.internal_unlock_achievement(v_user_id, 'streak_60');
  END IF;
  IF v_best >= 100 THEN
    PERFORM public.internal_unlock_achievement(v_user_id, 'streak_100');
  END IF;

  RETURN v_best;
END;
$$;

-- Restrict RPC execution strictly to authenticated users
REVOKE ALL ON FUNCTION public.internal_award_xp(UUID, TEXT, TEXT, INTEGER, UUID, DATE) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.internal_unlock_achievement(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.evaluate_my_streak_badges() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluate_my_streak_badges() TO authenticated;
