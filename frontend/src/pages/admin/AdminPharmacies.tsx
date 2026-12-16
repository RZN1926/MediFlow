import { useCallback, useState, type FormEvent } from 'react'
import { adminApi, api } from '../../api/api'
import { toApiError } from '../../api/client'
import type { Pharmacy, PharmacyInput } from '../../api/types'
import { hasValidCoords } from '../../lib/geo'
import { Alert, Button, DemoBadge, EmptyState, ErrorState, Field, inputClass, Loading, PageHeader, Pill } from '../../components/ui'
import { validatePhone } from '../../lib/format'
import { useAsync, useDocumentTitle } from '../../lib/useAsync'
import { Card, Checkbox, Modal, orNull, Toast } from './shared'

interface FormState {
  name: string
  region: string
  address: string
  phone: string
  latitude: string
  longitude: string
  verified: boolean
  is_demo: boolean
}

const EMPTY: FormState = { name: '', region: '', address: '', phone: '', latitude: '', longitude: '', verified: false, is_demo: false }

function PharmacyForm({ initial, regions, onSaved, onCancel }: { initial: Pharmacy | null; regions: string[]; onSaved: (p: Pharmacy) => void; onCancel: () => void }) {
  const [f, setF] = useState<FormState>(
    initial
      ? {
          name: initial.name,
          region: initial.region,
          address: initial.address,
          phone: initial.phone ?? '',
          latitude: initial.latitude?.toString() ?? '',
          longitude: initial.longitude?.toString() ?? '',
          verified: initial.verified,
          is_demo: initial.is_demo,
        }
      : EMPTY,
  )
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
    if (!f.region) errs.region = 'Выберите регион'
    if (!f.address.trim()) errs.address = 'Укажите адрес'
    if (f.phone.trim()) {
      const pe = validatePhone(f.phone)
      if (pe) errs.phone = pe
    }
    const lat = f.latitude.trim() === '' ? null : Number(f.latitude.replace(',', '.'))
    const lon = f.longitude.trim() === '' ? null : Number(f.longitude.replace(',', '.'))
    if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) errs.latitude = 'Широта от -90 до 90'
    if (lon !== null && (!Number.isFinite(lon) || lon < -180 || lon > 180)) errs.longitude = 'Долгота от -180 до 180'
    if ((lat === null) !== (lon === null)) errs.longitude = 'Широту и долготу нужно указывать вместе'
    setErrors(errs)
    if (Object.values(errs).some(Boolean)) return

    const payload: PharmacyInput = {
      name: f.name.trim(),
      region: f.region,
      address: f.address.trim(),
      phone: orNull(f.phone),
      latitude: lat,
      longitude: lon,
      verified: f.verified,
      is_demo: f.is_demo,
    }
    setSaving(true)
    setError(null)
    try {
      const saved = initial ? await adminApi.updatePharmacy(initial.id, payload) : await adminApi.createPharmacy(payload)
      onSaved(saved)
    } catch (err) {
      const a = toApiError(err)
      setErrors(a.fields)
      setError(a.message)
    } finally {
      setSaving(false)
    }
  }

  // Регион аптеки мог быть добавлен вне списка — не теряем его
  const regionOptions = f.region && !regions.includes(f.region) ? [f.region, ...regions] : regions

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Название" htmlFor="p-name" required error={errors.name}>
        <input id="p-name" value={f.name} maxLength={200} onChange={(e) => set('name', e.target.value)} className={inputClass(!!errors.name)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Регион" htmlFor="p-region" required error={errors.region}>
          <select id="p-region" value={f.region} onChange={(e) => set('region', e.target.value)} className={inputClass(!!errors.region)}>
            <option value="">Выберите регион</option>
            {regionOptions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Телефон" htmlFor="p-phone" error={errors.phone}>
          <input id="p-phone" type="tel" value={f.phone} maxLength={32} onChange={(e) => set('phone', e.target.value)} className={inputClass(!!errors.phone)} />
        </Field>
      </div>
      <Field label="Адрес" htmlFor="p-address" required error={errors.address}>
        <input id="p-address" value={f.address} maxLength={300} onChange={(e) => set('address', e.target.value)} className={inputClass(!!errors.address)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Широта" htmlFor="p-latitude" error={errors.latitude} hint="Например: 42.8746">
          <input id="p-latitude" inputMode="decimal" value={f.latitude} onChange={(e) => set('latitude', e.target.value)} className={inputClass(!!errors.latitude)} />
        </Field>
        <Field label="Долгота" htmlFor="p-longitude" error={errors.longitude} hint="Например: 74.5698">
          <input id="p-longitude" inputMode="decimal" value={f.longitude} onChange={(e) => set('longitude', e.target.value)} className={inputClass(!!errors.longitude)} />
        </Field>
      </div>
      <p className="text-xs text-ink-600/80">Без координат аптека не отображается на карте. Координаты можно скопировать из OpenStreetMap или 2ГИС.</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:gap-8">
        <Checkbox id="p-verified" label="Аптека проверена" checked={f.verified} onChange={(v) => set('verified', v)} />
        <Checkbox id="p-is_demo" label="Демонстрационная запись" hint="Будет показана с пометкой ДЕМО" checked={f.is_demo} onChange={(v) => set('is_demo', v)} />
      </div>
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

export default function AdminPharmacies() {
  useDocumentTitle('Аптеки — админ')
  const list = useAsync(() => api.pharmacies(), [])
  const regions = useAsync(api.regions, [])
  const [editing, setEditing] = useState<Pharmacy | null | 'new'>(null)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])

  const onSaved = (p: Pharmacy) => {
    const isNew = editing === 'new'
    list.setData((prev) => (isNew ? [...(prev ?? []), p] : (prev ?? []).map((x) => (x.id === p.id ? p : x))))
    setEditing(null)
    setToast(isNew ? `Добавлена: ${p.name}` : `Сохранено: ${p.name}`)
  }

  return (
    <>
      <PageHeader title="Аптеки" subtitle={list.data ? `Всего: ${list.data.length}` : undefined}>
        <Button onClick={() => setEditing('new')}>+ Добавить аптеку</Button>
      </PageHeader>

      {list.loading && <Loading />}
      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <EmptyState title="Аптек пока нет">Добавьте первую аптеку.</EmptyState>}

      {list.data && list.data.length > 0 && (
        <Card className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-ink-900/[0.03] text-left text-xs uppercase tracking-wide text-ink-600/80">
              <tr>
                <th className="px-4 py-3">Аптека</th>
                <th className="hidden px-4 py-3 sm:table-cell">Регион / адрес</th>
                <th className="hidden px-4 py-3 md:table-cell">Телефон</th>
                <th className="px-4 py-3">Статус</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-900/[0.05]">
              {list.data.map((p) => (
                <tr key={p.id} className="hover:bg-ink-900/[0.03]">
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink-900">{p.name}</span>
                      {p.is_demo && <DemoBadge />}
                    </div>
                    <p className="text-xs text-ink-600/80 sm:hidden">
                      {p.region}, {p.address}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 text-ink-600/75 sm:table-cell">
                    {p.region}
                    <br />
                    <span className="text-xs">{p.address}</span>
                  </td>
                  <td className="hidden px-4 py-3 text-ink-600/75 md:table-cell">{p.phone ?? '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {p.verified ? <Pill tone="emerald">Проверена</Pill> : <Pill>Не проверена</Pill>}
                      {!hasValidCoords(p) && <Pill tone="amber">Нет координат</Pill>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setEditing(p)} className="font-medium text-brand-700 hover:underline">
                      Изменить
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal title={editing === 'new' ? 'Новая аптека' : editing ? `Изменить: ${editing.name}` : ''} open={editing !== null} onClose={() => setEditing(null)}>
        {editing !== null && (
          <PharmacyForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={editing === 'new' ? null : editing}
            regions={regions.data ?? []}
            onSaved={onSaved}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>
      <Toast message={toast} onDone={clearToast} />
    </>
  )
}
