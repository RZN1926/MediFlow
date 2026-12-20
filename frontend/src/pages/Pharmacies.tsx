import { useMemo, useState } from 'react'
import { api } from '../api/api'
import LazyPharmacyMap from '../components/LazyPharmacyMap'
import { hasValidCoords } from '../lib/geo'
import { Alert, Container, cx, DemoBadge, EmptyState, ErrorState, Loading, PageHero } from '../components/ui'
import { useAsync, useDocumentTitle } from '../lib/useAsync'

export default function Pharmacies() {
  useDocumentTitle('Аптеки и карта')
  const [region, setRegion] = useState('')
  const [onlyVerified, setOnlyVerified] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)

  const regions = useAsync(api.regions, [])
  const list = useAsync(
    () => api.pharmacies({ region, verified: onlyVerified ? true : undefined }),
    [region, onlyVerified],
  )

  const items = useMemo(() => list.data ?? [], [list.data])
  const onMap = items.filter(hasValidCoords)
  const hasDemo = items.some((p) => p.is_demo)

  return (
    <>
    <PageHero
      eyebrow="Карта аптек"
      title={
        <>
          Аптеки <span className="text-gradient">на карте</span>
        </>
      }
      subtitle={"Список аптек и их расположение.\nНа карте — только аптеки с корректными координатами."}
    >
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Регион">
        {['', ...(regions.data ?? [])].map((r) => (
          <button
            key={r || 'all'}
            onClick={() => setRegion(r)}
            aria-pressed={region === r}
            className={cx(
              'rounded-full px-4 py-2 text-sm font-semibold transition',
              region === r ? 'bg-lime-glow text-ink-900' : 'border border-white/15 text-white/70 hover:border-white/40 hover:text-white',
            )}
          >
            {r || 'Все регионы'}
          </button>
        ))}
        <label className="ml-1 inline-flex cursor-pointer items-center gap-2 rounded-full glass-dark px-4 py-2 text-sm font-semibold text-white/80">
          <input
            type="checkbox"
            checked={onlyVerified}
            onChange={(e) => setOnlyVerified(e.target.checked)}
            className="h-4 w-4 accent-lime-400"
          />
          Только проверенные
        </label>
      </div>
    </PageHero>
    <Container className="py-12 sm:py-16">

      {hasDemo && (
        <div className="mb-5">
          <Alert tone="warning">
            Аптеки с пометкой <strong>ДЕМО</strong> — вымышленные и добавлены для демонстрации.<br />
            Они не продают указанные
            препараты.
          </Alert>
        </div>
      )}


      {list.loading && <Loading label="Загружаем аптеки…" />}
      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {!list.loading && !list.error && items.length === 0 && (
        <EmptyState title="Аптеки не найдены">
          <p>{region ? `В регионе «${region}» пока нет подключённых аптек.` : 'Список аптек пока пуст.'}</p>
        </EmptyState>
      )}

      {!list.loading && !list.error && items.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="order-2 lg:order-1 lg:col-span-2">
            <p className="mb-3 text-sm text-ink-600/75">
              Аптек: <strong>{items.length}</strong>, на карте: <strong>{onMap.length}</strong>
            </p>
            <ul className="space-y-3 lg:max-h-[600px] lg:overflow-y-auto lg:p-1">
              {items.map((p) => {
                const coords = hasValidCoords(p)
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => coords && setSelected(p.id)}
                      disabled={!coords}
                      className={cx(
                        'w-full rounded-3xl border bg-white p-5 text-left transition-all duration-300',
                        selected === p.id
                          ? 'border-brand-400 shadow-[0_20px_50px_-25px_rgb(5_150_105/0.6)] ring-4 ring-brand-100'
                          : 'border-ink-900/[0.06] hover:-translate-y-0.5 hover:border-brand-200',
                        !coords && 'cursor-default',
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-semibold text-ink-900">{p.name}</span>
                        {p.is_demo && <DemoBadge />}
                        {!p.is_demo && p.verified && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">✓ проверена</span>}
                      </div>
                      <p className="mt-1 text-sm text-ink-600/75">
                        {p.region}, {p.address}
                      </p>
                      {p.phone && <p className="mt-1 text-sm text-ink-600/75">Тел.: {p.phone}</p>}
                      {!coords && <p className="mt-1 text-xs text-ink-600/80">Координаты не указаны — на карте не показана</p>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
          <div className="order-1 lg:order-2 lg:col-span-3">
            <div className="overflow-hidden rounded-5xl ring-1 ring-ink-900/10 shadow-[0_40px_80px_-40px_rgb(4_17_15/0.4)] lg:sticky lg:top-28">
              <LazyPharmacyMap pharmacies={items} selectedId={selected} onSelect={setSelected} className="h-80 sm:h-[480px] lg:h-[600px]" />
            </div>
          </div>
        </div>
      )}
    </Container>
    </>
  )
}
