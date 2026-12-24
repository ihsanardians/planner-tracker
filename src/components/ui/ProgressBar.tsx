import { cn } from '@/lib/utils'

export interface ProgressBarProps {
  value: number | null // null displays "Not set"
  label?: string
  showValue?: boolean
  className?: string
  barClassName?: string
}

export function ProgressBar({
  value,
  label,
  showValue = true,
  className,
  barClassName,
}: ProgressBarProps) {
  const safeVal = value === null ? 0 : Math.max(0, Math.min(100, Math.round(value)))

  return (
    <div className={cn('w-full', className)}>
      {(label || showValue) && (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-text-secondary">
          <span className="truncate">{label}</span>
          {showValue && (
            <span className="font-semibold text-text-primary tabular-nums">
              {value === null ? 'Belum diatur' : `${safeVal}%`}
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value === null ? undefined : safeVal}
        aria-label={label ?? 'Progres'}
        className={cn('h-1 w-full overflow-hidden rounded-full bg-track', barClassName)}
      >
        <div
          className="es-progress-fill h-full rounded-full bg-primary"
          style={{ width: `${safeVal}%` }}
        />
      </div>
    </div>
  )
}
