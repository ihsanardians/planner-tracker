import { Clock, Edit3, Flame, History, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAppData, useAuth } from '@/app/providers'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, Skeleton } from '@/components/ui/EmptyState'
import { FieldWrapper, Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { addDays, formatDisplayDate, getWeekBounds } from '@/lib/date'
import { deleteActivity } from '@/services/activityService'
import type { Activity } from '@/types/database'

type DatePreset = 'all' | 'today' | 'week' | 'month' | 'last30' | 'custom'

export function ActivityHistoryPage() {
  const { user } = useAuth()
  const {
    loading,
    plans,
    activities,
    todayStr,
    refreshAll,
    openQuickActivity,
  } = useAppData()
  const { showToast } = useToast()
  const [searchParams] = useSearchParams()

  const [preset, setPreset] = useState<DatePreset>('all')
  const [customStart, setCustomStart] = useState(addDays(todayStr, -30))
  const [customEnd, setCustomEnd] = useState(todayStr)
  const [planFilter, setPlanFilter] = useState<string>('all')
  const [milestoneFilter, setMilestoneFilter] = useState<string>('all')
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc')
  const [page, setPage] = useState(1)
  const [deleting, setDeleting] = useState<Activity | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const pageSize = 20

  const planLookup = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans])
  const milestoneLookup = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of plans) {
      for (const m of p.milestones) {
        map.set(m.id, m.title)
      }
    }
    return map
  }, [plans])

  const availableMilestones = useMemo(() => {
    if (planFilter === 'all' || planFilter === 'general') return []
    return planLookup.get(planFilter)?.milestones ?? []
  }, [planFilter, planLookup])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const { week_start, week_end } = getWeekBounds(todayStr)
    const monthPrefix = todayStr.slice(0, 7)
    const last30Start = addDays(todayStr, -29)

    const items = activities.filter((act) => {
      if (preset === 'today' && act.activity_date !== todayStr) return false
      if (preset === 'week' && (act.activity_date < week_start || act.activity_date > week_end)) return false
      if (preset === 'month' && !act.activity_date.startsWith(monthPrefix)) return false
      if (preset === 'last30' && act.activity_date < last30Start) return false
      if (preset === 'custom') {
        if (customStart && act.activity_date < customStart) return false
        if (customEnd && act.activity_date > customEnd) return false
      }

      if (planFilter === 'general' && act.plan_id !== null) return false
      if (planFilter !== 'all' && planFilter !== 'general' && act.plan_id !== planFilter) return false
      if (milestoneFilter !== 'all' && act.milestone_id !== milestoneFilter) return false

      if (q) {
        const hay = `${act.title} ${act.result} ${act.note ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }

      return true
    })

    items.sort((a, b) =>
      sortOrder === 'desc'
        ? b.activity_date.localeCompare(a.activity_date) || b.created_at.localeCompare(a.created_at)
        : a.activity_date.localeCompare(b.activity_date) || a.created_at.localeCompare(b.created_at)
    )

    return items
  }, [activities, preset, customStart, customEnd, planFilter, milestoneFilter, query, sortOrder, todayStr])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleDelete = async () => {
    if (!user || !deleting) return
    setDeleteLoading(true)
    try {
      await deleteActivity(user.id, deleting.id)
      await refreshAll({ silent: true })
      showToast('Aktivitas dihapus.', 'success')
      setDeleting(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus aktivitas.', 'error')
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
            Log Harian
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-text-primary sm:text-4xl">
            Riwayat Aktivitas
          </h1>
          <p className="mt-1.5 text-sm text-text-secondary">
            Telusuri seluruh aktivitas yang tercatat berdasarkan tanggal, plan, milestone, atau kata kunci.
          </p>
        </div>
        <Button variant="primary" onClick={() => openQuickActivity()}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Catat Aktivitas
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <FieldWrapper label="Cari Aktivitas" htmlFor="hist-search">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral"
                aria-hidden="true"
              />
              <Input
                id="hist-search"
                placeholder="Judul atau hasil..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
                className="h-10 pl-9 text-sm"
              />
            </div>
          </FieldWrapper>

          <FieldWrapper label="Rentang Waktu" htmlFor="hist-preset">
            <Select
              id="hist-preset"
              value={preset}
              onChange={(e) => {
                setPreset(e.target.value as DatePreset)
                setPage(1)
              }}
              className="h-10 text-sm"
            >
              <option value="all">Semua tanggal</option>
              <option value="today">Hari ini</option>
              <option value="week">Minggu ini</option>
              <option value="month">Bulan ini</option>
              <option value="last30">30 hari terakhir</option>
              <option value="custom">Rentang kustom</option>
            </Select>
          </FieldWrapper>

          <FieldWrapper label="Plan" htmlFor="hist-plan">
            <Select
              id="hist-plan"
              value={planFilter}
              onChange={(e) => {
                setPlanFilter(e.target.value)
                setMilestoneFilter('all')
                setPage(1)
              }}
              className="h-10 text-sm"
            >
              <option value="all">Semua plan</option>
              <option value="general">Hanya aktivitas umum</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </FieldWrapper>

          <FieldWrapper label="Urutan" htmlFor="hist-sort">
            <Select
              id="hist-sort"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'desc' | 'asc')}
              className="h-10 text-sm"
            >
              <option value="desc">Terbaru dahulu</option>
              <option value="asc">Terlama dahulu</option>
            </Select>
          </FieldWrapper>
        </div>

        {(preset === 'custom' || availableMilestones.length > 0) && (
          <div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-3">
            {preset === 'custom' && (
              <>
                <FieldWrapper label="Dari" htmlFor="hist-from">
                  <Input
                    id="hist-from"
                    type="date"
                    value={customStart}
                    onChange={(e) => {
                      setCustomStart(e.target.value)
                      setPage(1)
                    }}
                    className="h-10 text-sm"
                  />
                </FieldWrapper>
                <FieldWrapper label="Sampai" htmlFor="hist-to">
                  <Input
                    id="hist-to"
                    type="date"
                    value={customEnd}
                    onChange={(e) => {
                      setCustomEnd(e.target.value)
                      setPage(1)
                    }}
                    className="h-10 text-sm"
                  />
                </FieldWrapper>
              </>
            )}
            {availableMilestones.length > 0 && (
              <FieldWrapper label="Milestone" htmlFor="hist-ms">
                <Select
                  id="hist-ms"
                  value={milestoneFilter}
                  onChange={(e) => {
                    setMilestoneFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-10 text-sm"
                >
                  <option value="all">Semua milestone</option>
                  {availableMilestones.map((ms) => (
                    <option key={ms.id} value={ms.id}>
                      Bulan {ms.period_index}: {ms.title}
                    </option>
                  ))}
                </Select>
              </FieldWrapper>
            )}
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between text-xs text-text-secondary">
        <span className="tabular-nums">Menampilkan {filtered.length} aktivitas</span>
        {totalPages > 1 && (
          <span className="tabular-nums">
            Halaman {safePage} dari {totalPages}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : paginated.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="Tidak ada aktivitas ditemukan"
          description="Coba ubah filter tanggal/plan atau catat aktivitas baru sekarang."
          action={
            <Button variant="secondary" onClick={() => openQuickActivity()}>
              Catat Aktivitas
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {/* Responsive Desktop Table */}
          <div className="hidden overflow-x-auto rounded-[12px] border border-border bg-surface md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-raised text-xs uppercase tracking-wide text-text-secondary">
                  <th className="px-4 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Aktivitas & Hasil</th>
                  <th className="px-4 py-3 font-semibold">Plan / Milestone</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginated.map((act) => {
                  const linkedPlan = act.plan_id ? planLookup.get(act.plan_id) : null
                  const linkedMs = act.milestone_id ? milestoneLookup.get(act.milestone_id) : null
                  return (
                    <tr key={act.id} className="hover:bg-surface-raised/60 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap align-top text-xs text-text-secondary">
                        {formatDisplayDate(act.activity_date, { shortMonth: true })}
                        {act.duration_minutes !== null && (
                          <div className="mt-1 inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {act.duration_minutes} mnt
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-semibold text-text-primary">{act.title}</p>
                        <p className="mt-0.5 text-xs text-text-secondary whitespace-pre-line line-clamp-3">
                          {act.result}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-xs">
                        {linkedPlan ? (
                          <>
                            <p className="font-semibold text-text-primary">{linkedPlan.title}</p>
                            {linkedMs && <p className="text-text-secondary">{linkedMs}</p>}
                          </>
                        ) : (
                          <span className="text-text-secondary">Aktivitas umum</span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {act.counts_for_streak ? (
                          <Badge tone="success">
                            <Flame className="h-3 w-3" aria-hidden="true" />
                            Streak
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Umum</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openQuickActivity({ editingActivity: act })}
                          aria-label={`Edit ${act.title}`}
                          className="mr-1 inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-text-secondary hover:bg-surface-raised hover:text-text-primary cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(act)}
                          aria-label={`Hapus ${act.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-text-secondary hover:bg-surface-raised hover:text-error-text cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <ul className="flex flex-col gap-3 md:hidden">
            {paginated.map((act) => {
              const linkedPlan = act.plan_id ? planLookup.get(act.plan_id) : null
              return (
                <li key={act.id}>
                  <Card className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-text-secondary">
                          {formatDisplayDate(act.activity_date, { shortMonth: true })}
                        </span>
                        {act.counts_for_streak ? (
                          <Badge tone="success">Streak</Badge>
                        ) : (
                          <Badge tone="neutral">Umum</Badge>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => openQuickActivity({ editingActivity: act })}
                          aria-label={`Edit ${act.title}`}
                          className="p-1.5 text-text-secondary cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(act)}
                          aria-label={`Hapus ${act.title}`}
                          className="p-1.5 text-text-secondary hover:text-error-text cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 text-base font-semibold text-text-primary">{act.title}</p>
                    <p className="mt-1 text-sm text-text-secondary whitespace-pre-line">{act.result}</p>
                    <p className="mt-2 text-xs text-text-secondary">
                      {linkedPlan ? linkedPlan.title : 'Aktivitas umum'}
                      {act.duration_minutes !== null ? ` · ${act.duration_minutes} menit` : ''}
                    </p>
                  </Card>
                </li>
              )
            })}
          </ul>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Hapus aktivitas ini?"
        description={`Aktivitas "${deleting?.title ?? ''}" akan dihapus dari riwayat.`}
        destructive
        confirmLabel="Hapus"
        loading={deleteLoading}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
