import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { Logo } from '../../components/Layout'
import { Container, cx, Loading } from '../../components/ui'
import { adminPath } from '../../lib/adminPath'
import { useNoIndex } from '../../lib/useNoIndex'

const TABS = [
  { to: adminPath('requests'), label: 'Запросы' },
  { to: adminPath('medicines'), label: 'Лекарства' },
  { to: adminPath('pharmacies'), label: 'Аптеки' },
  { to: adminPath('availability'), label: 'Наличие' },
  { to: adminPath('students'), label: 'Студ. заявки' },
]

/** Пускает только авторизованного администратора (AC-07). */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, checking } = useAuth()
  const location = useLocation()
  if (checking) return <Loading label="Проверяем доступ…" />
  if (!user) return <Navigate to={adminPath('login')} replace state={{ from: location.pathname }} />
  return <>{children}</>
}

export default function AdminLayout() {
  useNoIndex()
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-[#f4f7f5]">
      <header className="relative isolate overflow-hidden bg-ink-900 text-white">
        <div className="pointer-events-none absolute -left-20 -top-40 h-80 w-[40rem] rounded-full bg-brand-500/25 blur-[100px]" aria-hidden="true" />
        <Container className="relative flex h-20 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="hidden rounded-full bg-lime-glow px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-ink-900 sm:inline">
              Админ
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden rounded-full glass-dark px-3 py-1.5 text-white/70 md:inline">{user?.email ?? user?.full_name}</span>
            <NavLink to="/" className="rounded-full px-3 py-1.5 font-semibold text-white/70 transition hover:text-white">
              На сайт
            </NavLink>
            <button
              onClick={() => {
                logout()
                navigate(adminPath('login'))
              }}
              className="rounded-full px-3 py-1.5 font-semibold text-rose-300 transition hover:bg-rose-500/15"
            >
              Выйти
            </button>
          </div>
        </Container>
        <Container className="relative pb-4">
          <nav className="flex gap-1.5 overflow-x-auto" aria-label="Разделы админ-панели">
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                className={({ isActive }) =>
                  cx(
                    'whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition',
                    isActive ? 'bg-lime-glow text-ink-900' : 'text-white/65 hover:bg-white/10 hover:text-white',
                  )
                }
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
        </Container>
      </header>
      <Container className="py-8 sm:py-10">
        <Outlet />
      </Container>
    </div>
  )
}
