import axios, { AxiosError } from 'axios'
import { parseRetryAfter } from '../lib/antispam'

const TOKEN_KEY = 'mediflow.token'

interface StoredToken {
  token: string
  expiresAt: number
}

export const tokenStorage = {
  get(): string | null {
    try {
      const raw = localStorage.getItem(TOKEN_KEY)
      if (!raw) return null
      const data = JSON.parse(raw) as StoredToken
      if (Date.now() >= data.expiresAt) {
        localStorage.removeItem(TOKEN_KEY)
        return null
      }
      return data.token
    } catch {
      return null
    }
  },
  set(token: string, expiresInSec: number) {
    const data: StoredToken = { token, expiresAt: Date.now() + expiresInSec * 1000 }
    localStorage.setItem(TOKEN_KEY, JSON.stringify(data))
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
  },
}

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((config) => {
  const token = tokenStorage.get()
  if (token && config.url?.startsWith('/api/admin')) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (token && config.url === '/api/auth/me') {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

/** Подписчики на «сессия истекла» — AuthContext разлогинивает пользователя. */
type Listener = () => void
const unauthorizedListeners = new Set<Listener>()
export function onUnauthorized(fn: Listener) {
  unauthorizedListeners.add(fn)
  return () => {
    unauthorizedListeners.delete(fn)
  }
}

http.interceptors.response.use(
  (r) => r,
  (error: AxiosError) => {
    const url = error.config?.url ?? ''
    if (error.response?.status === 401 && url !== '/api/auth/login') {
      tokenStorage.clear()
      unauthorizedListeners.forEach((fn) => fn())
    }
    return Promise.reject(error)
  },
)

/** Ошибка API в удобном для UI виде. */
export interface ApiError {
  message: string
  /** Ошибки по полям формы (из 422 FastAPI: detail[].loc / detail[].msg) */
  fields: Record<string, string>
  status?: number
  /** Для 429: через сколько секунд можно повторить (заголовок Retry-After) */
  retryAfter?: number
}

interface FastApiValidationItem {
  loc: (string | number)[]
  msg: string
  type?: string
}

function humanizePydanticMsg(msg: string): string {
  return msg
    .replace(/^Value error, /, '')
    .replace(/^Input should be greater than or equal to (\d+)/, 'Значение должно быть не меньше $1')
    .replace(/^Input should be less than or equal to (\d+)/, 'Значение должно быть не больше $1')
    .replace(/^String should have at least (\d+) characters?/, 'Минимум символов: $1')
    .replace(/^String should have at most (\d+) characters?/, 'Максимум символов: $1')
    .replace(/^Field required/, 'Обязательное поле')
    .replace(/^value is not a valid email address.*/, 'Некорректный email')
    .replace(/^Input should be a valid integer.*/, 'Введите целое число')
    .replace(/^Input should be a valid number.*/, 'Введите число')
}

export function toApiError(err: unknown): ApiError {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return {
        message: 'Нет связи с сервером. Проверьте интернет или попробуйте позже.',
        fields: {},
      }
    }
    const { status, data } = err.response
    const detail = (data as { detail?: unknown })?.detail
    const fields: Record<string, string> = {}
    let message = ''

    if (Array.isArray(detail)) {
      const general: string[] = []
      for (const item of detail as FastApiValidationItem[]) {
        const loc = item.loc?.filter((p) => p !== 'body' && p !== 'query') ?? []
        const field = loc[loc.length - 1]
        const msg = humanizePydanticMsg(item.msg ?? 'Некорректное значение')
        if (typeof field === 'string') fields[field] = msg
        else general.push(msg)
      }
      message = general[0] ?? 'Проверьте правильность заполнения полей.'
    } else if (typeof detail === 'string') {
      message = detail
    }

    if (!message) {
      if (status === 401) message = 'Требуется вход администратора.'
      else if (status === 403) message = 'Недостаточно прав.'
      else if (status === 404) message = 'Не найдено.'
      else if (status === 429) message = 'Слишком много запросов. Попробуйте позже.'
      else if (status >= 500) message = 'Ошибка сервера. Попробуйте позже.'
      else message = 'Не удалось выполнить запрос.'
    }
    const retryAfter = status === 429 ? parseRetryAfter(err.response.headers?.['retry-after']) : null
    return { message, fields, status, ...(retryAfter ? { retryAfter } : {}) }
  }
  return { message: 'Что-то пошло не так.', fields: {} }
}
