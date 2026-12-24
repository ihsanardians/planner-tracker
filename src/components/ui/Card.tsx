import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean
  selected?: boolean
}

export function Card({ className, interactive = false, selected = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'es-card p-4',
        interactive && 'es-card-interactive',
        selected && 'es-card-selected',
        className
      )}
      {...props}
    />
  )
}
