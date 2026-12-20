import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { AvailabilityStatus } from '../api/types'
import { AVAILABILITY_HINT, AVAILABILITY_LABEL } from '../lib/format'

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

// ---------- Кнопки ----------
type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'glass'

const variantClass: Record<Variant, string> = {
  primary:
    'bg-ink-900 text-white shadow-[0_10px_30px_-10px_rgb(4_17_15/0.6)] hover:bg-ink-700 hover:-translate-y-0.5 disabled:bg-ink-900/50',
  accent:
      'bg-lime-glow text-ink-900 shadow-[0_10px_40px_-8px_rgb(212_255_90/0.55)] hover:-translate-y-0.5 hover:shadow-[0_16px_50px_-8px_rgb(212_255_90/0.7)]',
  secondary: 'bg-white text-ink-900 ring-1 ring-inset ring-ink-900/12 hover:ring-ink-900/25 hover:-translate-y-0.5',
  ghost: 'text-brand-700 hover:bg-brand-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  glass: 'glass-dark text-white hover:bg-white/15',
}

export const buttonClass = (variant: Variant = 'primary', size: 'sm' | 'md' | 'lg' = 'md') =>
  cx(
    'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-300 disabled:cursor-not-allowed disabled:translate-y-0',
    size === 'sm' && 'px-3.5 py-1.5 text-sm',
    size === 'md' && 'px-5 py-2.5 text-sm',
    size === 'lg' && 'px-7 py-3.5 text-base',
    variantClass[variant],
  )

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
}

export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button className={cx(buttonClass(variant, size), className)} disabled={disabled || loading} {...rest}>
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  )
}

export function ArrowIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 10h12M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// ---------- Состояния ----------
export function Spinner({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg className={cx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.2" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export function Loading({ label = 'Загрузка…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-ink-600/80">
      <Spinner className="h-6 w-6 text-brand-500" />
      <span className="font-medium">{label}</span>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-3xl bg-ink-900/[0.06]', className)} aria-hidden="true" />
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-3xl border border-red-200 bg-red-50/80 p-6 text-red-900">
      <p className="font-display text-base font-semibold">Не удалось загрузить данные</p>
      <p className="mt-1 text-sm">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className={cx(buttonClass('secondary', 'sm'), 'mt-4')}>
          Попробовать снова
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-4xl border border-dashed border-ink-900/15 bg-white px-6 py-14 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        {icon ?? (
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5M8.5 11h5" strokeLinecap="round" />
          </svg>
        )}
      </div>
      <p className="font-display text-lg font-semibold text-ink-900">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-ink-600/80">{children}</div>}
    </div>
  )
}

export function Alert({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning' | 'error'; children: ReactNode }) {
  const tones = {
    info: 'border-brand-200 bg-brand-50/80 text-ink-800',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-950',
    error: 'border-red-200 bg-red-50 text-red-900',
  }
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-2xl border p-4 text-sm leading-relaxed', tones[tone])}>
      {children}
    </div>
  )
}

// ---------- Бейджи ----------
export function DemoBadge({ className }: { className?: string }) {
  return (
    <span
      title="Тестовая запись для демонстрации. Не является реальной информацией."
      className={cx(
        'inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold tracking-wide text-amber-900 ring-1 ring-inset ring-amber-300',
        className,
      )}
    >
      ДЕМО
    </span>
  )
}

const availabilityTone: Record<AvailabilityStatus, string> = {
  in_stock: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  out_of_stock: 'bg-rose-50 text-rose-800 ring-rose-200',
  on_request: 'bg-amber-50 text-amber-900 ring-amber-200',
  unknown: 'bg-slate-100 text-slate-600 ring-slate-200',
}

const availabilityDot: Record<AvailabilityStatus, string> = {
  in_stock: 'bg-emerald-500',
  out_of_stock: 'bg-rose-500',
  on_request: 'bg-amber-500',
  unknown: 'bg-slate-400',
}

export function AvailabilityBadge({ status, label }: { status: AvailabilityStatus; label?: string }) {
  return (
    <span
      title={AVAILABILITY_HINT[status]}
      className={cx(
        'inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset',
        availabilityTone[status],
      )}
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        {status === 'in_stock' && <span className="absolute inset-0 animate-ping-soft rounded-full bg-emerald-400" />}
        <span className={cx('relative h-2 w-2 rounded-full', availabilityDot[status])} />
      </span>
      {label ?? AVAILABILITY_LABEL[status]}
    </span>
  )
}

export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'sky' | 'emerald' | 'amber' | 'red' | 'violet' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    sky: 'bg-sky-100 text-sky-900',
    emerald: 'bg-emerald-100 text-emerald-900',
    amber: 'bg-amber-100 text-amber-900',
    red: 'bg-rose-100 text-rose-900',
    violet: 'bg-violet-100 text-violet-900',
  }
  return <span className={cx('inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone])}>{children}</span>
}

// ---------- Формы ----------
export const inputClass = (invalid?: boolean) =>
  cx(
    'block w-full rounded-2xl border bg-white px-4 py-3 text-ink-900 placeholder:text-ink-600/75 transition',
    'focus:outline-none focus:ring-4',
    invalid
      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
      : 'border-ink-900/10 hover:border-ink-900/20 focus:border-brand-500 focus:ring-brand-100',
  )

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  hint?: string
  required?: boolean
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-semibold text-ink-800">
        {label}
        {required ? <span className="text-rose-500"> *</span> : <span className="font-normal text-ink-600/80"> · необязательно</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-2 flex items-center gap-1.5 text-sm font-medium text-rose-600">
          <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true">
            <path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm-.75 4.5h1.5v5h-1.5v-5Zm0 6.5h1.5v1.5h-1.5V13Z" />
          </svg>
          {error}
        </p>
      ) : (
        hint && <p className="mt-2 whitespace-pre-line text-sm text-ink-600/80">{hint}</p>
      )}
    </div>
  )
}

// ---------- Раскладка ----------
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8', className)}>{children}</div>
}

export function Eyebrow({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <p
      className={cx(
        'inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.18em]',
        dark ? 'glass-dark text-brand-200' : 'bg-brand-50 text-brand-700 ring-1 ring-brand-100',
      )}
    >
      <span className={cx('h-1.5 w-1.5 rounded-full', dark ? 'bg-lime-glow' : 'bg-brand-500')} />
      {children}
    </p>
  )
}

/** Тёмный анимированный фон «северное сияние» */
export function Aurora({ className }: { className?: string }) {
  return (
    <div className={cx('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden="true">
      <div className="absolute -left-[10%] -top-[30%] h-[70%] w-[55%] animate-aurora rounded-full bg-brand-500/35 blur-[110px]" />
      <div
        className="absolute -right-[5%] top-[10%] h-[60%] w-[45%] animate-aurora rounded-full bg-sky-glow/25 blur-[120px]"
        style={{ animationDelay: '-6s' }}
      />
      <div
        className="absolute bottom-[-30%] left-[30%] h-[60%] w-[40%] animate-aurora rounded-full bg-lime-glow/20 blur-[120px]"
        style={{ animationDelay: '-12s' }}
      />
      <div className="absolute inset-0 bg-grid" />
    </div>
  )
}

/** Шапка внутренних страниц: тёмная полоса с сиянием */
export function PageHero({
  eyebrow,
  title,
  subtitle,
  children,
  crumbs,
}: {
  eyebrow?: string
  title: ReactNode
  subtitle?: ReactNode
  children?: ReactNode
  crumbs?: { label: string; to?: string }[]
}) {
  return (
    <section className="relative isolate overflow-hidden bg-ink-900 pb-16 pt-36 text-white sm:pb-20 sm:pt-40">
      <Aurora />
      <Container className="relative">
        {crumbs && <Breadcrumbs items={crumbs} dark />}
        {eyebrow && <Eyebrow dark>{eyebrow}</Eyebrow>}
        <h1 className="mt-5 max-w-4xl break-words font-display text-[1.9rem] font-semibold leading-[1.1] sm:text-5xl">{title}</h1>
        {subtitle && <p className="mt-5 max-w-2xl whitespace-pre-line text-base text-white/70 sm:text-lg">{subtitle}</p>}
        {children && <div className="mt-8">{children}</div>}
      </Container>
    </section>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink-900 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-600/80">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export function Breadcrumbs({ items, dark }: { items: { label: string; to?: string }[]; dark?: boolean }) {
  return (
    <nav aria-label="Навигация" className={cx('mb-5 text-sm', dark ? 'text-white/65' : 'text-ink-600/80')}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">/</span>}
            {it.to ? (
              <Link to={it.to} className={cx('transition', dark ? 'hover:text-white' : 'hover:text-brand-700')}>
                {it.label}
              </Link>
            ) : (
              <span className={dark ? 'text-white/85' : 'text-ink-800'}>{it.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('rounded-4xl border border-ink-900/[0.06] bg-white shadow-[0_1px_0_rgb(4_17_15/0.04),0_20px_50px_-30px_rgb(4_17_15/0.25)]', className)}>
      {children}
    </div>
  )
}

/** Анимированная галочка успеха */
export function SuccessMark() {
  return (
    <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
      <span className="absolute inset-0 animate-ping-soft rounded-full bg-lime-glow/40" aria-hidden="true" />
      <span className="relative flex h-20 w-20 animate-pop items-center justify-center rounded-full bg-lime-glow text-ink-900">
        <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
          <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  )
}
