import { lazy, Suspense, type ComponentProps } from 'react'
import { Spinner } from './ui'

// Leaflet тяжёлый (~150 КБ) — грузим его только на страницах с картой.
const PharmacyMap = lazy(() => import('./PharmacyMap'))

export default function LazyPharmacyMap(props: ComponentProps<typeof PharmacyMap>) {
  return (
    <Suspense
      fallback={
        <div className={`flex items-center justify-center bg-ink-900/5 text-ink-600/60 animate-pulse ${props.className ?? 'h-[420px]'}`}>
          <Spinner />
          <span className="ml-2">Загружаем карту…</span>
        </div>
      }
    >
      <PharmacyMap {...props} />
    </Suspense>
  )
}
