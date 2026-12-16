import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi, api } from '../../api/api'
import { toApiError } from '../../api/client'
import type { MedicineRequestAdmin, RequestStatus } from '../../api/types'
import { buttonClass, EmptyState, ErrorState, inputClass, Loading, PageHeader, Pill } from '../../components/ui'
import { formatDateTime, REQUEST_STATUS_LABEL } from '../../lib/format'
import { useAsync, useDebounced, useDocumentTitle } from '../../lib/useAsync'
import { Card, Modal, Toast } from './shared'

const STATUSES = Object.keys(REQUEST_STATUS_LABEL) as RequestStatus[]
const TONE: Record<RequestStatus, 'sky' | 'amber' | 'emerald' | 'red' | 'slate'> = {
  new: 'sky',
  under_review: 'amber',
  found: 'emerald',
  not_available: 'red',
  closed: 'slate',
}
const PAGE_SIZE = 20

function StatusSelect({ r, onChange, busy }: { r: MedicineRequestAdmin; onChange: (s: RequestStatus) => void; busy: boolean }) {
  return (
    <select
      aria-label={`Статус запроса №${r.id}`}
      value={r.status}
      disabled={busy}
      onChange={(e) => onChange(e.target.value as RequestStatus)}
      className="rounded-lg border border-ink-900/15 bg-white px-2 py-1.5 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
    >
      {STATUSES.map((s) => (
        <option key={s} value={s}>
          {REQUEST_STATUS_LABEL[s]}
        </option>
      ))}
    </select>
  )
}

export default function AdminRequests() {
  useDocumentTitle('Запросы — админ')
  const [status, setStatus] = useState<RequestStatus | ''>('')
  const [region, setRegion] = useState('')
  const [qInput, setQInput] = useState('')
  const q = useDebounced(qInput.trim(), 300)
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [opened, setOpened] = useState<MedicineRequestAdmin | null>(null)

  const regions = useAsync(api.regions, [])
  const list = useAsync(() => adminApi.requests({ status, region, q, page, page_size: PAGE_SIZE }), [status, region, q, page])
  const clearToast = useCallback(() => setToast(null), [])

  const changeStatus = async (r: MedicineRequestAdmin, s: RequestStatus) => {
    setBusyId(r.id)
    try {
      const updated = await adminApi.updateRequestStatus(r.id, s)
      list.setData((prev) => (prev ? { ...prev, items: prev.items.map((x) => (x.id === r.id ? updated : x)) } : prev!))
      if (opened?.id === r.id) setOpened(updated)
      setToast(`Запрос №${r.id}: статус «${REQUEST_STATUS_LABEL[s]}»`)
    } catch (err) {
      setToast(`Ошибка: ${toApiError(err).message}`)
    } finally {
      setBusyId(null)
    }
  }

  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)) : 1

  return (
    <>
      <PageHeader title="Запросы пациентов" subtitle={list.data ? `Всего: ${list.data.total}` : undefined}>
        <button onClick={list.reload} className={buttonClass('secondary', 'sm')}>
          Обновить
        </button>
      </PageHeader>

      <Card className="mb-4 grid gap-3 p-4 sm:grid-cols-3">
        <input
          type="search"
          placeholder="Поиск: препарат или телефон"
          aria-label="Поиск по препарату или телефону"
          value={qInput}
          onChange={(e) => {
            setQInput(e.target.value)
            setPage(1)
          }}
          className={inputClass()}
        />
        <select
          aria-label="Фильтр по статусу"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as RequestStatus | '')
            setPage(1)
          }}
          className={inputClass()}
        >
          <option value="">Все статусы</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {REQUEST_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select
          aria-label="Фильтр по региону"
          value={region}
          onChange={(e) => {
            setRegion(e.target.value)
            setPage(1)
          }}
          className={inputClass()}
        >
          <option value="">Все регионы</option>
          {regions.data?.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </Card>

      {list.loading && !list.data && <Loading />}
      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {list.data && list.data.items.length === 0 && <EmptyState title="Запросов нет">Новые запросы появятся здесь.</EmptyState>}

      {list.data && list.data.items.length > 0 && (
        <>
          {/* Таблица для широких экранов */}
          <Card className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-sm">
              <thead className="bg-ink-900/[0.03] text-left text-xs uppercase tracking-wide text-ink-600/55">
                <tr>
                  <th className="px-4 py-3">№</th>
                  <th className="px-4 py-3">Препарат</th>
                  <th className="px-4 py-3">Кол-во</th>
                  <th className="px-4 py-3">Регион</th>
                  <th className="px-4 py-3">Телефон</th>
                  <th className="px-4 py-3">Создан</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-900/[0.05]">
                {list.data.items.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-ink-900/[0.03]">
                    <td className="px-4 py-3 text-ink-600/55">{r.id}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-ink-900">{r.medicine_name}</span>
                      {r.medicine_id ? (
                        <Link to={`/medicines/${r.medicine_id}`} className="ml-2 text-xs text-brand-700 hover:underline">
                          в каталоге
                        </Link>
                      ) : (
                        <span className="ml-2 text-xs text-ink-600/40">нет в каталоге</span>
                      )}
                      {r.comment && <p className="mt-1 line-clamp-1 max-w-xs text-xs text-ink-600/55">💬 {r.comment}</p>}
                    </td>
                    <td className="px-4 py-3">{r.requested_quantity}</td>
                    <td className="px-4 py-3">{r.region}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <a href={`tel:${r.contact_phone}`} className="text-brand-700 hover:underline">
                        {r.contact_phone}
                      </a>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-ink-600/75">{formatDateTime(r.created_at)}</td>
                    <td className="px-4 py-3">
                      <StatusSelect r={r} busy={busyId === r.id} onChange={(s) => changeStatus(r, s)} />
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => setOpened(r)} className="text-sm font-medium text-brand-700 hover:underline">
                        Открыть
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Карточки для телефонов */}
          <ul className="space-y-3 md:hidden">
            {list.data.items.map((r) => (
              <li key={r.id}>
                <Card className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-ink-600/55">
                        №{r.id} · {formatDateTime(r.created_at)}
                      </p>
                      <p className="font-semibold text-ink-900">{r.medicine_name}</p>
                    </div>
                    <Pill tone={TONE[r.status]}>{REQUEST_STATUS_LABEL[r.status]}</Pill>
                  </div>
                  <p className="mt-2 text-sm text-ink-600/75">
                    {r.requested_quantity} уп. · {r.region} ·{' '}
                    <a href={`tel:${r.contact_phone}`} className="text-brand-700">
                      {r.contact_phone}
                    </a>
                  </p>
                  {r.comment && <p className="mt-1 text-sm text-ink-600/55">💬 {r.comment}</p>}
                  <div className="mt-3">
                    <StatusSelect r={r} busy={busyId === r.id} onChange={(s) => changeStatus(r, s)} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              <button className={buttonClass('secondary', 'sm')} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ←
              </button>
              <span className="text-sm text-ink-600/75">
                {page} / {totalPages}
              </span>
              <button className={buttonClass('secondary', 'sm')} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                →
              </button>
            </div>
          )}
        </>
      )}

      <Modal title={opened ? `Запрос №${opened.id}` : ''} open={!!opened} onClose={() => setOpened(null)}>
        {opened && (
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <dt className="text-ink-600/55">Препарат</dt>
            <dd className="col-span-2 font-medium">{opened.medicine_name}</dd>
            <dt className="text-ink-600/55">Количество</dt>
            <dd className="col-span-2">{opened.requested_quantity}</dd>
            <dt className="text-ink-600/55">Регион</dt>
            <dd className="col-span-2">{opened.region}</dd>
            <dt className="text-ink-600/55">Телефон</dt>
            <dd className="col-span-2">
              <a href={`tel:${opened.contact_phone}`} className="text-brand-700 hover:underline">
                {opened.contact_phone}
              </a>
            </dd>
            <dt className="text-ink-600/55">Комментарий</dt>
            <dd className="col-span-2 whitespace-pre-line">{opened.comment || '—'}</dd>
            <dt className="text-ink-600/55">Создан</dt>
            <dd className="col-span-2">{formatDateTime(opened.created_at)}</dd>
            <dt className="text-ink-600/55">Обновлён</dt>
            <dd className="col-span-2">{formatDateTime(opened.updated_at)}</dd>
            <dt className="text-ink-600/55">Статус</dt>
            <dd className="col-span-2">
              <StatusSelect r={opened} busy={busyId === opened.id} onChange={(s) => changeStatus(opened, s)} />
            </dd>
          </dl>
        )}
      </Modal>
      <Toast message={toast} onDone={clearToast} />
    </>
  )
}
