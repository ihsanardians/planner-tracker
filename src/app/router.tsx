import { Loader2 } from 'lucide-react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { useAppData, useAuth } from '@/app/providers'
import { AppShell } from '@/components/layout/AppShell'
import { AchievementsPage } from '@/pages/AchievementsPage'
import { ActivityHistoryPage } from '@/pages/ActivityHistoryPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { LoginPage } from '@/pages/LoginPage'
import { OnboardingPage } from '@/pages/OnboardingPage'
import { PlanDetailPage } from '@/pages/PlanDetailPage'
import { PlansPage } from '@/pages/PlansPage'
import { ReviewsPage } from '@/pages/ReviewsPage'
import { SettingsPage } from '@/pages/SettingsPage'

function FullPageLoader() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-bg text-text-secondary">
      <Loader2 className="h-6 w-6 animate-spin" aria-label="Memuat..." />
    </div>
  )
}

function ProtectedRoute() {
  const { user, loading: authLoading } = useAuth()
  const { loading: dataLoading, settings, scheduleHistory } = useAppData()

  if (authLoading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />
  if (dataLoading) return <FullPageLoader />

  // First-time onboarding redirect when neither completed flag nor schedule exists
  const needsOnboarding =
    settings !== null && !settings.onboarding_completed && scheduleHistory.length === 0
  if (needsOnboarding) {
    return <Navigate to="/onboarding" replace />
  }

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}

function OnboardingGuard() {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />
  return <OnboardingPage />
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/onboarding" element={<OnboardingGuard />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/plans/:planId" element={<PlanDetailPage />} />
          <Route path="/history" element={<ActivityHistoryPage />} />
          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
