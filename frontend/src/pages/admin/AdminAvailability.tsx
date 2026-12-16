import { useCallback, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { adminApi, api, fetchAllMedicines } from '../../api/api'
import { toApiError } from '../../api/client'
import type { Availability, AvailabilityStatus } from '../../api/types'
import { Alert, AvailabilityBadge, Button, DemoBadge, EmptyState, ErrorState, Field, inputClass, Loading, PageHeader } from '../../components/ui'
import { AVAILABILITY_HINT, AVAILABILITY_LABEL, formatDateTime, STALE_DAYS } from '../../lib/format'
import { useAsync, useDocumentTitle } from '../../lib/useAsync'
import { Card, Toast } from './shared'

const STATUSES = Object.keys(AVAILABILITY_LABEL) as AvailabilityStatus[]

/** Текущее время в формате для <input type="datetime-local"> */
function nowLocal(): string {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

export default function AdminAvailability() {
  useDocumentTitle('Наличие — админ')
  const [params, setParams] = useSearchParams()
  const medicineId = Number(params.get('medicine_id')) || 0

  const medicines = useAsync(fetchAllMedicines, [])
  const pharmacies = useAsync(() => api.pharmacies(), [])
  const records = useAsync(() => (medicineId ? api.availability(medicineId) : Promise.resolve([] as Availability[])), [medicineId])

  const [pharmacyId, setPharmacyId] = useState('')
  const [status, setStatus] = useState<AvailabilityStatus>('in_stock')
  const [quantity, setQuantity] = useState('')
  const [verifiedAt, setVerifiedAt] = useState(nowLocal)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])

  const selectedMedicine = medicines.data?.find((m) => m.id === medicineId)

  const save = async (payload: { pharmacy_id: number; availability_status: AvailabilityStatus; quantity: number | null; last_verified_at: string }) => {
    const res = await adminApi.upsertAvailability({ medicine_id: medicineId, ...payload })
    records.setData((prev) => {
      const arr = prev ?? []
      return arr.some((r) => r.id === res.id) ? arr.map((r) => (r.id === res.id ? res : r)) : [res, ...arr]
    })
    return res
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!pharmacyId) errs.pharmacy_id = 'Выберите аптеку'
    let qty: number | null = null
    if (quantity.trim() !== '') {
      qty = Number(quantity)
      if (!Number.isInteger(qty) || qty < 0) errs.quantity = 'Целое число от 0'
    }
    if (status === 'in_stock' && qty === 0) errs.quantity = 'Статус «В наличии» несовместим с количеством 0'
    const date = verifiedAt ? new Date(verifiedAt) : new Date()
    if (Number.isNaN(date.getTime())) errs.last_verified_at = 'Некорректная дата'
    else if (date.getTime() > Date.now() + 5 * 60_000) errs.last_verified_at = 'Дата подтверждения не может быть в будущем'
    setErrors(errs)
    if (Object.keys(errs).length) return

    setSaving(true)
    setError(null)
    try {
      const res = await save({ pharmacy_id: Number(pharmacyId), availability_status: status, quantity: qty, last_verified_at: date.toISOString() })
      setToast(`Сохранено: ${res.pharmacy.name} — ${AVAILABILITY_LABEL[res.availability_status]}`)
      setQuantity('')
      setVerifiedAt(nowLocal())
    } catch (err) {
      const a = toApiError(err)
      setErrors(a.fields)
      setError(a.message)
    } finally {
      setSaving(false)
    }
  }

  /** Повторно подтвердить запись текущей датой (тот же статус и количество) */
  const reconfirm = async (r: Availability) => {
    try {
      await save({ pharmacy_id: r.pharmacy.id, availability_status: r.availability_status, quantity: r.quantity, last_verified_at: new Date().toISOString() })
      setToast(`Подтверждено сегодня: ${r.pharmacy.name}`)
    } catch (err) {
      setToast(`Ошибка: ${toApiError(err).message}`)
    }
  }

  const edit = (r: Availability) => {
    setPharmacyId(String(r.pharmacy.id))
    setStatus(r.availability_status)
    setQuantity(r.quantity?.toString() ?? '')
    setVerifiedAt(nowLocal())
    document.getElementById('a-pharmacy')?.focus()
  }

  return (
    <>
      <PageHeader title="Наличие" subtitle="Записи о наличии привязаны к препарату и аптеке. Каждая запись хранит дату последнего подтверждения." />

      <Card className="mb-6 p-4">
        <label htmlFor="a-medicine" className="mb-1.5 block text-sm font-medium text-ink-800">
          Препарат
        </label>
        <select
          id="a-medicine"
          value={medicineId || ''}
          onChange={(e) => setParams(e.target.value ? { medicine_id: e.target.value } : {})}
          className={inputClass()}
          disabled={medicines.loading}
        >
          <option value="">{medicines.loading ? 'Загрузка…' : 'Выберите препарат'}</option>
          {medicines.data?.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
              {m.strength ? ` ${m.strength}` : ''}
              {m.dosage_form ? ` (${m.dosage_form})` : ''}
              {m.is_demo ? ' — демо' : ''}
            </option>
          ))}
        </select>
      </Card>

      {!medicineId && <EmptyState title="Выберите препарат">чтобы посмотреть и обновить его наличие в аптеках.</EmptyState>}

      {medicineId > 0 && (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-ink-900">
              {selectedMedicine?.name ?? `Препарат №${medicineId}`}
              {selectedMedicine?.is_demo && <DemoBadge />}
            </h2>
            {records.loading && <Loading />}
            {records.error && <ErrorState message={records.error.message} onRetry={records.reload} />}
            {records.data && records.data.length === 0 && <EmptyState title="Записей о наличии нет">Добавьте первую запись справа.</EmptyState>}
            {records.data && records.data.length > 0 && (
              <ul className="space-y-3">
                {records.data.map((r) => (
                  <li key={r.id}>
                    <Card className="p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="flex items-center gap-2 font-medium text-ink-900">
                            {r.pharmacy.name} {r.pharmacy.is_demo && <DemoBadge />}
                          </p>
                          <p className="text-sm text-ink-600/75">
                            {r.pharmacy.region}, {r.pharmacy.address}
                          </p>
                          <p className="mt-1 text-xs text-ink-600/55">
                            Подтверждено: {formatDateTime(r.last_verified_at)}
                            {r.quantity != null && ` · кол-во: ${r.quantity}`}
                          </p>
                        </div>
                        <div className="flex flex-col items-start gap-1 sm:items-end">
                          <AvailabilityBadge status={r.availability_status} />
                          {r.is_stale && <span className="text-xs font-medium text-amber-700">Устарело (&gt;{STALE_DAYS} дн.) — пользователи видят «Нет данных»</span>}
                        </div>
                      </div>
                      <div className="mt-3 flex gap-3 text-sm">
                        <button onClick={() => edit(r)} className="font-medium text-brand-700 hover:underline">
                          Изменить
                        </button>
                        <button onClick={() => reconfirm(r)} className="font-medium text-brand-700 hover:underline">
                          Подтвердить сегодня
                        </button>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="lg:col-span-2">
            <Card className="p-5 lg:sticky lg:top-6">
              <h2 className="text-lg font-semibold text-ink-900">Добавить / обновить запись</h2>
              <p className="mt-1 text-sm text-ink-600/55">Если запись для этой аптеки уже есть — она будет обновлена.</p>
              <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4">
                {error && <Alert tone="error">{error}</Alert>}
                {pharmacies.error && <Alert tone="error">Не удалось загрузить аптеки: {pharmacies.error.message}</Alert>}
                <Field label="Аптека" htmlFor="a-pharmacy" required error={errors.pharmacy_id}>
                  <select id="a-pharmacy" value={pharmacyId} onChange={(e) => setPharmacyId(e.target.value)} className={inputClass(!!errors.pharmacy_id)}>
                    <option value="">Выберите аптеку</option>
                    {pharmacies.data?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.region}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Статус" htmlFor="a-status" required hint={AVAILABILITY_HINT[status]}>
                  <select id="a-status" value={status} onChange={(e) => setStatus(e.target.value as AvailabilityStatus)} className={inputClass()}>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {AVAILABILITY_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Количество" htmlFor="a-quantity" error={errors.quantity}>
                  <input id="a-quantity" type="number" min={0} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputClass(!!errors.quantity)} />
                </Field>
                <Field label="Дата подтверждения" htmlFor="a-date" required error={errors.last_verified_at}>
                  <input id="a-date" type="datetime-local" value={verifiedAt} max={nowLocal()} onChange={(e) => setVerifiedAt(e.target.value)} className={inputClass(!!errors.last_verified_at)} />
                </Field>
                <Button type="submit" loading={saving} className="w-full">
                  Сохранить запись
                </Button>
              </form>
            </Card>
          </div>
        </div>
      )}
      <Toast message={toast} onDone={clearToast} />
    </>
  )
}
