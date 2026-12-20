import { Link } from 'react-router-dom'
import type { Medicine } from '../api/types'
import { formatDate, pluralPharmacies } from '../lib/format'
import { ArrowIcon, AvailabilityBadge, cx, DemoBadge } from './ui'

/**
 * Сводный статус препарата. По ТЗ «В наличии» показываем только при наличии
 * свежей записи и даты подтверждения (бэкенд уже не учитывает устаревшие записи).
 */
export function MedicineAvailabilitySummary({ m }: { m: Medicine }) {
  if (m.availability_status === 'in_stock' && m.pharmacies_in_stock > 0 && m.last_verified_at) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <AvailabilityBadge status="in_stock" label={`Есть в ${pluralPharmacies(m.pharmacies_in_stock)}`} />
        <span className="text-xs text-ink-600/80">проверено {formatDate(m.last_verified_at)}</span>
      </div>
    )
  }
  if (m.availability_status === 'on_request') {
    return <AvailabilityBadge status="on_request" label="Нужно уточнить в аптеке" />
  }
  if (m.availability_status === 'out_of_stock') {
    return <AvailabilityBadge status="out_of_stock" label="Нет в наличии" />
  }
  return <AvailabilityBadge status="unknown" label="Нет подтверждённых данных" />
}

/** Цвет «капсулы» карточки — стабильно по id */
const CAPSULES = [
  ['#d4ff5a', '#34d39f'],
  ['#5eead4', '#10b984'],
  ['#a6f4d4', '#5eead4'],
  ['#fde68a', '#34d39f'],
  ['#c4b5fd', '#5eead4'],
  ['#fecaca', '#fde68a'],
]

export function CapsuleIcon({ seed, className = 'h-12 w-12' }: { seed: number; className?: string }) {
  const [a, b] = CAPSULES[Math.abs(seed) % CAPSULES.length]
  const id = `cap-${seed}`
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="16" fill="#071a17" />
      <g transform="rotate(-40 24 24)">
        <rect x="9" y="17" width="30" height="14" rx="7" fill={`url(#${id})`} />
        <path d="M24 17h8a7 7 0 0 1 0 14h-8z" fill="#fff" opacity="0.9" />
        <rect x="13" y="20" width="7" height="2.5" rx="1.25" fill="#fff" opacity="0.55" />
      </g>
    </svg>
  )
}

export default function MedicineCard({ m, className, region }: { m: Medicine; className?: string; region?: string }) {
  return (
    <Link
      to={region ? `/medicines/${m.id}?region=${encodeURIComponent(region)}` : `/medicines/${m.id}`}
      className={cx(
        'group relative flex h-full flex-col overflow-hidden rounded-4xl border border-ink-900/[0.06] bg-white p-6 transition-all duration-500',
        'shadow-[0_1px_0_rgb(4_17_15/0.04),0_20px_50px_-30px_rgb(4_17_15/0.25)]',
        'hover:-translate-y-1.5 hover:border-brand-200 hover:shadow-[0_40px_80px_-30px_rgb(5_150_105/0.45)]',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-brand-300/0 blur-3xl transition-all duration-700 group-hover:bg-brand-300/40"
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between gap-3">
        <CapsuleIcon seed={m.id} className="h-12 w-12 transition-transform duration-500 group-hover:-rotate-12 group-hover:scale-110" />
        {m.is_demo && <DemoBadge className="shrink-0" />}
      </div>
      <h3 className="relative mt-5 font-display text-xl font-semibold text-ink-900">{m.name}</h3>
      {m.active_ingredient && <p className="relative mt-1 text-sm font-medium text-brand-700">{m.active_ingredient}</p>}
      {(m.dosage_form || m.strength) && (
        <div className="relative mt-3 flex flex-wrap gap-1.5">
          {m.dosage_form && (
            <span className="rounded-full bg-ink-900/[0.04] px-2.5 py-1 text-xs font-semibold text-ink-700">{m.dosage_form}</span>
          )}
          {m.strength && (
            <span className="rounded-full bg-ink-900/[0.04] px-2.5 py-1 text-xs font-semibold text-ink-700">{m.strength}</span>
          )}
        </div>
      )}
      <div className="relative mt-auto flex items-end justify-between gap-3 pt-6">
        <MedicineAvailabilitySummary m={m} />
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink-900 text-white transition-all duration-300 group-hover:bg-lime-glow group-hover:text-ink-900">
          <ArrowIcon className="h-4 w-4 -rotate-45 transition-transform duration-300 group-hover:rotate-0" />
        </span>
      </div>
    </Link>
  )
}
