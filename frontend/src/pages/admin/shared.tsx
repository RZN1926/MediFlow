import { useEffect, useRef, type ReactNode } from 'react'
import { cx } from '../../components/ui'

export function Modal({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full animate-pop overflow-y-auto rounded-t-4xl bg-white p-6 shadow-2xl sm:max-w-2xl sm:rounded-4xl sm:p-8"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink-900">{title}</h2>
          <button onClick={onClose} className="rounded-full p-2 text-ink-600/80 transition hover:bg-ink-900/5" aria-label="Закрыть">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-4xl border border-ink-900/[0.06] bg-white shadow-[0_1px_0_rgb(4_17_15/0.04),0_20px_50px_-30px_rgb(4_17_15/0.25)]', className)}>{children}</div>
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return
    const t = setTimeout(onDone, 3000)
    return () => clearTimeout(t)
  }, [message, onDone])
  if (!message) return null
  return (
    <div role="status" className="fixed bottom-5 right-5 z-50 flex animate-pop items-center gap-2 rounded-full bg-ink-900 py-3 pl-3 pr-5 text-sm font-semibold text-white shadow-2xl">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-lime-glow text-ink-900" aria-hidden="true">✓</span>
      {message}
    </div>
  )
}

export function Checkbox({ id, label, checked, onChange, hint }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label htmlFor={id} className="flex items-start gap-2 text-sm text-ink-700">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
      <span>
        {label}
        {hint && <span className="block text-xs text-ink-600/80">{hint}</span>}
      </span>
    </label>
  )
}

/** Пустую строку отправляем как null — бэкенд хранит необязательные поля как NULL. */
export const orNull = (v: string) => (v.trim() === '' ? null : v.trim())
