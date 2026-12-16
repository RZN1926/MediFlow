import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { adminApi, fetchAllMedicines } from '../../api/api'
import { toApiError } from '../../api/client'
import type { Medicine, MedicineInput } from '../../api/types'
import { MedicineAvailabilitySummary } from '../../components/MedicineCard'
import { Alert, Button, buttonClass, DemoBadge, EmptyState, ErrorState, Field, inputClass, Loading, PageHeader } from '../../components/ui'
import { adminPath } from '../../lib/adminPath'
import { useAsync, useDocumentTitle } from '../../lib/useAsync'
import { Card, Checkbox, Modal, orNull, Toast } from './shared'

interface FormState {
  name: string
  active_ingredient: string
  dosage_form: string
  strength: string
  description: string
  registration_status: string
  source_note: string
  is_demo: boolean
}

const EMPTY: FormState = {
  name: '',
  active_ingredient: '',
  dosage_form: '',
  strength: '',
  description: '',
  registration_status: '',
  source_note: '',
  is_demo: false,
}

const toForm = (m: Medicine): FormState => ({
  name: m.name,
  active_ingredient: m.active_ingredient ?? '',
  dosage_form: m.dosage_form ?? '',
  strength: m.strength ?? '',
  description: m.description ?? '',
  registration_status: m.registration_status ?? '',
  source_note: m.source_note ?? '',
  is_demo: m.is_demo,
})

function MedicineForm({ initial, onSaved, onCancel }: { initial: Medicine | null; onSaved: (m: Medicine) => void; onCancel: () => void }) {
  const [f, setF] = useState<FormState>(initial ? toForm(initial) : EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((p) => ({ ...p, [k]: v }))
    setErrors((e) => ({ ...e, [k]: '' }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!f.name.trim()) errs.name = 'Укажите название'
    if (f.registration_status.trim() && !f.source_note.trim())
      errs.source_note = 'Статус регистрации можно указать только вместе с источником данных'
    setErrors(errs)
    if (Object.values(errs).some(Boolean)) return

    const payload: MedicineInput = {
      name: f.name.trim(),
      active_ingredient: orNull(f.active_ingredient),
      dosage_form: orNull(f.dosage_form),
      strength: orNull(f.strength),
      description: orNull(f.description),
      registration_status: orNull(f.registration_status),
      source_note: orNull(f.source_note),
      is_demo: f.is_demo,
    }
    setSaving(true)
    setError(null)
    try {
      const saved = initial ? await adminApi.updateMedicine(initial.id, payload) : await adminApi.createMedicine(payload)
      onSaved(saved)
    } catch (err) {
      const a = toApiError(err)
      setErrors(a.fields)
      setError(a.message)
    } finally {
      setSaving(false)
    }
  }

  const text = (k: keyof FormState, label: string, required = false, placeholder?: string) => (
    <Field label={label} htmlFor={`m-${k}`} required={required} error={errors[k]}>
      <input
        id={`m-${k}`}
        value={f[k] as string}
        onChange={(e) => set(k, e.target.value)}
        placeholder={placeholder}
        maxLength={200}
        className={inputClass(!!errors[k])}
      />
    </Field>
  )

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      {text('name', 'Название', true, 'Парацетамол')}
      <div className="grid gap-4 sm:grid-cols-3">
        {text('active_ingredient', 'Действующее вещество')}
        {text('dosage_form', 'Форма выпуска', false, 'Таблетки')}
        {text('strength', 'Дозировка', false, '500 мг')}
      </div>
      <Field label="Описание" htmlFor="m-description" error={errors.description}>
        <textarea id="m-description" rows={3} maxLength={5000} value={f.description} onChange={(e) => set('description', e.target.value)} className={inputClass()} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {text('registration_status', 'Статус регистрации', false, 'Зарегистрирован')}
        <Field label="Источник данных" htmlFor="m-source_note" error={errors.source_note} hint="Обязателен, если указан статус регистрации">
          <input id="m-source_note" value={f.source_note} onChange={(e) => set('source_note', e.target.value)} maxLength={2000} className={inputClass(!!errors.source_note)} />
        </Field>
      </div>
      <Checkbox id="m-is_demo" label="Демонстрационная (тестовая) запись" hint="Будет показана с пометкой ДЕМО" checked={f.is_demo} onChange={(v) => set('is_demo', v)} />
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" loading={saving}>
          {initial ? 'Сохранить' : 'Добавить'}
        </Button>
      </div>
    </form>
  )
}

export default function AdminMedicines() {
  useDocumentTitle('Лекарства — админ')
  const list = useAsync(fetchAllMedicines, [])
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<Medicine | null | 'new'>(null)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return (list.data ?? []).filter(
      (m) => !q || m.name.toLowerCase().includes(q) || (m.active_ingredient ?? '').toLowerCase().includes(q),
    )
  }, [list.data, filter])

  const onSaved = (m: Medicine) => {
    const isNew = editing === 'new'
    list.setData((prev) => {
      const arr = prev ?? []
      return isNew ? [...arr, m].sort((a, b) => a.name.localeCompare(b.name, 'ru')) : arr.map((x) => (x.id === m.id ? m : x))
    })
    setEditing(null)
    setToast(isNew ? `Добавлено: ${m.name}` : `Сохранено: ${m.name}`)
  }

  return (
    <>
      <PageHeader title="Лекарства" subtitle={list.data ? `В каталоге: ${list.data.length}` : undefined}>
        <Button onClick={() => setEditing('new')}>+ Добавить лекарство</Button>
      </PageHeader>

      <Card className="mb-4 p-4">
        <input
          type="search"
          placeholder="Фильтр по названию или веществу"
          aria-label="Фильтр лекарств"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className={inputClass()}
        />
      </Card>

      {list.loading && <Loading />}
      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {list.data && rows.length === 0 && <EmptyState title="Ничего не найдено" />}

      {rows.length > 0 && (
        <Card className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-ink-900/[0.03] text-left text-xs uppercase tracking-wide text-ink-600/80">
              <tr>
                <th className="px-4 py-3">Название</th>
                <th className="hidden px-4 py-3 sm:table-cell">Вещество</th>
                <th className="hidden px-4 py-3 md:table-cell">Форма / дозировка</th>
                <th className="hidden px-4 py-3 lg:table-cell">Наличие</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-900/[0.05]">
              {rows.map((m) => (
                <tr key={m.id} className="hover:bg-ink-900/[0.03]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Link to={`/medicines/${m.id}`} className="font-medium text-ink-900 hover:text-brand-700 hover:underline">
                        {m.name}
                      </Link>
                      {m.is_demo && <DemoBadge />}
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 text-ink-600/75 sm:table-cell">{m.active_ingredient ?? '—'}</td>
                  <td className="hidden px-4 py-3 text-ink-600/75 md:table-cell">{[m.dosage_form, m.strength].filter(Boolean).join(', ') || '—'}</td>
                  <td className="hidden px-4 py-3 lg:table-cell">
                    <MedicineAvailabilitySummary m={m} />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => setEditing(m)} className="font-medium text-brand-700 hover:underline">
                      Изменить
                    </button>
                    <Link to={`${adminPath('availability')}?medicine_id=${m.id}`} className={`${buttonClass('ghost', 'sm')} ml-1`}>
                      Наличие
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        title={editing === 'new' ? 'Новое лекарство' : editing ? `Изменить: ${editing.name}` : ''}
        open={editing !== null}
        onClose={() => setEditing(null)}
      >
        {editing !== null && (
          <MedicineForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing} onSaved={onSaved} onCancel={() => setEditing(null)} />
        )}
      </Modal>
      <Toast message={toast} onDone={clearToast} />
    </>
  )
}
