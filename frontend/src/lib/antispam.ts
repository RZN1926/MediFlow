/** Клиентская защита формы запроса от спама. Основная защита — лимиты на сервере. */

/** Быстрее этого человек форму не заполнит (препарат, регион, телефон, согласие). */
export const MIN_FILL_MS = 3000

export function filledTooFast(startedAt: number, now: number = Date.now()): boolean {
  return now - startedAt < MIN_FILL_MS
}

/** Значение заголовка Retry-After в секундах; null, если его нет или он некорректен. */
export function parseRetryAfter(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : null
}

/** «45 с», «2:05», «1 ч 05 мин» — сколько осталось ждать. */
export function formatWait(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  if (s < 60) return `${s} с`
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  const h = Math.floor(s / 3600)
  const m = Math.ceil((s % 3600) / 60)
  return m === 60 ? `${h + 1} ч` : `${h} ч ${String(m).padStart(2, '0')} мин`
}
