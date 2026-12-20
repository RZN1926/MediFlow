import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/api'
import { toApiError } from '../api/client'
import type { ChatMessage, ChatSource } from '../api/types'
import { cx } from './ui'

interface UiMessage extends ChatMessage {
  sources?: ChatSource[]
}

const EXAMPLES = ['Где купить АЦЦ?', 'Что известно о препарате Абенол?']

/** Плавающий чат-ассистент. Показывается, только если бэкенд сообщает, что чат включён. */
export default function ChatWidget() {
  const [enabled, setEnabled] = useState(false)
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let alive = true
    api
      .chatStatus()
      .then((s) => alive && setEnabled(s.enabled))
      .catch(() => alive && setEnabled(false))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages, loading, open])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!enabled) return null

  const send = async (text: string) => {
    const content = text.trim()
    if (!content || loading) return
    const next: UiMessage[] = [...messages, { role: 'user', content }]
    setMessages(next)
    setInput('')
    setError(null)
    setLoading(true)
    try {
      const res = await api.chat(next.map(({ role, content: c }) => ({ role, content: c })))
      setMessages([...next, { role: 'assistant', content: res.reply, sources: res.sources }])
    } catch (e) {
      const err = toApiError(e)
      setError(
        err.status === 429
          ? 'Слишком много вопросов подряд. Попробуйте чуть позже.'
          : err.message || 'Ассистент сейчас недоступен. Попробуйте позже.',
      )
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void send(input)
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open && (
        <section
          role="dialog"
          aria-label="Ассистент MediFlow"
          className="flex h-[32rem] max-h-[calc(100vh-7rem)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-ink-900/10 bg-white shadow-2xl"
        >
          <header className="flex items-start justify-between gap-3 bg-ink-900 px-5 py-4 text-white">
            <div>
              <p className="text-sm font-bold">Ассистент MediFlow</p>
              <p className="mt-0.5 text-xs text-white/60">Поиск лекарств и справка по карточке препарата</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full px-2 py-1 text-lg leading-none text-white/70 transition hover:text-white"
              aria-label="Закрыть чат"
            >
              ×
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-[#f4f7f5] px-4 py-4" aria-live="polite">
            <p className="rounded-2xl bg-brand-50 px-3 py-2 text-xs leading-relaxed text-brand-900">
              Я не врач и не даю медицинских советов, диагнозов и дозировок.<br />
              Наличие в аптеках может быть устаревшим
              или тестовым, уточняйте по телефону аптеки.
            </p>

            {messages.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => void send(ex)}
                    className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 transition hover:bg-brand-50"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div
                  className={cx(
                    'max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                    m.role === 'user' ? 'bg-brand-600 text-white' : 'border border-ink-900/10 bg-white text-ink-900',
                  )}
                >
                  {m.content}
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-ink-900/10 pt-2">
                      {m.sources.map((s) => (
                        <Link
                          key={s.medicine_id}
                          to={`/medicines/${s.medicine_id}`}
                          className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800 hover:bg-brand-100"
                        >
                          Карточка: {s.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && <p className="text-xs text-ink-600">Ассистент печатает…</p>}
            {error && (
              <p role="alert" className="rounded-2xl bg-red-50 px-3 py-2 text-xs text-red-800">
                {error}
              </p>
            )}
          </div>

          <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-ink-900/10 bg-white p-3">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1000}
              placeholder="Название лекарства или вопрос"
              aria-label="Сообщение ассистенту"
              className="min-w-0 flex-1 rounded-full border border-ink-900/15 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="rounded-full bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Отправить
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Закрыть чат' : 'Открыть чат с ассистентом'}
        className="flex h-14 items-center gap-2 rounded-full bg-ink-900 px-5 text-sm font-bold text-white shadow-xl transition hover:bg-ink-800"
      >
        <span aria-hidden="true">💬</span>
        {open ? 'Закрыть' : 'Спросить'}
      </button>
    </div>
  )
}
