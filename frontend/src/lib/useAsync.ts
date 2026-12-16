import { useCallback, useEffect, useRef, useState } from 'react'
import { toApiError, type ApiError } from '../api/client'

interface AsyncState<T> {
  data: T | undefined
  error: ApiError | null
  loading: boolean
  reload: () => void
  setData: (updater: T | ((prev: T | undefined) => T)) => void
}

/**
 * Загружает данные и даёт состояния loading / error / data.
 * Пересоздаёт запрос при изменении deps; устаревшие ответы игнорируются.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setDataState] = useState<T | undefined>(undefined)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const callId = useRef(0)

  useEffect(() => {
    const id = ++callId.current
    setLoading(true)
    setError(null)
    fn()
      .then((res) => {
        if (id === callId.current) setDataState(res)
      })
      .catch((err) => {
        if (id === callId.current) setError(toApiError(err))
      })
      .finally(() => {
        if (id === callId.current) setLoading(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  const setData = useCallback((updater: T | ((prev: T | undefined) => T)) => {
    setDataState((prev) => (typeof updater === 'function' ? (updater as (p: T | undefined) => T)(prev) : updater))
  }, [])

  return { data, error, loading, reload, setData }
}

/** Значение с задержкой — чтобы не дёргать API на каждую букву. */
export function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} — MediFlow` : 'MediFlow — поиск лекарств'
  }, [title])
}
