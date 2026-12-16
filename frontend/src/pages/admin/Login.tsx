import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toApiError } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Logo } from '../../components/Layout'
import { Alert, ArrowIcon, Aurora, Button, Field, inputClass } from '../../components/ui'
import { adminPath } from '../../lib/adminPath'
import { useDocumentTitle } from '../../lib/useAsync'
import { useNoIndex } from '../../lib/useNoIndex'

export default function Login() {
  useDocumentTitle('Вход администратора')
  useNoIndex()
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? adminPath('requests')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  if (user) return <Navigate to={from} replace />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Введите email и пароль')
      return
    }
    setError(null)
    setLoading(true)
    try {
      await login(email.trim(), password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error && !('isAxiosError' in err) ? err.message : toApiError(err).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-ink-900 px-4">
      <Aurora />
      <div className="relative w-full max-w-md animate-pop">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-5xl bg-white p-8 shadow-[0_40px_120px_-30px_rgb(0_0_0/0.6)] sm:p-10">
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink-900">С возвращением</h1>
            <p className="mt-1 text-sm text-ink-600/60">Вход для администратора MediFlow</p>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Email" htmlFor="l-email" required>
            <input
              id="l-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass()}
            />
          </Field>
          <Field label="Пароль" htmlFor="l-password" required>
            <input
              id="l-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass()}
            />
          </Field>
          <Button type="submit" size="lg" loading={loading} className="w-full">
            Войти <ArrowIcon />
          </Button>
        </form>
        <p className="mt-6 text-center text-xs text-white/45">Доступ только для уполномоченных администраторов.</p>
      </div>
    </div>
  )
}
