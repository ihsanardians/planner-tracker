import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export type BadgeTone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'error'

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-surface-raised text-text-secondary',
  primary: 'bg-primary text-on-primary',
  accent: 'bg-accent-soft text-accent-text',
  success: 'bg-success-soft text-success-text',
  warning: 'bg-warning-soft text-warning-text',
  error: 'bg-error-soft text-error-text',
}

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
}

export function Badge({ tone = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold leading-none whitespace-nowrap',
        toneClasses[tone],
        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}
