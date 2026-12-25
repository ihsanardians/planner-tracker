-- Planner Tracker — Least-Privilege Grants for Authenticated Role
-- Fixes 403 (Forbidden / 42501 permission denied) on Supabase projects where
-- public schema tables do not auto-grant privileges to the authenticated role.

GRANT USAGE ON SCHEMA public TO authenticated;

-- Defense in depth: remove anon privileges on user tables
REVOKE ALL ON TABLE
  public.profiles,
  public.user_settings,
  public.user_schedule_history,
  public.plans,
  public.milestones,
  public.milestone_items,
  public.activities,
  public.reviews,
  public.xp_events,
  public.achievement_definitions,
  public.user_achievements,
  public.reminder_logs
FROM anon;

-- User profile & settings (owner can read/insert/update)
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_settings TO authenticated;

-- Mutable user-owned data (scoped strictly by RLS user_id = auth.uid())
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.user_schedule_history,
  public.plans,
  public.milestones,
  public.milestone_items,
  public.activities,
  public.reviews
TO authenticated;

-- Server-managed / catalog tables (read-only for authenticated clients)
GRANT SELECT ON TABLE
  public.xp_events,
  public.achievement_definitions,
  public.user_achievements,
  public.reminder_logs
TO authenticated;

-- Trusted RPC
REVOKE ALL ON FUNCTION public.evaluate_my_streak_badges() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluate_my_streak_badges() TO authenticated;

-- Ensure PostgREST reloads schema & privileges immediately
NOTIFY pgrst, 'reload schema';
