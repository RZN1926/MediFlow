import type { ApplicationStatus, AvailabilityStatus, RequestStatus } from '../api/types'

export const STALE_DAYS = Number(import.meta.env.VITE_AVAILABILITY_STALE_DAYS ?? 7) || 7

export const AVAILABILITY_LABEL: Record<AvailabilityStatus, string> = {
  in_stock: 'В наличии',
  out_of_stock: 'Нет в наличии',
  on_request: 'Нужно уточнить',
  unknown: 'Нет данных',
}

export const AVAILABILITY_HINT: Record<AvailabilityStatus, string> = {
  in_stock: 'Аптека подтвердила наличие',
  out_of_stock: 'Аптека подтвердила отсутствие',
  on_request: 'Нужно уточнить наличие или возможность поставки',
  unknown: 'Достоверной информации нет или она устарела',
}

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  new: 'Новый',
  under_review: 'На рассмотрении',
  found: 'Найдено предложение',
  not_available: 'Пока не найдено',
  closed: 'Закрыт',
}

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  new: 'Новая',
  under_review: 'На рассмотрении',
  accepted: 'Принята',
  rejected: 'Отклонена',
}

const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFmt.format(d)
}

/** «сегодня», «вчера», «3 дн. назад» */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000)
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'вчера'
  return `${days} дн. назад`
}

export function pluralPharmacies(n: number): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return `${n} аптеке`
  return `${n} аптеках`
}

/** Та же проверка, что и на бэкенде (normalize_phone): только цифры/пробелы/+-(), 9–15 цифр. */
export function validatePhone(value: string): string | null {
  const v = value.trim()
  if (!v) return 'Укажите контактный телефон'
  if (!/^\+?[\d\s\-().]+$/.test(v)) return 'Телефон может содержать только цифры, пробелы, +, -, ( )'
  const digits = v.replace(/\D/g, '')
  if (digits.length < 9 || digits.length > 15) return 'Телефон должен содержать от 9 до 15 цифр'
  return null
}

export function validateEmail(value: string): string | null {
  const v = value.trim()
  if (!v) return 'Укажите email'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Некорректный email'
  return null
}

export function medicineSubtitle(m: { active_ingredient: string | null; dosage_form: string | null; strength: string | null }): string {
  return [m.active_ingredient, m.dosage_form, m.strength].filter(Boolean).join(' · ')
}
