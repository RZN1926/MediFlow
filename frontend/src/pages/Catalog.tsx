import type { CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/api'
import MedicineCard from '../components/MedicineCard'
import SearchBar from '../components/SearchBar'
import { ArrowIcon, buttonClass, Container, cx, EmptyState, ErrorState, PageHero, Skeleton } from '../components/ui'
import { useAsync, useDocumentTitle } from '../lib/useAsync'

const PAGE_SIZE = 12

export default function Catalog() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const form = params.get('form') ?? ''
  const region = params.get('region') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  useDocumentTitle(q ? `Поиск: ${q}` : 'Каталог')

  const list = useAsync(
    () => api.medicines({ q, dosage_form: form, region, page, page_size: PAGE_SIZE }),
    [q, form, region, page],
  )

  const regions = useAsync(() => api.regions(), [])

  const forms = useAsync(() => api.dosageForms(), [])

  const update = (next: Record<string, string | number | null>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v === null || v === '' || (k === 'page' && v === 1)) p.delete(k)
      else p.set(k, String(v))
    }
    setParams(p)
  }

  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)) : 1

  return (
    <>
      <PageHero
        eyebrow="Каталог"
        title={
          <>
            Каталог <span className="text-gradient">лекарств</span>
          </>
        }
        subtitle={"Поиск по названию или действующему веществу.\n«В наличии» показывается только при свежем подтверждении аптеки."}
      >
        <div className="max-w-2xl">
          <SearchBar initial={q} size="lg" dark onSubmit={(value) => update({ q: value, page: 1 })} />
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {regions.data && regions.data.length > 0 && (
            <FilterSelect
              id="catalog-region"
              label="Регион"
              value={region}
              allLabel="Все регионы"
              options={region && !regions.data.includes(region) ? [region, ...regions.data] : regions.data}
              onChange={(v) => update({ region: v, page: 1 })}
            />
          )}
          {forms.data && forms.data.length > 0 && (
            <FilterSelect
              id="catalog-form"
              label="Форма выпуска"
              value={form}
              allLabel="Все формы выпуска"
              options={form && !forms.data.some((f) => f.toLowerCase() === form.toLowerCase()) ? [form, ...forms.data] : forms.data}
              onChange={(v) => update({ form: v, page: 1 })}
            />
          )}
        </div>
      </PageHero>

      <Container className="py-12 sm:py-16">
        {(q || form || region) && list.data && (
          <div className="mb-8 flex flex-wrap items-center gap-3 text-ink-600/80">
            <span>
              Найдено: <strong className="font-display text-ink-900">{list.data.total}</strong>
              {q && (
                <>
                  {' '}
                  по запросу «<span className="font-semibold text-ink-900">{q}</span>»
                </>
              )}
              {form && <> · форма: {form}</>}
              {region && <> · регион: {region}</>}
            </span>
            <button
              onClick={() => update({ q: null, form: null, region: null, page: 1 })}
              className="rounded-full bg-ink-900/5 px-3 py-1 text-sm font-semibold text-ink-800 transition hover:bg-ink-900 hover:text-white"
            >
              Сбросить ✕
            </button>
          </div>
        )}

        {list.loading && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-64" />
            ))}
          </div>
        )}
        {list.error && !list.loading && <ErrorState message={list.error.message} onRetry={list.reload} />}

        {!list.loading && !list.error && list.data && list.data.items.length === 0 && (
          <EmptyState
            title={
              q
                ? `По запросу «${q}» ничего не найдено${region ? ` в регионе «${region}»` : ''}`
                : region
                  ? `В регионе «${region}» пока нет данных о наличии`
                  : form
                    ? 'Ничего не найдено'
                    : 'Каталог пока пуст'
            }
          >
            <p>Проверьте написание или поищите по действующему веществу.</p>
            <p className="mt-1">Если препарата нет в каталоге — отправьте запрос, мы постараемся его найти.</p>
            <Link to={q ? `/request?name=${encodeURIComponent(q)}` : '/request'} className={cx(buttonClass('primary'), 'mt-6')}>
              Отправить запрос на поиск <ArrowIcon />
            </Link>
          </EmptyState>
        )}

        {!list.loading && !list.error && list.data && list.data.items.length > 0 && (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {list.data.items.map((m, i) => (
                <div key={m.id} className="reveal" style={{ '--d': `${(i % 3) * 80}ms` } as CSSProperties}>
                  <MedicineCard m={m} region={region || undefined} />
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <nav className="mt-12 flex items-center justify-center gap-3" aria-label="Страницы">
                <button className={buttonClass('secondary', 'sm')} disabled={page <= 1} onClick={() => update({ page: page - 1 })}>
                  ← Назад
                </button>
                <span className="rounded-full bg-ink-900 px-4 py-1.5 text-sm font-semibold text-white">
                  {page} / {totalPages}
                </span>
                <button
                  className={buttonClass('secondary', 'sm')}
                  disabled={page >= totalPages}
                  onClick={() => update({ page: page + 1 })}
                >
                  Вперёд →
                </button>
              </nav>
            )}

            <div className="reveal mt-16 flex flex-col items-start justify-between gap-5 rounded-5xl bg-ink-900 p-8 text-white sm:flex-row sm:items-center sm:p-10">
              <div>
                <p className="font-display text-2xl font-semibold">Не нашли подходящий препарат?</p>
                <p className="mt-1 text-white/60">Оставьте запрос — мы постараемся найти его для вас.</p>
              </div>
              <Link to="/request" className={buttonClass('accent', 'lg')}>
                Отправить запрос <ArrowIcon />
              </Link>
            </div>
          </>
        )}
      </Container>
    </>
  )
}

function FilterSelect({
  id,
  label,
  value,
  allLabel,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  allLabel: string
  options: string[]
  onChange: (value: string) => void
}) {
  const active = value !== ''
  return (
    <div className="relative w-full sm:w-auto">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cx(
          'w-full max-w-full cursor-pointer appearance-none truncate rounded-full border bg-white/5 py-2.5 pl-5 pr-11 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-lime-glow sm:w-auto sm:max-w-xs',
          active ? 'border-lime-glow text-lime-glow' : 'border-white/15 text-white/80 hover:border-white/40 hover:text-white',
        )}
      >
        <option value="" className="bg-white text-ink-900">
          {allLabel}
        </option>
        {options.map((o) => (
          <option key={o} value={o} className="bg-white text-ink-900">
            {o}
          </option>
        ))}
      </select>
      <svg
        viewBox="0 0 20 20"
        className={cx('pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2', active ? 'text-lime-glow' : 'text-white/70')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 7.5l5 5 5-5" />
      </svg>
    </div>
  )
}
