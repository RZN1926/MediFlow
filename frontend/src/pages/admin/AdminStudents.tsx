import { useCallback, useState } from 'react'
import { adminApi } from '../../api/api'
import { toApiError } from '../../api/client'
import type { ApplicationStatus, StudentApplication } from '../../api/types'
import { buttonClass, EmptyState, ErrorState, inputClass, Loading, PageHeader } from '../../components/ui'
import { APPLICATION_STATUS_LABEL, formatDateTime } from '../../lib/format'
import { useAsync, useDocumentTitle } from '../../lib/useAsync'
import { Card, Toast } from './shared'

const STATUSES = Object.keys(APPLICATION_STATUS_LABEL) as ApplicationStatus[]
const PAGE_SIZE = 20

export default function AdminStudents() {
  useDocumentTitle('Студенческие заявки — админ')
  const [status, setStatus] = useState<ApplicationStatus | ''>('')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState<number | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])
  const list = useAsync(() => adminApi.studentApplications({ status, page, page_size: PAGE_SIZE }), [status, page])

  const change = async (a: StudentApplication, s: ApplicationStatus) => {
    setBusy(a.id)
    try {
      const upd = await adminApi.updateStudentApplicationStatus(a.id, s)
      list.setData((prev) => (prev ? { ...prev, items: prev.items.map((x) => (x.id === a.id ? upd : x)) } : prev!))
      setToast(`Заявка №${a.id}: ${APPLICATION_STATUS_LABEL[s]}`)
    } catch (err) {
      setToast(`Ошибка: ${toApiError(err).message}`)
    } finally {
      setBusy(null)
    }
  }

  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)) : 1

  return (
    <>
      <PageHeader title="Студенческие заявки" subtitle={list.data ? `Всего: ${list.data.total}` : undefined}>
        <select
          aria-label="Фильтр по статусу"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ApplicationStatus | '')
            setPage(1)
          }}
          className={`${inputClass()} sm:w-56`}
        >
          <option value="">Все статусы</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {APPLICATION_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </PageHeader>

      {list.loading && !list.data && <Loading />}
      {list.error && <ErrorState message={list.error.message} onRetry={list.reload} />}
      {list.data && list.data.items.length === 0 && <EmptyState title="Заявок нет" />}

      {list.data && list.data.items.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.data.items.map((a) => (
            <li key={a.id}>
              <Card className="h-full p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ink-900">{a.full_name}</p>
                    <p className="text-sm text-ink-600/75">
                      {a.university} · {a.specialty}
                    </p>
                    <a href={`mailto:${a.email}`} className="text-sm text-brand-700 hover:underline">
                      {a.email}
                    </a>
                  </div>
                  <span className="text-xs text-ink-600/80">№{a.id}</span>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm text-ink-700">{a.interest_area}</p>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-xs text-ink-600/80">{formatDateTime(a.created_at)}</span>
                  <select
                    aria-label={`Статус заявки №${a.id}`}
                    value={a.status}
                    disabled={busy === a.id}
                    onChange={(e) => change(a, e.target.value as ApplicationStatus)}
                    className="rounded-lg border border-ink-900/15 bg-white px-2 py-1.5 text-sm"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {APPLICATION_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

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
      <Toast message={toast} onDone={clearToast} />
    </>
  )
}
