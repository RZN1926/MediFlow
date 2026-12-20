import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/api'
import type { Medicine } from '../api/types'
import MedicineCard, { CapsuleIcon, MedicineAvailabilitySummary } from '../components/MedicineCard'
import SearchBar from '../components/SearchBar'
import { ArrowIcon, Aurora, buttonClass, Container, cx, Eyebrow, Skeleton } from '../components/ui'
import { medicineSubtitle } from '../lib/format'
import { useAsync, useDocumentTitle } from '../lib/useAsync'
import { useCountUp } from '../lib/useReveal'

const POPULAR = ['Парацетамол', 'Ибупрофен', 'Амоксициллин', 'Лоратадин']

/* ---------- Плавающие 3D-капсулы в герое ---------- */
function FloatingPill({
  className,
  colors,
  rotate,
  delay,
  slow,
}: {
  className: string
  colors: [string, string]
  rotate: number
  delay?: string
  slow?: boolean
}) {
  return (
    <div
      className={cx('pointer-events-none absolute', slow ? 'animate-float-slow' : 'animate-float', className)}
      style={{ '--r': `${rotate}deg`, animationDelay: delay } as CSSProperties}
      aria-hidden="true"
    >
      <div
        className="relative h-full w-full rounded-full"
        style={{
          background: `linear-gradient(90deg, ${colors[0]} 0 50%, #f8fffb 50% 100%)`,
          boxShadow: `inset -10px -14px 24px rgb(0 0 0 / 0.25), inset 10px 10px 20px rgb(255 255 255 / 0.6), 0 30px 60px -10px ${colors[1]}66`,
        }}
      >
        <div className="absolute left-[12%] top-[18%] h-[22%] w-[30%] rounded-full bg-white/70 blur-[2px]" />
      </div>
    </div>
  )
}

/* ---------- Живые цифры ---------- */
function Stat({ value, label, suffix }: { value: number | undefined; label: string; suffix?: string }) {
  const n = useCountUp(value)
  return (
    <div>
      <p className="font-display text-3xl font-semibold text-white sm:text-4xl">
        {value === undefined ? '—' : n}
        {suffix && <span className="text-brand-300">{suffix}</span>}
      </p>
      <p className="mt-1 text-sm text-white/65">{label}</p>
    </div>
  )
}

/* ---------- Карточка «живого» поиска в герое ---------- */
function LivePreview({ m }: { m: Medicine | undefined }) {
  return (
    <div className="relative mx-auto w-full max-w-sm lg:mx-0">
      <div className="absolute -inset-6 rounded-[3rem] bg-gradient-to-br from-lime-glow/30 via-brand-400/20 to-sky-glow/30 blur-2xl" aria-hidden="true" />
      <div className="relative rounded-5xl glass-dark p-5 shadow-[0_40px_100px_-30px_rgb(0_0_0/0.6)]">
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          </div>
          <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-200">
            <span className="relative flex h-2 w-2">
              <span className="absolute inset-0 animate-ping-soft rounded-full bg-lime-glow" />
              <span className="relative h-2 w-2 rounded-full bg-lime-glow" />
            </span>
            live
          </span>
        </div>

        {m ? (
          <Link to={`/medicines/${m.id}`} className="group mt-5 block rounded-4xl bg-white p-5 text-ink-900 transition hover:-translate-y-1">
            <div className="flex items-center gap-4">
              <CapsuleIcon seed={m.id} className="h-14 w-14 shrink-0" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-semibold">{m.name}</p>
                <p className="truncate text-sm text-ink-600/80">{medicineSubtitle(m)}</p>
              </div>
            </div>
            <div className="mt-5">
              <MedicineAvailabilitySummary m={m} />
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-ink-900/5 pt-4 text-sm font-semibold">
              <span>Смотреть аптеки</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-900 text-white transition group-hover:bg-lime-glow group-hover:text-ink-900">
                <ArrowIcon className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>
        ) : (
          <Skeleton className="mt-5 h-48 bg-white/10" />
        )}

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-3xl bg-white/[0.06] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/65">Обновление</p>
            <p className="mt-1 font-display text-lg font-semibold text-white">≤ 7 дней</p>
          </div>
          <div className="rounded-3xl bg-lime-glow p-4 text-ink-900">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-900/60">Запрос</p>
            <p className="mt-1 font-display text-lg font-semibold">за 1 мин</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------- Карточка с подсветкой за курсором ---------- */
function SpotlightCard({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={ref}
      onMouseMove={(e) => {
        const r = ref.current?.getBoundingClientRect()
        if (!r || !ref.current) return
        ref.current.style.setProperty('--mx', `${e.clientX - r.left}px`)
        ref.current.style.setProperty('--my', `${e.clientY - r.top}px`)
      }}
      className={cx('group relative overflow-hidden', className)}
      style={style}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: 'radial-gradient(420px circle at var(--mx) var(--my), rgb(52 211 159 / 0.18), transparent 45%)' }}
        aria-hidden="true"
      />
      {children}
    </div>
  )
}

/* ---------- Параллакс героя ---------- */
function useHeroParallax() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const x = (e.clientX / window.innerWidth - 0.5) * 2
        const y = (e.clientY / window.innerHeight - 0.5) * 2
        el.style.setProperty('--px', `${x * 18}px`)
        el.style.setProperty('--py', `${y * 18}px`)
      })
    }
    window.addEventListener('pointermove', onMove)
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])
  return ref
}

export default function Home() {
  useDocumentTitle('')
  const popular = useAsync(() => api.medicines({ page_size: 6 }), [])
  const pharmacies = useAsync(() => api.pharmacies(), [])
  const regions = useAsync(() => api.regions(), [])
  const parallax = useHeroParallax()

  const items = popular.data?.items ?? []
  const featured = items.find((m) => m.availability_status === 'in_stock') ?? items[0]
  const marquee = items.length ? [...items, ...items, ...items] : []

  return (
    <>
      {/* ================= HERO ================= */}
      <section ref={parallax} className="relative isolate overflow-hidden bg-ink-900 pb-24 pt-36 text-white sm:pt-44 lg:pb-32">
        <Aurora />
        {/* Капсулы с параллаксом */}
        <div className="absolute inset-0 transition-transform duration-700 ease-out" style={{ transform: 'translate3d(var(--px,0), var(--py,0), 0)' }}>
          <FloatingPill className="right-[3%] top-[17%] hidden h-14 w-32 lg:block" colors={['#d4ff5a', '#34d39f']} rotate={-28} />
          <FloatingPill className="bottom-[14%] left-[38%] hidden h-10 w-24 lg:block" colors={['#5eead4', '#10b984']} rotate={22} delay="-3s" slow />
          <FloatingPill className="right-[3%] top-[16%] h-10 w-24 opacity-70 lg:hidden" colors={['#5eead4', '#10b984']} rotate={30} delay="-2s" />
        </div>

        <Container className="relative">
          <div className="grid items-center gap-16 lg:grid-cols-[1.25fr_1fr] [&>*]:min-w-0">
            <div>
              <div className="animate-pop">
                <Eyebrow dark>Поиск лекарств в Кыргызстане</Eyebrow>
              </div>
              <h1 className="mt-7 font-display text-[2.1rem] font-semibold leading-[1.04] min-[400px]:text-[2.4rem] sm:text-6xl xl:text-7xl">
                Нужное лекарство.
                <br />
                <span className="text-gradient">Без обзвона</span>
                <br />
                аптек.
              </h1>
              <p className="mt-7 max-w-xl text-base leading-relaxed text-white/65 sm:text-lg">
                Ищите по названию или действующему веществу, смотрите подтверждённое наличие в аптеках вашего региона — и
                оставляйте запрос, если препарат не нашёлся.
              </p>
              <div className="mt-9 max-w-xl">
                <SearchBar size="lg" dark />
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-white/65">Часто ищут:</span>
                {POPULAR.map((q) => (
                  <Link
                    key={q}
                    to={`/catalog?q=${encodeURIComponent(q)}`}
                    className="rounded-full border border-white/15 px-3 py-1 text-white/75 transition hover:border-lime-glow hover:bg-lime-glow hover:text-ink-900"
                  >
                    {q}
                  </Link>
                ))}
              </div>
            </div>

            <LivePreview m={featured} />
          </div>

          {/* Цифры из API */}
          <div className="mt-20 grid grid-cols-3 gap-6 border-t border-white/10 pt-10 sm:max-w-2xl">
            <Stat value={popular.data?.total} label="препаратов в каталоге" />
            <Stat value={pharmacies.data?.length} label="аптек-партнёров" />
            <Stat value={regions.data?.length} label="регионов" />
          </div>
        </Container>
      </section>

      {/* ================= Бегущая строка ================= */}
      {marquee.length > 0 && (
        <div className="relative -mt-px overflow-hidden border-y border-ink-900/5 bg-lime-glow py-4 mask-fade-x" aria-hidden="true">
          <div className="flex w-max animate-marquee gap-10 whitespace-nowrap">
            {marquee.map((m, i) => (
              <span key={i} className="flex items-center gap-10 font-display text-xl font-semibold text-ink-900">
                {m.name}
                <svg viewBox="0 0 20 20" className="h-4 w-4 text-ink-900/40" fill="currentColor">
                  <path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" />
                </svg>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ================= Как это работает — bento ================= */}
      <section aria-labelledby="how" className="relative">
        <Container className="py-24 sm:py-32">
          <div className="reveal max-w-2xl">
            <Eyebrow>Как это работает</Eyebrow>
            <h2 id="how" className="mt-5 font-display text-3xl font-semibold leading-tight text-ink-900 sm:text-5xl">
              Три шага от вопроса <span className="text-brand-700">до аптеки</span>
            </h2>
          </div>

          <div className="mt-14 grid gap-5 md:grid-cols-6">
            <SpotlightCard className="reveal rounded-5xl bg-ink-900 p-8 text-white md:col-span-4 md:row-span-2 sm:p-10">
              <span className="font-display text-7xl font-bold text-white/10 sm:text-8xl">01</span>
              <h3 className="mt-4 font-display text-2xl font-semibold sm:text-3xl">Найдите препарат</h3>
              <p className="mt-3 max-w-md text-white/60">
                Введите торговое название или действующее вещество — подсказки появятся сразу, пока вы печатаете.
              </p>
              <div className="pointer-events-none mt-10 space-y-2.5" aria-hidden="true">
                {items.slice(0, 3).map((m, i) => (
                  <div
                    key={m.id}
                    className={cx(
                      'flex items-center gap-3 rounded-2xl px-4 py-3 transition-all duration-500',
                      i === 0 ? 'bg-white text-ink-900' : 'bg-white/[0.06] text-white/70',
                    )}
                    style={{ marginLeft: `${i * 1.5}rem` }}
                  >
                    <CapsuleIcon seed={m.id} className="h-8 w-8" />
                    <span className="font-semibold">{m.name}</span>
                    <span className={cx('ml-auto hidden truncate text-xs sm:block', i === 0 ? 'text-ink-600/80' : 'text-white/65')}>
                      {m.active_ingredient}
                    </span>
                  </div>
                ))}
              </div>
            </SpotlightCard>

            <SpotlightCard className="reveal rounded-5xl border border-ink-900/5 bg-white p-8 md:col-span-2" style={{ '--d': '120ms' } as CSSProperties}>
              <span className="font-display text-5xl font-bold text-brand-100">02</span>
              <h3 className="mt-3 font-display text-xl font-semibold text-ink-900">Проверьте наличие</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-600/80">
                Аптеки, регион, адрес и дата последнего подтверждения.<br />
                Устаревшие данные мы честно помечаем.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">● В наличии</span>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">● Уточнить</span>
              </div>
            </SpotlightCard>

            <SpotlightCard
              className="reveal rounded-5xl bg-gradient-to-br from-brand-700 to-brand-900 p-8 text-white md:col-span-2"
              style={{ '--d': '220ms' } as CSSProperties}
            >
              <span className="font-display text-5xl font-bold text-white/20">03</span>
              <h3 className="mt-3 font-display text-xl font-semibold">Не нашли — оставьте запрос</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/90">
                Название, количество, регион и телефон.<br />
                Диагноз и документы не нужны.
              </p>
              <Link to="/request" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-lime-glow">
                Оставить запрос <ArrowIcon />
              </Link>
            </SpotlightCard>
          </div>
        </Container>
      </section>

      {/* ================= Каталог ================= */}
      <section aria-labelledby="catalog-preview" className="relative overflow-hidden bg-white">
        <div className="pointer-events-none absolute inset-0 bg-grid-light [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" aria-hidden="true" />
        <Container className="relative py-24 sm:py-32">
          <div className="reveal flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <Eyebrow>Каталог</Eyebrow>
              <h2 id="catalog-preview" className="mt-5 font-display text-3xl font-semibold text-ink-900 sm:text-5xl">
                Препараты в каталоге
              </h2>
            </div>
            <Link to="/catalog" className={buttonClass('secondary', 'md')}>
              Весь каталог <ArrowIcon />
            </Link>
          </div>
          <div className="mt-12">
            {popular.loading && (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-64" />
                ))}
              </div>
            )}
            {popular.error && <p className="py-8 text-ink-600/80">Каталог временно недоступен.</p>}
            {popular.data && (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {popular.data.items.map((m, i) => (
                  <div key={m.id} className="reveal" style={{ '--d': `${(i % 3) * 90}ms` } as CSSProperties}>
                    <MedicineCard m={m} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </Container>
      </section>

      {/* ================= Карта + доверие ================= */}
      <section className="relative">
        <Container className="py-24 sm:py-32">
          <div className="grid gap-5 lg:grid-cols-2">
            <Link
              to="/pharmacies"
              className="reveal group relative isolate flex min-h-[22rem] flex-col justify-end overflow-hidden rounded-5xl bg-ink-900 p-8 text-white sm:p-10"
            >
              {/* Стилизованная «карта» */}
              <div className="absolute inset-0 -z-10 bg-grid opacity-60" aria-hidden="true" />
              <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <path d="M-10 200 C 80 140, 160 240, 260 160 S 380 120, 420 150" stroke="rgb(94 234 212 / 0.25)" strokeWidth="2" fill="none" strokeDasharray="6 8" />
                <path d="M-10 90 C 100 130, 200 40, 300 90 S 400 60, 420 70" stroke="rgb(212 255 90 / 0.2)" strokeWidth="2" fill="none" />
              </svg>
              {[
                ['18%', '30%'],
                ['46%', '22%'],
                ['70%', '42%'],
                ['30%', '56%'],
                ['82%', '18%'],
              ].map(([l, t], i) => (
                <span key={i} className="absolute -z-10" style={{ left: l, top: t }} aria-hidden="true">
                  <span className="absolute -inset-3 animate-ping-soft rounded-full bg-lime-glow/40" style={{ animationDelay: `${i * 0.4}s` }} />
                  <span className="relative block h-3.5 w-3.5 rounded-full border-2 border-ink-900 bg-lime-glow" />
                </span>
              ))}
              <div className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-gradient-to-t from-ink-900 to-transparent" aria-hidden="true" />
              <Eyebrow dark>Карта</Eyebrow>
              <h3 className="mt-4 font-display text-3xl font-semibold sm:text-4xl">Аптеки рядом с вами</h3>
              <p className="mt-2 max-w-md text-white/60">Фильтр по региону, адреса, телефоны и точки на карте.</p>
              <span className="mt-6 inline-flex items-center gap-2 font-semibold text-lime-glow">
                Открыть карту <ArrowIcon className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>

            <div className="grid gap-5 sm:grid-cols-2">
              {[
                {
                  t: 'Только подтверждённое',
                  d: '«В наличии» — лишь при свежем подтверждении аптекой с датой проверки.',
                  icon: 'M5 12l4 4L19 6',
                },
                {
                  t: 'Без лишних данных',
                  d: 'Для запроса нужен только телефон.\nДиагноз и рецепты не собираем.',
                  icon: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z',
                },
                {
                  t: 'Честные статусы',
                  d: 'Данные старше 7 дней автоматически получают пометку «требует проверки».',
                  icon: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
                },
                {
                  t: 'Не аптека',
                  d: 'Мы не продаём лекарства и не назначаем лечение — только помогаем найти.',
                  icon: 'M4.5 12.5l8-8a4.95 4.95 0 0 1 7 7l-8 8a4.95 4.95 0 0 1-7-7zM8.5 8.5l7 7',
                },
              ].map((f, i) => (
                <div
                  key={f.t}
                  className="reveal rounded-4xl border border-ink-900/5 bg-white p-6 transition hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgb(4_17_15/0.3)]"
                  style={{ '--d': `${i * 90}ms` } as CSSProperties}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={f.icon} />
                    </svg>
                  </span>
                  <h3 className="mt-4 font-display text-lg font-semibold text-ink-900">{f.t}</h3>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-600/80">{f.d}</p>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* ================= Студенты ================= */}
      <section>
        <Container className="pb-8">
          <div className="reveal relative isolate overflow-hidden rounded-5xl bg-gradient-to-br from-lime-glow via-brand-300 to-sky-glow p-8 sm:p-14">
            <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/40 blur-3xl" aria-hidden="true" />
            <div className="relative grid items-center gap-8 md:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink-900/60">Студенческая программа</p>
                <h2 className="mt-3 break-words font-display text-2xl font-semibold leading-tight text-ink-900 sm:text-4xl">
                  Учитесь на фармацевта, медика или разработчика?<br />
                  Присоединяйтесь.
                </h2>
                <p className="mt-3 max-w-lg text-ink-900/70">Практика на реальном проекте: проверка данных, аналитика, разработка и дизайн.</p>
              </div>
              <div className="flex flex-wrap gap-3 md:justify-end">
                <Link to="/students" className={buttonClass('primary', 'lg')}>
                  Подать заявку <ArrowIcon />
                </Link>
                <Link to="/about" className={cx(buttonClass('secondary', 'lg'), 'ring-0')}>
                  О проекте
                </Link>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  )
}
