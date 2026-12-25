import { X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react'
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

let cachedCanTransitionDisplay: boolean | undefined

function canTransitionDisplay(): boolean {
  if (cachedCanTransitionDisplay !== undefined) return cachedCanTransitionDisplay
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false
  }
  const probe = document.createElement('div')
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;'
  document.body.appendChild(probe)
  void getComputedStyle(probe).display
  probe.style.display = 'none'
  cachedCanTransitionDisplay = getComputedStyle(probe).display === 'block'
  probe.remove()
  return cachedCanTransitionDisplay
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay())
}

async function closeDialogSmoothly(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '')
    const animations = dialog.getAnimations({ subtree: true })
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => window.setTimeout(resolve, 650)),
      ])
    }
    if (!dialog.hasAttribute('data-closing')) return
    dialog.removeAttribute('data-closing')
  }
  if (dialog.open) {
    dialog.close()
  }
}

/**
 * Accessible native <dialog> modal with smooth top-layer entry & exit transitions:
 * - Uses @starting-style + overlay + allow-discrete in Chromium.
 * - Uses data-closing fallback so Firefox/Safari also animate smoothly on exit.
 * - Preserves native focus trap, inert background, and Esc handling.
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

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    void closeDialogSmoothly(dialog)
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.removeAttribute('data-closing')
      dialog.showModal()
    } else if (!open && dialog.open) {
      void closeDialogSmoothly(dialog)
    }
  }, [open])

  // Intercept Esc so browsers without native discrete exit still animate out
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const onCancel = (e: Event) => {
      if (!supportsTopLayerExit()) {
        e.preventDefault()
        void closeDialogSmoothly(dialog)
      }
    }
    dialog.addEventListener('cancel', onCancel)
    return () => dialog.removeEventListener('cancel', onCancel)
  }, [])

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
        void closeDialogSmoothly(dialog)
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
          dialogRef.current.removeAttribute('data-closing')
        }
        onClose()
      }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h1 id={titleId} className="font-display-italic text-2xl font-semibold text-text-primary leading-snug">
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
          onClick={requestClose}
          aria-label="Tutup dialog"
          className="es-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-raised hover:text-text-primary cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="overflow-y-auto px-5 py-4">{children}</div>
    </dialog>
  )
}
