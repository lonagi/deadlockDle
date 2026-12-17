import { useEffect, useRef, type ReactNode } from 'react'
import { IconClose } from './icons'
import { useI18n } from '../lib/i18n'

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}

export function Modal({ open, title, onClose, children, wide }: ModalProps) {
  const { t } = useI18n()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="dd-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        className={`dd-modal${wide ? ' dd-modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <header className="dd-modal__header">
          <h2 className="dd-modal__title">{title}</h2>
          <button type="button" className="dd-modal__close" onClick={onClose} aria-label={t('close')} title={t('close')}>
            <IconClose size={20} />
          </button>
        </header>
        <div className="dd-modal__body">{children}</div>
      </div>
    </div>
  )
}
