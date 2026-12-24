import {
  Award,
  CalendarCheck2,
  ClipboardCheck,
  History,
  LogOut,
  Menu,
  Plus,
  Settings,
  Target,
  X,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAppData, useAuth } from '@/app/providers'
import { QuickActivityModal } from '@/components/activity/QuickActivityModal'
import { Button } from '@/components/ui/Button'
import { LABELS } from '@/lib/i18n'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: typeof CalendarCheck2
  mobilePrimary?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: LABELS.nav.dashboard, icon: CalendarCheck2, mobilePrimary: true },
  { to: '/plans', label: LABELS.nav.plans, icon: Target, mobilePrimary: true },
  { to: '/history', label: LABELS.nav.history, icon: History, mobilePrimary: true },
  { to: '/reviews', label: LABELS.nav.reviews, icon: ClipboardCheck, mobilePrimary: true },
  { to: '/achievements', label: LABELS.nav.achievements, icon: Award },
  { to: '/settings', label: LABELS.nav.settings, icon: Settings },
]

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth()
  const { profile, levelInfo, openQuickActivity } = useAppData()
  const location = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null)
  const mobileMenuOpen = mobileMenuPath === location.pathname

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'Pengguna'
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

  return (
    <div className="min-h-svh bg-bg text-text-primary lg:grid lg:grid-cols-[256px_1fr]">
      {/* Desktop Sidebar (256px per Ember Studio) */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col border-r border-border bg-surface">
        <div className="flex items-center gap-2.5 border-b border-border px-5 py-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-primary text-on-primary">
            <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg font-bold leading-none text-text-primary truncate">
              {LABELS.appName}
            </p>
            <p className="mt-1 text-xs text-text-secondary truncate">Produktivitas Harian</p>
          </div>
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      cn(
                        'relative flex items-center gap-3 rounded-[8px] px-3 py-2.5 text-sm font-semibold transition-colors duration-150',
                        isActive
                          ? 'bg-primary-soft text-primary'
                          : 'text-text-secondary hover:bg-surface-raised hover:text-text-primary'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-primary"
                            aria-hidden="true"
                          />
                        )}
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              )
            })}
          </ul>

          {/* Secondary global shortcut — dashboard keeps the prominent terracotta CTA */}
          <div className="mt-6 border-t border-border pt-4">
            <Button
              variant={location.pathname === '/' ? 'secondary' : 'primary'}
              size="md"
              className="w-full"
              onClick={() => openQuickActivity()}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {LABELS.nav.quickActivity}
            </Button>
          </div>
        </nav>

        <div className="border-t border-border p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-surface bg-surface-raised text-xs font-semibold text-text-primary">
              {initials || 'PT'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-text-primary">{displayName}</p>
              <p className="truncate text-xs text-text-secondary tabular-nums">
                Level {levelInfo.level} · {levelInfo.totalXp} XP
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label={LABELS.nav.logout}
              title={LABELS.nav.logout}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-text-secondary hover:bg-surface-raised hover:text-text-primary cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-svh min-w-0 flex-col">
        {/* Mobile Header (transparent + backdrop-blur, border on scroll) */}
        <header
          className={cn(
            'sticky top-0 z-30 flex h-14 items-center justify-between gap-3 px-4 backdrop-blur-md transition-colors lg:hidden',
            scrolled ? 'border-b border-border bg-bg/90' : 'bg-bg/70'
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-primary text-on-primary">
              <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-base font-bold text-text-primary truncate">
              {LABELS.appName}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuPath((prev) => (prev === location.pathname ? null : location.pathname))}
            aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-text-primary hover:bg-surface-raised cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {/* Mobile Slide-down Menu for secondary routes */}
        {mobileMenuOpen && (
          <div className="border-b border-border bg-surface px-4 py-3 lg:hidden">
            <nav aria-label="Menu tambahan" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-[8px] px-3 py-2.5 text-sm font-semibold',
                        isActive
                          ? 'bg-primary-soft text-primary'
                          : 'text-text-secondary hover:bg-surface-raised hover:text-text-primary'
                      )
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
              <button
                type="button"
                onClick={() => void signOut()}
                className="mt-2 flex items-center gap-3 rounded-[8px] border-t border-border px-3 pt-3 pb-1 text-sm font-semibold text-error-text cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{LABELS.nav.logout}</span>
              </button>
            </nav>
          </div>
        )}

        {/* Content */}
        <main className="has-bottom-nav mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>

      {/* Mobile Floating Action Button for Quick Activity */}
      <button
        type="button"
        onClick={() => openQuickActivity()}
        aria-label={LABELS.nav.quickActivity}
        className="es-btn-primary fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-40 inline-flex h-12 w-12 items-center justify-center rounded-full shadow-lg lg:hidden cursor-pointer"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
      >
        <ul className="grid grid-cols-4">
          {NAV_ITEMS.filter((i) => i.mobilePrimary).map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors',
                      isActive ? 'text-primary' : 'text-text-secondary'
                    )
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{item.label.split(' ')[0]}</span>
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Global Quick Activity Modal */}
      <QuickActivityModal />
    </div>
  )
}
