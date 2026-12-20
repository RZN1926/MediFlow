import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowIcon, buttonClass, Container, Eyebrow, PageHero } from '../components/ui'
import { useDocumentTitle } from '../lib/useAsync'

const PROBLEMS = [
  { n: '01', t: 'Информация разрознена', d: 'Сведения о наличии лекарств разбросаны по десяткам аптек и сайтов.' },
  { n: '02', t: 'Регионы отличаются', d: 'То, что легко найти в Бишкеке, может быть недоступно в другом регионе.' },
  { n: '03', t: 'Обзвон отнимает время', d: 'Пациенты и их близкие часами звонят по аптекам вместо отдыха и лечения.' },
]

const FEATURES = [
  'Каталог лекарств с поиском по названию и действующему веществу',
  'Наличие в аптеках с датой последнего подтверждения',
  'Запрос на поиск, если препарат не найден или его нет в каталоге',
  'Карта аптек с адресами и телефонами',
]

export default function About() {
  useDocumentTitle('О проекте')
  return (
    <>
      <PageHero
        eyebrow="О проекте"
        title={
          <>
            Делаем лекарства <span className="text-gradient">ближе</span> к тем, кому они нужны
          </>
        }
        subtitle="MediFlow — платформа поиска лекарств, проверки доступности и отправки запросов пациентами в Кыргызстане."
      />

      <Container className="py-20 sm:py-28">
        {/* Миссия */}
        <div className="reveal grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <Eyebrow>Миссия</Eyebrow>
          <p className="font-display text-2xl font-semibold leading-snug text-ink-900 sm:text-3xl">
            Помочь пациентам и их близким <span className="text-brand-700">быстро находить</span> информацию о доступности
            нужных лекарств — и отправлять запрос, если препарат не найден.
          </p>
        </div>

        {/* Проблема */}
        <div className="mt-24">
          <h2 className="reveal font-display text-3xl font-semibold text-ink-900 sm:text-4xl">Проблема</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {PROBLEMS.map((p, i) => (
              <div
                key={p.n}
                className="reveal group rounded-5xl border border-ink-900/[0.06] bg-white p-8 transition duration-500 hover:-translate-y-1.5 hover:bg-ink-900 hover:text-white"
                style={{ '--d': `${i * 100}ms` } as CSSProperties}
              >
                <span className="font-display text-5xl font-bold text-brand-100 transition group-hover:text-lime-glow">{p.n}</span>
                <h3 className="mt-6 font-display text-xl font-semibold">{p.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600/80 transition group-hover:text-white/60">{p.d}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Что делаем */}
        <div className="reveal mt-24 overflow-hidden rounded-5xl bg-ink-900 p-8 text-white sm:p-14">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <Eyebrow dark>Решение</Eyebrow>
              <h2 className="mt-5 font-display text-3xl font-semibold sm:text-4xl">Что мы делаем</h2>
              <p className="mt-4 max-w-md text-white/60">Собираем подтверждённые сведения о лекарствах и аптеках в одном месте.</p>
            </div>
            <ul className="space-y-3">
              {FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-4 rounded-3xl glass-dark p-5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime-glow text-ink-900">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                      <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className="font-medium text-white/90">{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Ограничения + партнёрство */}
        <div className="mt-24 grid gap-5 lg:grid-cols-2">
          <section className="reveal rounded-5xl bg-amber-50 p-8 ring-1 ring-amber-200 sm:p-10">
            <h2 className="font-display text-2xl font-semibold text-ink-900">Ограничения</h2>
            <p className="mt-4 leading-relaxed text-amber-950/80">
              MediFlow — информационный сервис поиска и направления запросов.<br />
              Мы не являемся аптекой, медицинской
              организацией или производителем лекарств, не продаём препараты, не назначаем лечение, не подбираем дозировки и
              не рекомендуем замену препаратов.<br />
              Наличие не гарантируется без подтверждения уполномоченной аптеки.
            </p>
          </section>

          <section className="reveal rounded-5xl border border-ink-900/[0.06] bg-white p-8 sm:p-10" style={{ '--d': '120ms' } as CSSProperties}>
            <h2 className="font-display text-2xl font-semibold text-ink-900">Партнёрство</h2>
            <p className="mt-4 leading-relaxed text-ink-600/80">
              Приглашаем к сотрудничеству аптеки, профильные университеты, фармацевтические факультеты и лицензированных
              участников рынка.<br />
              Аптеки подключаются после проверки; на следующем этапе появится кабинет аптеки для
              самостоятельного обновления наличия.
            </p>
            <ul className="mt-5 space-y-1 text-sm text-ink-700">
              <li>Email: info@mediflow.kg (демо)</li>
              <li>Город: Бишкек, Кыргызстан</li>
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/catalog" className={buttonClass('primary')}>
                Найти лекарство <ArrowIcon />
              </Link>
              <Link to="/students" className={buttonClass('secondary')}>
                Студенческая программа
              </Link>
            </div>
          </section>
        </div>
      </Container>
    </>
  )
}
