import type { Session, User } from '@supabase/supabase-js'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { ToastProvider } from '@/components/ui/Toast'
import { getTodayInTimezone } from '@/lib/date'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { fetchActivities } from '@/services/activityService'
import { fetchPlansWithDetails } from '@/services/planService'
import { fetchReviews } from '@/services/reviewService'
import { calculateLevelFromXp, sumXpEvents, type LevelInfo } from '@/services/rewardService'
import {
  evaluateMyStreakBadges,
  fetchGamificationData,
  fetchUserMeta,
} from '@/services/settingsService'
import { calculateStreak, type StreakResult } from '@/services/streakService'
import type {
  AchievementDefinition,
  Activity,
  PlanWithDetails,
  Profile,
  ReminderLog,
  Review,
  UserAchievement,
  UserScheduleHistory,
  UserSettings,
  XpEvent,
} from '@/types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  loading: boolean
  sessionExpiredMessage: string | null
  clearSessionExpiredMessage: () => void
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return

    let mounted = true
    let hadSession = false

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return
        setSession(data.session)
        hadSession = Boolean(data.session)
        setLoading(false)
      })
      .catch(() => {
        if (mounted) setLoading(false)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return
      if (event === 'SIGNED_OUT' && hadSession) {
        setSessionExpiredMessage(null)
      }
      if (event === 'TOKEN_REFRESHED' && !nextSession && hadSession) {
        setSessionExpiredMessage('Sesi Anda telah berakhir. Silakan masuk kembali.')
      }
      setSession(nextSession)
      hadSession = Boolean(nextSession)
      setLoading(false)
    })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      throw new Error('Supabase belum dikonfigurasi pada file .env.local.')
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      throw new Error(
        error.message === 'Invalid login credentials'
          ? 'Email atau kata sandi tidak sesuai.'
          : error.message
      )
    }
    setSessionExpiredMessage(null)
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      sessionExpiredMessage,
      clearSessionExpiredMessage: () => setSessionExpiredMessage(null),
      signIn,
      signOut,
    }),
    [session, loading, sessionExpiredMessage, signIn, signOut]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export interface QuickActivityModalState {
  open: boolean
  editingActivity: Activity | null
  defaultPlanId: string | null
  defaultMilestoneId: string | null
  defaultDate: string | null
}

interface AppDataContextValue {
  loading: boolean
  error: string | null
  profile: Profile | null
  settings: UserSettings | null
  scheduleHistory: UserScheduleHistory[]
  plans: PlanWithDetails[]
  activities: Activity[]
  reviews: Review[]
  xpEvents: XpEvent[]
  achievementDefs: AchievementDefinition[]
  userAchievements: UserAchievement[]
  reminderLogs: ReminderLog[]
  timezone: string
  todayStr: string
  streak: StreakResult
  levelInfo: LevelInfo
  refreshAll: (options?: { silent?: boolean; evaluateBadges?: boolean }) => Promise<void>
  quickActivityState: QuickActivityModalState
  openQuickActivity: (opts?: Partial<Omit<QuickActivityModalState, 'open'>>) => void
  closeQuickActivity: () => void
}

const AppDataContext = createContext<AppDataContextValue | null>(null)

function formatSupabaseError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'object' && err !== null) {
    const e = err as { message?: string; code?: string; hint?: string }
    if (e.message) {
      const code = e.code ? ` (${e.code})` : ''
      const hint = e.hint ? ` — ${e.hint}` : ''
      return `${e.message}${code}${hint}`
    }
  }
  return 'Gagal memuat data dari Supabase. Coba lagi.'
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [settings, setSettings] = useState<UserSettings | null>(null)
  const [scheduleHistory, setScheduleHistory] = useState<UserScheduleHistory[]>([])
  const [plans, setPlans] = useState<PlanWithDetails[]>([])
  const [activities, setActivities] = useState<Activity[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [xpEvents, setXpEvents] = useState<XpEvent[]>([])
  const [achievementDefs, setAchievementDefs] = useState<AchievementDefinition[]>([])
  const [userAchievements, setUserAchievements] = useState<UserAchievement[]>([])
  const [reminderLogs, setReminderLogs] = useState<ReminderLog[]>([])

  const [quickActivityState, setQuickActivityState] = useState<QuickActivityModalState>({
    open: false,
    editingActivity: null,
    defaultPlanId: null,
    defaultMilestoneId: null,
    defaultDate: null,
  })

  const refreshAll = useCallback(
    async (options?: { silent?: boolean; evaluateBadges?: boolean }) => {
      if (!user) {
        setLoading(false)
        return
      }
      if (!options?.silent) {
        setLoading(true)
      }
      setError(null)
      try {
        if (options?.evaluateBadges) {
          await evaluateMyStreakBadges()
        }
        const [meta, plansData, activitiesData, reviewsData, gamification] = await Promise.all([
          fetchUserMeta(user.id),
          fetchPlansWithDetails(user.id),
          fetchActivities(user.id),
          fetchReviews(user.id),
          fetchGamificationData(user.id),
        ])

        setProfile(meta.profile)
        setSettings(meta.settings)
        setScheduleHistory(meta.scheduleHistory)
        setPlans(plansData)
        setActivities(activitiesData)
        setReviews(reviewsData)
        setXpEvents(gamification.xpEvents)
        setAchievementDefs(gamification.achievementDefs)
        setUserAchievements(gamification.userAchievements)
        setReminderLogs(gamification.reminderLogs)
      } catch (err) {
        setError(formatSupabaseError(err))
      } finally {
        setLoading(false)
      }
    },
    [user]
  )

  useEffect(() => {
    if (!user) return
    let active = true
    const loadInitial = async () => {
      try {
        const [meta, plansData, activitiesData, reviewsData, gamification] = await Promise.all([
          fetchUserMeta(user.id),
          fetchPlansWithDetails(user.id),
          fetchActivities(user.id),
          fetchReviews(user.id),
          fetchGamificationData(user.id),
        ])
        if (!active) return
        setProfile(meta.profile)
        setSettings(meta.settings)
        setScheduleHistory(meta.scheduleHistory)
        setPlans(plansData)
        setActivities(activitiesData)
        setReviews(reviewsData)
        setXpEvents(gamification.xpEvents)
        setAchievementDefs(gamification.achievementDefs)
        setUserAchievements(gamification.userAchievements)
        setReminderLogs(gamification.reminderLogs)
        setError(null)
      } catch (err) {
        if (!active) return
        setError(formatSupabaseError(err))
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadInitial()
    return () => {
      active = false
    }
  }, [user])

  const timezone = settings?.timezone || 'Asia/Jakarta'
  const todayStr = getTodayInTimezone(timezone)

  const streak = useMemo(
    () =>
      calculateStreak({
        todayStr,
        plans,
        activities,
        scheduleHistory,
      }),
    [todayStr, plans, activities, scheduleHistory]
  )

  const levelInfo = useMemo(() => calculateLevelFromXp(sumXpEvents(xpEvents)), [xpEvents])

  const openQuickActivity = useCallback(
    (opts?: Partial<Omit<QuickActivityModalState, 'open'>>) => {
      setQuickActivityState({
        open: true,
        editingActivity: opts?.editingActivity ?? null,
        defaultPlanId: opts?.defaultPlanId ?? null,
        defaultMilestoneId: opts?.defaultMilestoneId ?? null,
        defaultDate: opts?.defaultDate ?? null,
      })
    },
    []
  )

  const closeQuickActivity = useCallback(() => {
    setQuickActivityState((prev) => ({
      ...prev,
      open: false,
      editingActivity: null,
      defaultPlanId: null,
      defaultMilestoneId: null,
      defaultDate: null,
    }))
  }, [])

  const value = useMemo<AppDataContextValue>(
    () => ({
      loading: user ? loading : false,
      error: user ? error : null,
      profile: user ? profile : null,
      settings: user ? settings : null,
      scheduleHistory: user ? scheduleHistory : [],
      plans: user ? plans : [],
      activities: user ? activities : [],
      reviews: user ? reviews : [],
      xpEvents: user ? xpEvents : [],
      achievementDefs: user ? achievementDefs : [],
      userAchievements: user ? userAchievements : [],
      reminderLogs: user ? reminderLogs : [],
      timezone,
      todayStr,
      streak,
      levelInfo,
      refreshAll,
      quickActivityState,
      openQuickActivity,
      closeQuickActivity,
    }),
    [
      user,
      loading,
      error,
      profile,
      settings,
      scheduleHistory,
      plans,
      activities,
      reviews,
      xpEvents,
      achievementDefs,
      userAchievements,
      reminderLogs,
      timezone,
      todayStr,
      streak,
      levelInfo,
      refreshAll,
      quickActivityState,
      openQuickActivity,
      closeQuickActivity,
    ]
  )

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext)
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider')
  return ctx
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppDataProvider>{children}</AppDataProvider>
      </AuthProvider>
    </ToastProvider>
  )
}
