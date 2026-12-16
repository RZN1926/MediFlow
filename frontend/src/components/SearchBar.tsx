import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/api'
import type { Medicine } from '../api/types'
import { medicineSubtitle } from '../lib/format'
import { useDebounced } from '../lib/useAsync'
import { cx, DemoBadge } from './ui'

interface Props {
  initial?: string
  size?: 'md' | 'lg'
  /** Тёмная «стеклянная» версия для героя */
  dark?: boolean
  /** Если передан — вызывается при отправке вместо перехода в каталог */
  onSubmit?: (q: string) => void
  autoFocus?: boolean
}

/** Поиск по названию или действующему веществу с подсказками из /api/medicines/search. */
export default function SearchBar({ initial = '', size = 'md', dark, onSubmit, autoFocus }: Props) {
  const [value, setValue] = useState(initial)
  const [suggestions, setSuggestions] = useState<Medicine[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const navigate = useNavigate()
  const listId = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const debounced = useDebounced(value.trim(), 250)

  useEffect(() => {
    setValue(initial)
  }, [initial])

  useEffect(() => {
    if (debounced.length < 2) {
      setSuggestions([])
      return
    }
    let cancelled = false
    api
      .searchMedicines(debounced, 6)
      .then((res) => {
        if (!cancelled) setSuggestions(res)
      })
      .catch(() => {
        if (!cancelled) setSuggestions([])
      })
    return () => {
      cancelled = true
    }
  }, [debounced])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setOpen(false)
    if (active >= 0 && suggestions[active]) {
      navigate(`/medicines/${suggestions[active].id}`)
      return
    }
    const q = value.trim()
    if (onSubmit) onSubmit(q)
    else navigate(q ? `/catalog?q=${encodeURIComponent(q)}` : '/catalog')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1))
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const showList = open && suggestions.length > 0 && value.trim().length >= 2

  return (
    <div ref={wrapRef} className="relative w-full">
      <form
        role="search"
        onSubmit={submit}
        className={cx(
          'flex w-full items-center gap-2 rounded-full p-1.5 transition-shadow',
          dark
            ? 'bg-white shadow-[0_30px_80px_-20px_rgb(52_211_159/0.45)] ring-1 ring-white/30 focus-within:ring-4 focus-within:ring-lime-glow/40'
            : 'bg-white ring-1 ring-ink-900/10 focus-within:ring-4 focus-within:ring-brand-100 focus-within:ring-offset-0',
        )}
      >
        <label htmlFor={`${listId}-input`} className="sr-only">
          Название лекарства или действующее вещество
        </label>
        <div className="relative flex-1">
          <svg
            className={cx('pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-600/50', size === 'lg' ? 'h-5 w-5' : 'h-4 w-4')}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            id={`${listId}-input`}
            type="search"
            autoComplete="off"
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setOpen(true)
              setActive(-1)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Парацетамол, ибупрофен…"
            role="combobox"
            aria-expanded={showList}
            aria-controls={`${listId}-list`}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-opt-${active}` : undefined}
            maxLength={100}
            className={cx(
              'block w-full rounded-full border-0 bg-transparent font-medium text-ink-900 placeholder:font-normal placeholder:text-ink-600/40 focus:outline-none focus:ring-0',
              size === 'lg' ? 'py-3.5 pl-12 pr-3 text-base sm:text-lg' : 'py-2 pl-10 pr-2 text-sm',
            )}
          />
        </div>
        <button
          type="submit"
          className={cx(
            'group inline-flex shrink-0 items-center gap-2 rounded-full bg-ink-900 font-semibold text-white transition hover:bg-brand-700',
            size === 'lg' ? 'px-6 py-3.5 text-base sm:px-8' : 'px-5 py-2 text-sm',
          )}
        >
          Найти
          <svg viewBox="0 0 20 20" className="hidden h-4 w-4 transition-transform group-hover:translate-x-0.5 sm:block" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 10h12M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>

      {showList && (
        <ul
          id={`${listId}-list`}
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-3 animate-pop overflow-hidden rounded-3xl border border-ink-900/5 bg-white p-2 text-left shadow-[0_30px_80px_-20px_rgb(4_17_15/0.45)]"
        >
          {suggestions.map((m, i) => (
            <li
              key={m.id}
              id={`${listId}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                setOpen(false)
                navigate(`/medicines/${m.id}`)
              }}
              onMouseEnter={() => setActive(i)}
              className={cx('flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3 transition-colors', i === active && 'bg-brand-50')}
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold text-ink-900">{m.name}</span>
                <span className="block truncate text-xs text-ink-600/60">{medicineSubtitle(m)}</span>
              </span>
              {m.is_demo && <DemoBadge />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
