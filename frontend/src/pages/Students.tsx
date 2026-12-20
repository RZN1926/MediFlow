import type { CSSProperties } from 'react'
import { useState, type FormEvent } from 'react'
import { api } from '../api/api'
import { toApiError } from '../api/client'
import type { StudentApplicationCreate } from '../api/types'
import { Alert, ArrowIcon, Button, Container, Field, inputClass, PageHero, SuccessMark } from '../components/ui'
import { validateEmail } from '../lib/format'
import { useDocumentTitle } from '../lib/useAsync'

type Errors = Partial<Record<keyof StudentApplicationCreate, string>>

const EMPTY: StudentApplicationCreate = { full_name: '', university: '', specialty: '', email: '', interest_area: '' }

const DIRECTIONS = [
  { title: 'Исследования', text: 'Анализ потребностей пациентов и доступности препаратов по регионам.' },
  { title: 'Аналоги', text: 'Изучение зарегистрированных аналогов под надзором специалистов.' },
  { title: 'Стажировки', text: 'Работа в команде продукта: данные, аналитика, разработка, дизайн.' },
]

function validate(f: StudentApplicationCreate): Errors {
  const e: Errors = {}
  if (f.full_name.trim().length < 2) e.full_name = 'Укажите ФИО (минимум 2 символа)'
  if (f.university.trim().length < 2) e.university = 'Укажите учебное заведение'
  if (f.specialty.trim().length < 2) e.specialty = 'Укажите специальность'
  const emailErr = validateEmail(f.email)
  if (emailErr) e.email = emailErr
  if (f.interest_area.trim().length < 3) e.interest_area = 'Опишите направление интереса (минимум 3 символа)'
  return e
}

export default function Students() {
  useDocumentTitle('Студенческая программа')
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [doneId, setDoneId] = useState<number | null>(null)

  const set = (k: keyof StudentApplicationCreate, v: string) => {
    setForm((f) => ({ ...f, [k]: v }))
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }))
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const errs = validate(form)
    setErrors(errs)
    if (Object.keys(errs).length) {
      document.getElementById(`s-${Object.keys(errs)[0]}`)?.focus()
      return
    }
    setSubmitting(true)
    try {
      const res = await api.createStudentApplication({
        full_name: form.full_name.trim(),
        university: form.university.trim(),
        specialty: form.specialty.trim(),
        email: form.email.trim(),
        interest_area: form.interest_area.trim(),
      })
      setDoneId(res.id)
      setForm(EMPTY)
    } catch (err) {
      const a = toApiError(err)
      setErrors(a.fields as Errors)
      setError(a.message)
    } finally {
      setSubmitting(false)
    }
  }

  const input = (k: keyof StudentApplicationCreate, label: string, type = 'text', autoComplete?: string) => (
    <Field label={label} htmlFor={`s-${k}`} required error={errors[k]}>
      <input
        id={`s-${k}`}
        type={type}
        autoComplete={autoComplete}
        value={form[k]}
        onChange={(e) => set(k, e.target.value)}
        maxLength={k === 'email' ? 254 : 200}
        aria-invalid={!!errors[k]}
        className={inputClass(!!errors[k])}
      />
    </Field>
  )

  return (
    <>
    <PageHero
      eyebrow="Студентам"
      title={
        <>
          Студенческая <span className="text-gradient">программа</span>
        </>
      }
      subtitle="Исследовательские проекты и стажировки для студентов фармацевтических, медицинских и технических направлений."
    />
    <Container className="py-14 sm:py-20">
      <div className="grid gap-8 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-2">
          {DIRECTIONS.map((d, i) => (
            <div
              key={d.title}
              className="reveal group flex gap-4 rounded-4xl border border-ink-900/[0.06] bg-white p-6 transition hover:-translate-y-1 hover:border-brand-200"
              style={{ '--d': `${i * 80}ms` } as CSSProperties}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ink-900 font-display text-sm font-bold text-lime-glow transition group-hover:rotate-6">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-ink-900">{d.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-600/80">{d.text}</p>
              </div>
            </div>
          ))}
          <Alert tone="warning">
            Программа не предполагает производство, испытание или передачу лекарств пациентам.<br />
            Любая такая деятельность
            требует отдельной правовой и лицензионной проверки.
          </Alert>
        </div>

        <div className="lg:col-span-3">
          {doneId !== null ? (
            <div className="animate-pop rounded-5xl bg-ink-900 p-10 text-center text-white" role="status">
              <SuccessMark />
              <h2 className="mt-6 font-display text-3xl font-semibold">Заявка отправлена</h2>
              <p className="mt-3 text-white/65">
                Номер заявки: <strong>№ {doneId}</strong>. Мы рассмотрим её и ответим на указанный email.
              </p>
              <Button variant="accent" className="mt-8" onClick={() => setDoneId(null)}>
                Отправить ещё одну
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="reveal space-y-6 rounded-5xl border border-ink-900/[0.06] bg-white p-6 shadow-[0_40px_80px_-40px_rgb(4_17_15/0.3)] sm:p-10">
              <h2 className="font-display text-2xl font-semibold text-ink-900">Заявка на участие</h2>
              {error && <Alert tone="error">{error}</Alert>}
              {input('full_name', 'ФИО', 'text', 'name')}
              <div className="grid gap-5 sm:grid-cols-2">
                {input('university', 'Университет')}
                {input('specialty', 'Специальность')}
              </div>
              {input('email', 'Email', 'email', 'email')}
              <Field label="Направление интереса" htmlFor="s-interest_area" required error={errors.interest_area}>
                <textarea
                  id="s-interest_area"
                  rows={4}
                  maxLength={2000}
                  value={form.interest_area}
                  onChange={(e) => set('interest_area', e.target.value)}
                  aria-invalid={!!errors.interest_area}
                  className={inputClass(!!errors.interest_area)}
                  placeholder="Например: анализ доступности препаратов в регионах, стажировка frontend-разработчиком"
                />
              </Field>
              <Button type="submit" size="lg" loading={submitting} className="w-full sm:w-auto">
                Отправить заявку <ArrowIcon />
              </Button>
            </form>
          )}
        </div>
      </div>
    </Container>
    </>
  )
}
