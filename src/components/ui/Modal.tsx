import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  size?: 'sm' | 'md' | 'lg'
  closeOnBackdrop?: boolean
}

const maxWidthBySize = {
  sm: 'min(440px, calc(100vw - 24px))',
  md: 'min(580px, calc(100vw - 24px))',
  lg: 'min(740px, calc(100vw - 24px))',
}

/**
 * Accessible modal using the native HTML <dialog> element:
 * - showModal() provides top-layer rendering, inert background, focus trap & Esc dismissal.
 * - closedby="any" + pointer-bounds fallback handles light dismiss across all browsers.
 * - CSS overscroll-behavior: contain prevents scroll chaining without locking body overflow.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = 'md',
  closeOnBackdrop = true,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  // Progressive enhancement fallback for browsers without <dialog closedby> (e.g., Safari)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || !closeOnBackdrop) return
    if ('closedBy' in HTMLDialogElement.prototype) return

    let pressedOutside = false
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e)
    }
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close()
      }
      pressedOutside = false
    }

    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [closeOnBackdrop])

  const dialogClosedByProps = {
    closedby: closeOnBackdrop ? 'any' : 'closerequest',
  } as Record<string, string>

  return (
    <dialog
      ref={dialogRef}
      {...dialogClosedByProps}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      style={{ maxWidth: maxWidthBySize[size] }}
      className={cn(
        'm-auto open:flex open:flex-col overflow-hidden p-0',
        'max-sm:max-w-[calc(100vw-16px)] max-sm:max-h-[calc(100dvh-16px)]'
      )}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = ''
        }
        onClose()
      }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h1 id={titleId} className="font-display text-xl font-bold text-text-primary leading-snug">
            {title}
          </h1>
          {description && (
            <p id={descId} className="mt-1 text-sm text-text-secondary">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Tutup dialog"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-text-secondary hover:bg-surface-raised hover:text-text-primary cursor-pointer transition-colors"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="overflow-y-auto px-5 py-4">{children}</div>
    </dialog>
  )
}
