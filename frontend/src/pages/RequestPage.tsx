import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/api'
import { toApiError } from '../api/client'
import type { Medicine, RequestCreated } from '../api/types'
import { Alert, ArrowIcon, Aurora, Button, buttonClass, Container, cx, DemoBadge, Field, inputClass, PageHero, SuccessMark } from '../components/ui'
import { formatDateTime, medicineSubtitle, validateLocalPhone } from '../lib/format'
import { useAsync, useDebounced, useDocumentTitle } from '../lib/useAsync'
import PhoneInput from '../components/PhoneInput'
import { filledTooFast, formatWait } from '../lib/antispam'

interface FormState {
  medicine_name: string
  medicine_id: number | null
  requested_quantity: string
  region: string
  contact_phone: string
  comment: string
}

type Errors = Partial<Record<keyof FormState | 'consent', string>>

const COMMENT_MAX = 1000

function validate(f: FormState, consent: boolean): Errors {
  const e: Errors = {}
  if (!f.medicine_name.trim() && f.medicine_id === null) e.medicine_name = 'Укажите название препарата'
  else if (f.medicine_name.trim().length > 200) e.medicine_name = 'Слишком длинное название (максимум 200 символов)'

  const qty = Number(f.requested_quantity)
  if (!f.requested_quantity.trim()) e.requested_quantity = 'Укажите количество'
  else if (!Number.isInteger(qty) || qty < 1) e.requested_quantity = 'Количество — целое число от 1'
  else if (qty > 10000) e.requested_quantity = 'Не больше 10 000'

  if (!f.region) e.region = 'Выберите регион'
  const phoneErr = validateLocalPhone(f.contact_phone)
  if (phoneErr) e.contact_phone = phoneErr
  if (f.comment.length > COMMENT_MAX) e.comment = `Максимум ${COMMENT_MAX} символов`
  if (!consent) e.consent = 'Нужно согласие на обработку контактных данных'
  return e
}

export default function RequestPage() {
  useDocumentTitle('Запрос лекарства')
  const [params] = useSearchParams()
  const regions = useAsync(api.regions, [])

  const [form, setForm] = useState<FormState>(() => {
    const idParam = Number(params.get('medicine_id'))
    return {
      medicine_name: params.get('name') ?? '',
      medicine_id: Number.isInteger(idParam) && idParam > 0 ? idParam : null,
      requested_quantity: '1',
      region: '',
      contact_phone: '',
      comment: '',
    }
  })
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState<RequestCreated | null>(null)

  // Антиспам: ловушка для ботов, время заполнения и пауза после 429
  const [website, setWebsite] = useState('')
  const startedAt = useRef(0)
  useEffect(() => {
    startedAt.current = Date.now()
  }, [])
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000))
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return
    const t = setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= cooldownUntil) {
        clearInterval(t)
        setSubmitError(null)
      }
    }, 1000)
    return () => clearInterval(t)
  }, [cooldownUntil])

  // Подсказки из каталога: если пользователь выбирает препарат — запоминаем medicine_id
  const [suggestions, setSuggestions] = useState<Medicine[]>([])
  const [showSuggest, setShowSuggest] = useState(false)
  const debouncedName = useDebounced(form.medicine_name.trim(), 250)
  useEffect(() => {
    if (form.medicine_id !== null || debouncedName.length < 2) {
      setSuggestions([])
      return
    }
    let cancelled = false
    api
      .searchMedicines(debouncedName, 5)
      .then((r) => !cancelled && setSuggestions(r))
      .catch(() => !cancelled && setSuggestions([]))
    return () => {
      cancelled = true
    }
  }, [debouncedName, form.medicine_id])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || cooldownLeft > 0) return
    setSubmitError(null)
    const errs = validate(form, consent)
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      const first = Object.keys(errs)[0]
      document.getElementById(first === 'consent' ? 'consent' : `f-${first}`)?.focus()
      return
    }
    if (filledTooFast(startedAt.current)) {
      setSubmitError('Форма отправлена слишком быстро. Проверьте данные и нажмите «Отправить» ещё раз.')
      return
    }
    setSubmitting(true)
    try {
      const res = await api.createRequest({
        medicine_id: form.medicine_id,
        medicine_name: form.medicine_name.trim() || null,
        requested_quantity: Number(form.requested_quantity),
        region: form.region,
        contact_phone: `+996${form.contact_phone}`,
        comment: form.comment.trim() || null,
        website,
      })
      setCreated(res)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      const apiErr = toApiError(err)
      setErrors(apiErr.fields as Errors)
      setSubmitError(apiErr.message)
      if (apiErr.status === 429) {
        const t = Date.now()
        setNow(t)
        setCooldownUntil(t + (apiErr.retryAfter ?? 60) * 1000)
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (created) {
    return (
      <section className="relative isolate overflow-hidden bg-ink-900 pb-20 pt-40 text-white">
      <Aurora />
      <Container className="relative max-w-2xl">
        <div className="animate-pop rounded-5xl glass-dark p-8 text-center sm:p-12" role="status">
          <SuccessMark />
          <h1 className="mt-6 font-display text-3xl font-semibold sm:text-4xl">Запрос отправлен</h1>
          <p className="mt-3 text-white/65">
            Мы получили ваш запрос на «<strong>{created.medicine_name}</strong>» и свяжемся с вами по указанному телефону,
            когда появится информация.
          </p>
          <dl className="mx-auto mt-8 grid max-w-md grid-cols-3 gap-3 text-left">
            <div className="rounded-3xl bg-white/[0.06] p-4">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-white/65">Номер</dt>
              <dd className="mt-1 font-display text-xl font-semibold text-lime-glow">№ {created.id}</dd>
            </div>
            <div className="rounded-3xl bg-white/[0.06] p-4">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-white/65">Статус</dt>
              <dd className="mt-1 font-semibold">Новый</dd>
            </div>
            <div className="rounded-3xl bg-white/[0.06] p-4">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-white/65">Отправлен</dt>
              <dd className="mt-1 text-sm font-semibold">{formatDateTime(created.created_at)}</dd>
            </div>
          </dl>
          <p className="mt-8 text-xs text-white/65">
            MediFlow — информационный сервис и не гарантирует наличие препарата без подтверждения аптеки.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/catalog" className={buttonClass('accent', 'lg')}>
              Вернуться в каталог
            </Link>
            <button
              className={buttonClass('glass', 'lg')}
              onClick={() => {
                setCreated(null)
                setForm({ medicine_name: '', medicine_id: null, requested_quantity: '1', region: form.region, contact_phone: '', comment: '' })
                setConsent(false)
                startedAt.current = Date.now()
              }}
            >
              Отправить ещё один
            </button>
          </div>
        </div>
      </Container>
      </section>
    )
  }

  return (
    <>
    <PageHero
      crumbs={[{ label: 'Главная', to: '/' }, { label: 'Запрос лекарства' }]}
      eyebrow="Запрос"
      title={
        <>
          Не нашли лекарство? <span className="text-gradient">Мы поищем.</span>
        </>
      }
      subtitle="Оставьте запрос — мы постараемся найти предложение и свяжемся с вами по телефону."
    />
    <Container className="relative -mt-8 max-w-6xl pb-10">
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <form onSubmit={onSubmit} noValidate className="space-y-6 rounded-5xl border border-ink-900/[0.06] bg-white p-6 shadow-[0_40px_80px_-40px_rgb(4_17_15/0.35)] sm:p-10">
        {submitError && <Alert tone="error">{submitError}</Alert>}

        {/* Ловушка для ботов: люди это поле не видят и не заполняют */}
        <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
          <label htmlFor="f-website">Сайт (не заполняйте)</label>
          <input
            id="f-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        {/* Препарат */}
        <Field
          label="Препарат"
          htmlFor="f-medicine_name"
          required
          error={errors.medicine_name ?? errors.medicine_id}
          hint={"Название или действующее вещество.\nМожно указать препарат, которого нет в каталоге."}
        >
          {form.medicine_id !== null ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3">
              <span className="text-ink-900">
                <span className="font-medium">{form.medicine_name || `Препарат №${form.medicine_id}`}</span>
                <span className="ml-2 text-xs text-brand-700">из каталога</span>
              </span>
              <button
                type="button"
                className="text-sm font-medium text-brand-700 hover:underline"
                onClick={() => setForm((f) => ({ ...f, medicine_id: null }))}
              >
                Изменить
              </button>
            </div>
          ) : (
            <div className="relative">
              <input
                id="f-medicine_name"
                value={form.medicine_name}
                onChange={(e) => {
                  set('medicine_name', e.target.value)
                  setShowSuggest(true)
                }}
                onFocus={() => setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
                maxLength={200}
                autoComplete="off"
                aria-invalid={!!errors.medicine_name}
                aria-describedby={errors.medicine_name ? 'f-medicine_name-error' : undefined}
                className={inputClass(!!errors.medicine_name)}
                placeholder="Например: Инсулин гларгин"
              />
              {showSuggest && suggestions.length > 0 && (
                <ul className="absolute left-0 right-0 top-full z-20 mt-2 animate-pop overflow-hidden rounded-3xl border border-ink-900/5 bg-white p-2 shadow-[0_30px_80px_-20px_rgb(4_17_15/0.45)]">
                  <li className="px-3 pt-2 text-xs text-ink-600/80">Найдено в каталоге:</li>
                  {suggestions.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setForm((f) => ({ ...f, medicine_id: m.id, medicine_name: m.name }))
                          setShowSuggest(false)
                          setErrors((er) => ({ ...er, medicine_name: undefined }))
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left hover:bg-brand-50"
                      >
                        <span>
                          <span className="block font-medium text-ink-900">{m.name}</span>
                          <span className="block text-xs text-ink-600/80">{medicineSubtitle(m)}</span>
                        </span>
                        {m.is_demo && <DemoBadge />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Количество (упаковок)" htmlFor="f-requested_quantity" required error={errors.requested_quantity}>
            <input
              id="f-requested_quantity"
              type="number"
              inputMode="numeric"
              min={1}
              max={10000}
              step={1}
              value={form.requested_quantity}
              onChange={(e) => set('requested_quantity', e.target.value)}
              aria-invalid={!!errors.requested_quantity}
              className={inputClass(!!errors.requested_quantity)}
            />
          </Field>

          <Field label="Регион" htmlFor="f-region" required error={errors.region}>
            <select
              id="f-region"
              value={form.region}
              onChange={(e) => set('region', e.target.value)}
              aria-invalid={!!errors.region}
              className={cx(inputClass(!!errors.region), 'select-chevron')}
              disabled={regions.loading}
            >
              <option value="">{regions.loading ? 'Загрузка…' : 'Выберите регион'}</option>
              {regions.data?.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {regions.error && <p className="mt-1.5 text-sm text-rose-600">Не удалось загрузить регионы. {regions.error.message}</p>}
          </Field>
        </div>

        <Field
          label="Контактный телефон"
          htmlFor="f-contact_phone"
          required
          error={errors.contact_phone}
          hint="Например: +996 555 123 456"
        >
          <PhoneInput
            id="f-contact_phone"
            value={form.contact_phone}
            onChange={(v) => set('contact_phone', v)}
            invalid={!!errors.contact_phone}
          />
        </Field>

        <Field label="Комментарий" htmlFor="f-comment" error={errors.comment} hint="Например, удобное время для звонка или допустимая дозировка.">
          <textarea
            id="f-comment"
            rows={3}
            value={form.comment}
            onChange={(e) => set('comment', e.target.value)}
            maxLength={COMMENT_MAX}
            className={inputClass(!!errors.comment)}
            placeholder="Не указывайте диагноз и медицинские сведения"
          />
          <p className="mt-1 text-right text-xs text-ink-600/80">
            {form.comment.length}/{COMMENT_MAX}
          </p>
        </Field>

        <div>
          <label className="flex items-start gap-3 text-sm text-ink-700">
            <input
              id="consent"
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked)
                setErrors((er) => ({ ...er, consent: undefined }))
              }}
              className="mt-0.5 h-5 w-5 rounded-md border-ink-900/20 accent-brand-600"
            />
            <span>
              Согласен(на) на обработку номера телефона для обратной связи по этому запросу.
              <span className="text-rose-500"> *</span>
            </span>
          </label>
          {errors.consent && <p className="mt-1.5 text-sm text-rose-600">{errors.consent}</p>}
        </div>

        <Button type="submit" size="lg" loading={submitting} disabled={cooldownLeft > 0} className="w-full sm:w-auto">
          {cooldownLeft > 0 ? (
            `Повторить через ${formatWait(cooldownLeft)}`
          ) : (
            <>
              Отправить запрос <ArrowIcon />
            </>
          )}
        </Button>
      </form>

      <aside className="space-y-4 lg:pt-2">
        {[
          { t: 'Без диагноза', d: 'Мы не запрашиваем диагноз, рецепты и медицинские документы.' },
          { t: 'Только телефон', d: 'Контакт нужен лишь для обратной связи по этому запросу.' },
          { t: 'Номер запроса', d: 'После отправки вы получите номер и статус запроса.' },
        ].map((x, i) => (
          <div key={x.t} className="reveal rounded-4xl bg-ink-900 p-6 text-white" style={{ '--d': `${i * 100}ms` } as CSSProperties}>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-glow text-ink-900">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <p className="mt-4 font-display font-semibold">{x.t}</p>
            <p className="mt-1 text-sm text-white/60">{x.d}</p>
          </div>
        ))}
      </aside>
      </div>
    </Container>
    </>
  )
}
