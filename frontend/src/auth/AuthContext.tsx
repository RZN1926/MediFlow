import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../api/api'
import { onUnauthorized, tokenStorage } from '../api/client'
import type { User } from '../api/types'

interface AuthState {
  user: User | null
  /** true, пока проверяем сохранённый токен при загрузке страницы */
  checking: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(() => tokenStorage.get() !== null)

  // Проверяем сохранённый токен через /api/auth/me
  useEffect(() => {
    if (!tokenStorage.get()) return
    api
      .me()
      .then((u) => setUser(u.role === 'admin' ? u : null))
      .catch(() => {
        tokenStorage.clear()
        setUser(null)
      })
      .finally(() => setChecking(false))
  }, [])

  useEffect(() => onUnauthorized(() => setUser(null)), [])

  const login = useCallback(async (email: string, password: string) => {
    const t = await api.login(email, password)
    tokenStorage.set(t.access_token, t.expires_in)
    try {
      const u = await api.me()
      if (u.role !== 'admin') {
        tokenStorage.clear()
        throw new Error('Недостаточно прав: требуется роль администратора.')
      }
      setUser(u)
    } catch (e) {
      tokenStorage.clear()
      throw e
    }
  }, [])

  const logout = useCallback(() => {
    tokenStorage.clear()
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, checking, login, logout }), [user, checking, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
