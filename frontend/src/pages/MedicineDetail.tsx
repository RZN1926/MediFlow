import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api/api'
import type { Availability } from '../api/types'
import { CapsuleIcon, MedicineAvailabilitySummary } from '../components/MedicineCard'
import LazyPharmacyMap from '../components/LazyPharmacyMap'
import { hasValidCoords } from '../lib/geo'
import {
  ArrowIcon,
  Aurora,
  AvailabilityBadge,
  Breadcrumbs,
  buttonClass,
  Container,
  cx,
  DemoBadge,
  EmptyState,
  ErrorState,
  Eyebrow,
  inputClass,
  Loading,
} from '../components/ui'
import { AVAILABILITY_LABEL, formatDateTime, formatRelative, STALE_DAYS } from '../lib/format'
import { parseSourceNote } from '../lib/sourceNote'
import { useAsync, useDocumentTitle } from '../lib/useAsync'

function AvailabilityRow({ a, selected, onSelect }: { a: Availability; selected: boolean; onSelect: () => void }) {
  const hasCoords = hasValidCoords(a.pharmacy)
  return (
    <li
      className={cx(
        'reveal rounded-4xl border bg-white p-5 transition-all duration-300 sm:p-6',
        selected ? 'border-brand-400 shadow-[0_20px_50px_-25px_rgb(5_150_105/0.6)] ring-4 ring-brand-100' : 'border-ink-900/[0.06] hover:border-brand-200',
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-lg font-semibold text-ink-900">{a.pharmacy.name}</p>
            {a.pharmacy.is_demo && <DemoBadge />}
            {!a.pharmacy.is_demo && a.pharmacy.verified && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">✓ проверенная</span>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-600/80">
            {a.pharmacy.region}, {a.pharmacy.address}
          </p>
          {a.pharmacy.phone && (
            <p className="mt-1 text-sm">
              <a href={`tel:${a.pharmacy.phone}`} className="font-semibold text-brand-700 hover:underline">
                {a.pharmacy.phone}
              </a>
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          {a.is_stale ? (
            <AvailabilityBadge status="unknown" label="Требует повторной проверки" />
          ) : (
            <AvailabilityBadge status={a.effective_status} />
          )}
          <p className="text-xs text-ink-600/80">
            Проверено: {formatDateTime(a.last_verified_at)} ({formatRelative(a.last_verified_at)})
          </p>
          {a.is_stale && (
            <p className="text-xs text-ink-600/80">
              Последняя запись: «{AVAILABILITY_LABEL[a.availability_status]}», старше {STALE_DAYS} дн.
            </p>
          )}
          {!a.is_stale && a.effective_status === 'in_stock' && a.quantity != null && (
            <p className="text-xs text-ink-600/80">Количество: {a.quantity} уп.</p>
          )}
        </div>
      </div>
      {hasCoords && (
        <button
          onClick={onSelect}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-ink-900/5 px-3 py-1.5 text-sm font-semibold text-ink-800 transition hover:bg-ink-900 hover:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
            <circle cx="12" cy="9" r="2.5" />
          </svg>
          Показать на карте
        </button>
      )}
    </li>
  )
}

export default function MedicineDetail() {
  const { id } = useParams()
  const medicineId = Number(id)
  const valid = Number.isInteger(medicineId) && medicineId > 0

  const med = useAsync(() => (valid ? api.medicine(medicineId) : Promise.reject(new Error('bad id'))), [medicineId])
  const avail = useAsync(() => (valid ? api.availability(medicineId) : Promise.resolve([])), [medicineId])
  // регион может прийти из каталога (?region=…)
  const [searchParams] = useSearchParams()
  const [region, setRegion] = useState(() => searchParams.get('region') ?? '')
  const [selected, setSelected] = useState<number | null>(null)
  useDocumentTitle(med.data?.name ?? 'Препарат')

  const regions = useMemo(() => [...new Set(avail.data?.map((a) => a.pharmacy.region) ?? [])].sort(), [avail.data])
  const rows = useMemo(() => (avail.data ?? []).filter((a) => !region || a.pharmacy.region === region), [avail.data, region])
  const hasFreshStock = rows.some((a) => !a.is_stale && a.effective_status === 'in_stock')

  if (!valid || med.error?.status === 404) {
    return (
      <Container className="pb-10 pt-40">
        <EmptyState title="Препарат не найден">
          <p>Возможно, ссылка устарела.</p>
          <Link to="/catalog" className={`${buttonClass('primary')} mt-5`}>
            Перейти в каталог
          </Link>
        </EmptyState>
      </Container>
    )
  }
  if (med.loading)
    return (
      <>
        <div className="h-[26rem] animate-pulse bg-ink-900" />
        <Loading />
      </>
    )
  if (med.error || !med.data)
    return (
      <Container className="pb-10 pt-40">
        <ErrorState message={med.error?.message ?? 'Ошибка'} onRetry={med.reload} />
      </Container>
    )

  const m = med.data
  const requestLink = `/request?medicine_id=${m.id}&name=${encodeURIComponent(m.name)}`

  return (
    <>
      <section className="relative isolate overflow-hidden bg-ink-900 pb-16 pt-36 text-white sm:pt-40">
        <Aurora />
        <Container className="relative">
          <Breadcrumbs dark items={[{ label: 'Главная', to: '/' }, { label: 'Каталог', to: '/catalog' }, { label: m.name }]} />
          <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:items-end [&>*]:min-w-0">
            <div>
              <div className="flex items-center gap-4">
                <CapsuleIcon seed={m.id} className="h-16 w-16 animate-pop rounded-2xl ring-1 ring-white/15 sm:h-20 sm:w-20" />
                {m.is_demo && <DemoBadge className="text-sm" />}
              </div>
              <h1 id="med-title" className="mt-6 break-words font-display text-[2.1rem] font-semibold leading-[1.05] sm:text-6xl">
                {m.name}
              </h1>
              {m.active_ingredient && <p className="mt-3 text-lg font-medium text-brand-200">{m.active_ingredient}</p>}
              <div className="mt-6 inline-flex rounded-full bg-white px-2 py-1.5">
                <MedicineAvailabilitySummary m={m} />
              </div>

              <dl className="mt-8 grid max-w-2xl grid-cols-3 gap-3">
                {[
                  ['Вещество', m.active_ingredient],
                  ['Форма', m.dosage_form],
                  ['Дозировка', m.strength],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-3xl glass-dark p-4">
                    <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/65">{k}</dt>
                    <dd className="mt-1.5 truncate font-semibold text-white" title={v ?? undefined}>
                      {v || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* CTA */}
            <aside className="relative">
              <div className="absolute -inset-4 rounded-[3rem] bg-gradient-to-br from-lime-glow/25 to-sky-glow/25 blur-2xl" aria-hidden="true" />
              <div className="relative rounded-5xl bg-white p-7 text-ink-900">
                <h2 className="font-display text-xl font-semibold">{hasFreshStock ? 'Нет подходящей аптеки?' : 'Не нашли в наличии?'}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-600/75">
                  Отправьте запрос — укажите количество, регион и телефон.<br />
                  Мы постараемся найти предложение и свяжемся с вами.
                </p>
                <Link to={requestLink} className={cx(buttonClass('primary', 'lg'), 'mt-5 w-full')}>
                  Запросить этот препарат <ArrowIcon />
                </Link>
                <p className="mt-4 text-xs leading-relaxed text-ink-600/80">
                  Наличие подтверждается аптекой.<br />
                  Записи старше {STALE_DAYS} дн. помечаются «Требует повторной проверки» и не
                  считаются наличием.
                </p>
              </div>
            </aside>
          </div>
        </Container>
      </section>

      <Container className="py-14 sm:py-20">
        {(m.description || (m.registration_status && m.source_note)) && (
          <div className="reveal mb-16 grid gap-5 lg:grid-cols-3">
            {m.description && (
              <div className={cx('rounded-4xl border border-ink-900/[0.06] bg-white p-7', m.registration_status && m.source_note ? 'lg:col-span-2' : 'lg:col-span-3')}>
                <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-ink-600/80">Описание</h2>
                <p className="mt-3 whitespace-pre-line leading-relaxed text-ink-800">{m.description}</p>
              </div>
            )}
            {/* Статус регистрации — только при наличии проверенного источника */}
            {m.registration_status && m.source_note && (
              <div className="rounded-4xl border border-ink-900/[0.06] bg-white p-7">
                <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-ink-600/80">Статус регистрации</h2>
                <p className="mt-3 font-display text-lg font-semibold text-ink-900">{m.registration_status}</p>
                <SourceNote note={m.source_note} />
              </div>
            )}
          </div>
        )}

      {/* Наличие в аптеках */}
      <section aria-labelledby="avail-title">
        <div className="reveal mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Eyebrow>Где купить</Eyebrow>
            <h2 id="avail-title" className="mt-4 font-display text-3xl font-semibold text-ink-900 sm:text-4xl">
              Наличие в аптеках
            </h2>
          </div>
          {(regions.length > 1 || region) && (
            <div className="sm:w-64">
              <label htmlFor="region-filter" className="sr-only">
                Регион
              </label>
              <select id="region-filter" value={region} onChange={(e) => setRegion(e.target.value)} className={cx(inputClass(), 'select-chevron')}>
                <option value="">Все регионы</option>
                {(region && !regions.includes(region) ? [region, ...regions] : regions).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {avail.loading && <Loading label="Загружаем наличие…" />}
        {avail.error && <ErrorState message={avail.error.message} onRetry={avail.reload} />}
        {!avail.loading && !avail.error && rows.length === 0 && (
          <EmptyState title="Нет записей о наличии">
            <p>Ни одна аптека пока не подтвердила наличие этого препарата{region ? ` в регионе «${region}»` : ''}.</p>
            <Link to={requestLink} className={cx(buttonClass('primary'), 'mt-6')}>
              Отправить запрос
            </Link>
          </EmptyState>
        )}
        {!avail.loading && !avail.error && rows.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-5">
            <ul className="space-y-4 lg:col-span-3">
              {rows.map((a) => (
                <AvailabilityRow key={a.id} a={a} selected={selected === a.pharmacy.id} onSelect={() => setSelected(a.pharmacy.id)} />
              ))}
            </ul>
            <div className="lg:col-span-2">
              <div className="overflow-hidden rounded-4xl ring-1 ring-ink-900/10 lg:sticky lg:top-28">
                <LazyPharmacyMap
                  pharmacies={rows.map((r) => r.pharmacy)}
                  selectedId={selected}
                  onSelect={setSelected}
                  className="h-80 lg:h-[460px]"
                  extra={(p) => {
                    const a = rows.find((r) => r.pharmacy.id === p.id)
                    if (!a) return null
                    return (
                      <p className="text-sm">
                        {a.is_stale ? 'Требует повторной проверки' : AVAILABILITY_LABEL[a.effective_status]} · проверено{' '}
                        {formatDateTime(a.last_verified_at)}
                      </p>
                    )
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

        <p className="mt-12 rounded-3xl bg-amber-50 p-5 text-sm text-amber-950 ring-1 ring-amber-200">
          Информация носит справочный характер и не является назначением лечения.<br />
          Перед применением проконсультируйтесь с
          врачом.
        </p>
      </Container>
    </>
  )
}

function SourceNote({ note }: { note: string }) {
  const { before, label, url, after } = parseSourceNote(note)
  return (
    <p className="mt-2 text-xs leading-relaxed text-ink-600/80">
      Источник: {before}
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-brand-700 underline decoration-brand-700/30 underline-offset-2 transition hover:decoration-current"
        >
          {label}
        </a>
      ) : (
        label
      )}
      {after}
    </p>
  )
}
