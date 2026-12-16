import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { adminPath } from '../lib/adminPath'
import ChatWidget from './ChatWidget'
import ThemeToggle from './ThemeToggle'
import { useRevealOnScroll } from '../lib/useReveal'
import { ArrowIcon, buttonClass, Container, cx } from './ui'

const NAV = [
  { to: '/catalog', label: 'Каталог' },
  { to: '/pharmacies', label: 'Аптеки' },
  { to: '/students', label: 'Студентам' },
  { to: '/about', label: 'О проекте' },
]

export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="mf-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d4ff5a" />
          <stop offset="0.55" stopColor="#34d39f" />
          <stop offset="1" stopColor="#5eead4" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="#071a17" />
      <g transform="rotate(-45 20 20)">
        <rect x="8" y="14" width="24" height="12" rx="6" fill="url(#mf-g)" />
        <rect x="20" y="14" width="12" height="12" rx="0" fill="#fff" opacity="0.92" />
        <rect x="20" y="14" width="12" height="12" rx="6" fill="#fff" opacity="0.92" />
        <rect x="19.4" y="14" width="1.2" height="12" fill="#071a17" opacity="0.25" />
      </g>
    </svg>
  )
}

export function Logo({ dark = true }: { dark?: boolean }) {
  return (
    <Link to="/" className="group flex items-center gap-2.5" aria-label="MediFlow — на главную">
      <LogoMark className="h-9 w-9 transition-transform duration-500 group-hover:rotate-[20deg]" />
      <span className={cx('font-display text-lg font-semibold tracking-tight', dark ? 'text-white' : 'text-ink-900')}>
        Medi<span className={dark ? 'text-brand-300' : 'text-brand-700'}>Flow</span>
      </span>
    </Link>
  )
}

function Header() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const location = useLocation()
  const { user } = useAuth()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cx(
      'rounded-full px-4 py-2 text-sm font-semibold transition-colors',
      isActive ? 'bg-white/15 text-white' : 'text-white/70 hover:text-white',
    )

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      {/* Обязательная пометка демо-данных (ТЗ AC-10) */}
      <div className="bg-amber-300 text-amber-950">
        <Container className="flex items-center justify-center gap-2 py-1.5 text-center text-[11px] font-semibold sm:text-xs">
          <span className="rounded-full bg-amber-950 px-1.5 py-px text-[10px] font-bold tracking-wider text-amber-200">ДЕМО</span>
          Демонстрационная версия: аптеки вымышленные, наличие не является реальным
        </Container>
      </div>

      <Container className="pt-3">
        <div
          className={cx(
            'flex h-16 items-center justify-between gap-4 rounded-full pl-4 pr-2 transition-all duration-500',
            scrolled ? 'bg-ink-900/85 shadow-[0_20px_50px_-20px_rgb(4_17_15/0.6)] ring-1 ring-white/10 backdrop-blur-xl' : 'bg-transparent',
          )}
        >
          <Logo />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Основная навигация">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={linkClass}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            {user && (
              <Link to={adminPath()} className="rounded-full px-4 py-2 text-sm font-semibold text-white/60 transition hover:text-white">
                Админ-панель
              </Link>
            )}
            <ThemeToggle />
            <Link to="/request" className={buttonClass('accent', 'md')}>
              Запросить лекарство
              <ArrowIcon />
            </Link>
          </div>
          <ThemeToggle className="ml-auto lg:hidden" />
          <button
            className="flex h-12 w-12 items-center justify-center rounded-full text-white glass-dark lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Закрыть меню' : 'Открыть меню'}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" /> : <path d="M4 8h16M4 16h16" strokeLinecap="round" />}
            </svg>
          </button>
        </div>

        {open && (
          <nav
            id="mobile-nav"
            className="mt-2 animate-pop rounded-4xl bg-ink-900/95 p-3 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl lg:hidden"
            aria-label="Мобильная навигация"
          >
            {[...NAV, { to: '/request', label: 'Запросить лекарство' }].map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cx('flex items-center justify-between rounded-2xl px-4 py-3.5 font-semibold', isActive ? 'bg-white/10 text-white' : 'text-white/80')
                }
              >
                {n.label}
                <ArrowIcon className="h-4 w-4 opacity-50" />
              </NavLink>
            ))}
            {user && (
              <NavLink to={adminPath()} className="mt-1 block rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65">
                Админ-панель
              </NavLink>
            )}
          </nav>
        )}
      </Container>
    </header>
  )
}

function Footer() {
  return (
    <footer className="relative isolate mt-24 overflow-hidden bg-ink-950 text-white">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-brand-500/20 blur-[120px]" aria-hidden="true" />
      <Container className="relative pt-20">
        <div className="reveal flex flex-col items-start justify-between gap-8 border-b border-white/10 pb-14 md:flex-row md:items-end">
          <h2 className="max-w-2xl font-display text-3xl font-semibold leading-tight sm:text-5xl">
            Не нашли лекарство? <span className="text-gradient">Мы поищем за вас.</span>
          </h2>
          <Link to="/request" className={buttonClass('accent', 'lg')}>
            Оставить запрос <ArrowIcon />
          </Link>
        </div>

        <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/65">
              Информационный сервис поиска лекарств и отправки запросов в Кыргызстане. Не является аптекой, не продаёт
              препараты, не назначает лечение. Наличие подтверждается только аптекой. Перед приёмом лекарств
              проконсультируйтесь с врачом.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">Разделы</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[...NAV, { to: '/request', label: 'Запрос лекарства' }].map((n) => (
                <li key={n.to}>
                  <Link to={n.to} className="text-white/70 transition hover:text-lime-glow">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">Контакты</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/70">
              <li>info@mediflow.kg (демо)</li>
              <li>Бишкек, Кыргызстан</li>
            </ul>
          </div>
        </div>
      </Container>
      <div className="relative select-none overflow-hidden" aria-hidden="true">
        <p className="translate-y-[18%] text-center font-display text-[22vw] font-bold leading-none tracking-tighter text-white/[0.04]">
          MediFlow
        </p>
      </div>
      <div className="relative border-t border-white/10 py-5 text-center text-xs text-white/65">
        © {new Date().getFullYear()} MediFlow · Учебный MVP-проект
      </div>
    </footer>
  )
}

export default function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  useRevealOnScroll(pathname)

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Перейти к содержимому
      </a>
      <Header />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <ChatWidget />
    </div>
  )
}
