import {
  Award,
  CalendarCheck2,
  ClipboardCheck,
  History,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Target,
  X,
} from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAppData, useAuth } from '@/app/providers'
import { QuickActivityModal } from '@/components/activity/QuickActivityModal'
import { Button } from '@/components/ui/Button'
import { LABELS } from '@/lib/i18n'
import {
  applyColorScheme,
  getStoredColorScheme,
  getSystemPrefersDark,
  initThemeSyncListener,
  type ColorSchemePreference,
} from '@/lib/theme'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  mobileLabel: string
  icon: typeof CalendarCheck2
  mobilePrimary?: boolean
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { to: '/', label: LABELS.nav.dashboard, mobileLabel: 'HARI INI', icon: CalendarCheck2, mobilePrimary: true },
  { to: '/plans', label: LABELS.nav.plans, mobileLabel: 'RENCANA', icon: Target, mobilePrimary: true },
  { to: '/history', label: LABELS.nav.history, mobileLabel: 'RIWAYAT', icon: History, mobilePrimary: true },
  { to: '/reviews', label: LABELS.nav.reviews, mobileLabel: 'EVALUASI', icon: ClipboardCheck, mobilePrimary: true },
  { to: '/achievements', label: LABELS.nav.achievements, mobileLabel: 'BADGE', icon: Award },
]

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth()
  const { profile, levelInfo, openQuickActivity } = useAppData()
  const location = useLocation()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [colorScheme, setColorScheme] = useState<ColorSchemePreference>(getStoredColorScheme)
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark)

  const mobileMenuOpen = mobileMenuPath === location.pathname
  const isDarkRendered = colorScheme === 'dark' || (colorScheme === 'system' && systemDark)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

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

  const handleToggleTheme = () => {
    const next: ColorSchemePreference = isDarkRendered ? 'light' : 'dark'
    setColorScheme(next)
    applyColorScheme(next)
  }

  const handleSearch = (e: FormEvent) => {
    e.preventDefault()
    const q = searchTerm.trim()
    navigate(q ? `/history?q=${encodeURIComponent(q)}` : '/history')
  }

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'Pengguna'
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

  return (
    <div className="min-h-svh bg-bg text-text-primary lg:grid lg:grid-cols-[248px_1fr]">
      {/* Desktop Sidebar — Tactile Atelier Blush-Cream */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col border-r border-border bg-sidebar">
        <div className="px-6 pt-7 pb-6">
          <Link to="/" className="block">
            <p className="font-display text-[22px] font-bold leading-tight text-text-primary">
              {LABELS.appName}
            </p>
            <p className="mt-0.5 text-xs text-text-secondary">Personal Studio</p>
          </Link>
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-3 py-2">
          <ul className="flex flex-col gap-1">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      cn(
                        'es-press relative flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 text-sm font-semibold',
                        isActive
                          ? 'bg-primary-soft/60 text-primary'
                          : 'text-text-secondary hover:bg-surface-raised/60 hover:text-text-primary'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                        {isActive && (
                          <span
                            className="absolute right-[-12px] top-1.5 bottom-1.5 w-[3px] rounded-full bg-primary"
                            aria-hidden="true"
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Bottom CTA & Settings matching Ember Studio reference */}
        <div className="flex flex-col gap-4 px-5 pb-6 pt-3">
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => openQuickActivity()}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {LABELS.nav.quickActivity}
          </Button>

          <div className="flex flex-col gap-1 border-t border-border pt-3">
            <NavLink
              to="/settings"
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-[8px] px-2 py-2 text-sm font-semibold transition-colors',
                  isActive
                    ? 'text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                )
              }
            >
              <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{LABELS.nav.settings}</span>
            </NavLink>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex items-center gap-3 rounded-[8px] px-2 py-2 text-left text-sm font-semibold text-text-secondary hover:text-error-text transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{LABELS.nav.logout}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-svh min-w-0 flex-col">
        {/* Desktop Top Utility Bar */}
        <header
          className={cn(
            'sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 px-8 backdrop-blur-md transition-colors lg:flex',
            scrolled ? 'border-b border-border bg-bg/90' : 'bg-bg/75'
          )}
        >
          <form onSubmit={handleSearch} className="relative w-full max-w-[300px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari aktivitas atau catatan..."
              aria-label="Cari aktivitas"
              className="h-9 w-full rounded-full bg-surface pl-9 pr-4 text-sm text-text-primary placeholder:text-neutral focus:outline-none focus:ring-2 focus:ring-primary/25 transition-shadow"
            />
          </form>

          <div className="flex items-center gap-2">
            <Link
              to="/achievements"
              title={`Level ${levelInfo.level} · ${levelInfo.totalXp} XP`}
              aria-label="Lihat pencapaian"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-text-secondary hover:bg-surface hover:text-primary transition-colors"
            >
              <Award className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDarkRendered ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
              title={isDarkRendered ? 'Mode terang' : 'Mode gelap'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-text-secondary hover:bg-surface hover:text-primary transition-colors cursor-pointer"
            >
              {isDarkRendered ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <Link
              to="/settings"
              title={`${displayName} · Level ${levelInfo.level}`}
              className="ml-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-card-elevated bg-primary-soft text-xs font-semibold text-primary shadow-sm hover:opacity-90 transition-opacity"
            >
              {initials || 'PT'}
            </Link>
          </div>
        </header>

        {/* Mobile Header */}
        <header
          className={cn(
            'sticky top-0 z-30 flex h-14 items-center justify-between gap-3 px-4 backdrop-blur-md transition-colors lg:hidden',
            scrolled ? 'border-b border-border bg-bg/90' : 'bg-bg/80'
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/settings"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-primary-soft text-xs font-semibold text-primary"
            >
              {initials || 'PT'}
            </Link>
            <span className="font-display text-lg font-bold text-primary truncate">
              {LABELS.appName}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDarkRendered ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-text-secondary hover:bg-surface cursor-pointer"
            >
              {isDarkRendered ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() =>
                setMobileMenuPath((prev) => (prev === location.pathname ? null : location.pathname))
              }
              aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-text-primary hover:bg-surface cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>

        {/* Mobile Slide-down Menu (smooth CSS Grid accordion) */}
        <div
          className={cn(
            'es-accordion bg-sidebar lg:hidden',
            mobileMenuOpen ? 'border-b border-border' : 'border-b-0'
          )}
          data-open={mobileMenuOpen ? 'true' : 'false'}
          aria-hidden={!mobileMenuOpen}
        >
          <div>
            <nav aria-label="Menu tambahan" className="flex flex-col gap-1 px-4 py-3">
              {[...PRIMARY_NAV_ITEMS, { to: '/settings', label: LABELS.nav.settings, mobileLabel: 'SETELAN', icon: Settings }].map(
                (item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      tabIndex={mobileMenuOpen ? 0 : -1}
                      className={({ isActive }) =>
                        cn(
                          'es-press flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-semibold',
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
                }
              )}
              <button
                type="button"
                tabIndex={mobileMenuOpen ? 0 : -1}
                onClick={() => void signOut()}
                className="es-press mt-2 flex items-center gap-3 rounded-[10px] border-t border-border px-3 pt-3 pb-1 text-sm font-semibold text-error-text cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{LABELS.nav.logout}</span>
              </button>
            </nav>
          </div>
        </div>

        {/* Main Content Area with gentle route transition */}
        <main className="has-bottom-nav mx-auto w-full max-w-[1200px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
          <div key={location.pathname} className="es-page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Action Button (Quick Activity) */}
      <button
        type="button"
        onClick={() => openQuickActivity()}
        aria-label={LABELS.nav.quickActivity}
        className="es-btn-primary fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-40 inline-flex h-12 w-12 items-center justify-center rounded-full lg:hidden cursor-pointer"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Mobile Bottom Nav — Solid Terracotta Active Pill matching reference */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-border bg-card-elevated/95 px-2 py-2 backdrop-blur-md pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] lg:hidden"
      >
        <ul className="grid grid-cols-4 gap-1">
          {PRIMARY_NAV_ITEMS.filter((i) => i.mobilePrimary).map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'es-press flex flex-col items-center justify-center gap-1 rounded-[12px] py-2 text-[10px] font-semibold tracking-wide',
                      isActive
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'text-text-secondary hover:bg-surface'
                    )
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{item.mobileLabel}</span>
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
