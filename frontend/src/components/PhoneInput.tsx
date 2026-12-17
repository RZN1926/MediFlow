import { useLayoutEffect, useRef } from 'react'
import { formatLocalPhone, localPhoneDigits } from '../lib/format'
import { inputClass } from './ui'

const TEMPLATE = '___ ___ ___'

type Props = {
  id: string
  /** Только цифры местного номера (до 9), без +996 */
  value: string
  onChange: (digits: string) => void
  invalid?: boolean
  describedBy?: string
}

/** Поле телефона: фиксированный префикс +996, вводятся только цифры, они встают в слоты «___ ___ ___» по порядку. */
export default function PhoneInput({ id, value, onChange, invalid, describedBy }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  const caretDigits = useRef<number | null>(null)
  const shown = formatLocalPhone(value)

  // после перерисовки возвращаем курсор туда, где он был (по числу цифр слева от него)
  useLayoutEffect(() => {
    const el = ref.current
    const n = caretDigits.current
    if (!el || n === null || document.activeElement !== el) return
    caretDigits.current = null
    let pos = 0
    let seen = 0
    while (pos < shown.length && seen < n) {
      if (/\d/.test(shown[pos])) seen++
      pos++
    }
    el.setSelectionRange(pos, pos)
  })

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value
    const next = localPhoneDigits(raw)
    const before = raw.slice(0, e.target.selectionStart ?? raw.length).replace(/\D/g, '').length
    const rawDigits = raw.replace(/\D/g, '').length
    // если ввод пришлось «подрезать» (вставка с +996/0 или лишние цифры), курсор ставим в конец
    caretDigits.current = rawDigits === next.length ? before : next.length
    onChange(next)
  }

  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center font-medium text-ink-900">+996</span>
      {/* подсказка-шаблон: уже введённая часть прозрачная, остаётся видимым только хвост «___» */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-4 flex items-center whitespace-pre text-ink-600/60"
        style={{ left: '4.25rem' }}
      >
        <span className="invisible">{shown}</span>
        <span>{TEMPLATE.slice(shown.length)}</span>
      </span>
      <input
        ref={ref}
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        value={shown}
        onChange={handleChange}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={inputClass(invalid)}
        style={{ paddingLeft: '4.25rem' }}
      />
    </div>
  )
}