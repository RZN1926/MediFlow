import { http } from './client'
import type {
  ApplicationStatus,
  Availability,
  AvailabilityUpsert,
  ChatMessage,
  ChatResponse,
  Medicine,
  MedicineInput,
  MedicineRequestAdmin,
  Page,
  Pharmacy,
  PharmacyInput,
  RequestCreate,
  RequestCreated,
  RequestStatus,
  StudentApplication,
  StudentApplicationCreate,
  StudentApplicationCreated,
  TokenOut,
  User,
} from './types'

/** Убирает пустые параметры, чтобы не слать `?q=&region=` */
function clean<T extends Record<string, unknown>>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as Partial<T>
}

// ---------- Публичные ----------
export interface MedicineListParams {
  q?: string
  dosage_form?: string
  region?: string
  page?: number
  page_size?: number
}

export const api = {
  medicines: (params: MedicineListParams = {}) =>
    http.get<Page<Medicine>>('/api/medicines', { params: clean({ ...params }) }).then((r) => r.data),

  searchMedicines: (q: string, limit = 8) =>
    http.get<Medicine[]>('/api/medicines/search', { params: { q, limit } }).then((r) => r.data),

  dosageForms: () => http.get<string[]>('/api/medicines/forms').then((r) => r.data),

  medicine: (id: number) => http.get<Medicine>(`/api/medicines/${id}`).then((r) => r.data),

  chatStatus: () => http.get<{ enabled: boolean }>('/api/chat/status').then((r) => r.data),

  // Ответ ассистента может занимать до минуты (несколько обращений к модели)
  chat: (messages: ChatMessage[]) =>
    http.post<ChatResponse>('/api/chat', { messages }, { timeout: 60000 }).then((r) => r.data),

  pharmacies: (params: { region?: string; verified?: boolean; with_coordinates?: boolean } = {}) =>
    http.get<Pharmacy[]>('/api/pharmacies', { params: clean({ ...params }) }).then((r) => r.data),

  availability: (medicineId: number) =>
    http
      .get<Availability[]>('/api/availability', { params: { medicine_id: medicineId } })
      .then((r) => r.data),

  regions: () => http.get<string[]>('/api/regions').then((r) => r.data),

  createRequest: (data: RequestCreate) =>
    http.post<RequestCreated>('/api/requests', data).then((r) => r.data),

  createStudentApplication: (data: StudentApplicationCreate) =>
    http.post<StudentApplicationCreated>('/api/student-applications', data).then((r) => r.data),

  // ---------- Авторизация ----------
  login: (email: string, password: string) =>
    http.post<TokenOut>('/api/auth/login', { email, password }).then((r) => r.data),

  me: () => http.get<User>('/api/auth/me').then((r) => r.data),
}

// ---------- Админ (нужен Bearer-токен, добавляется в client.ts) ----------
export const adminApi = {
  requests: (params: { status?: RequestStatus | ''; region?: string; q?: string; page?: number; page_size?: number } = {}) =>
    http
      .get<Page<MedicineRequestAdmin>>('/api/admin/requests', { params: clean({ ...params }) })
      .then((r) => r.data),

  updateRequestStatus: (id: number, status: RequestStatus) =>
    http.patch<MedicineRequestAdmin>(`/api/admin/requests/${id}`, { status }).then((r) => r.data),

  createMedicine: (data: MedicineInput) =>
    http.post<Medicine>('/api/admin/medicines', data).then((r) => r.data),

  updateMedicine: (id: number, data: Partial<MedicineInput>) =>
    http.patch<Medicine>(`/api/admin/medicines/${id}`, data).then((r) => r.data),

  createPharmacy: (data: PharmacyInput) =>
    http.post<Pharmacy>('/api/admin/pharmacies', data).then((r) => r.data),

  updatePharmacy: (id: number, data: Partial<PharmacyInput>) =>
    http.patch<Pharmacy>(`/api/admin/pharmacies/${id}`, data).then((r) => r.data),

  upsertAvailability: (data: AvailabilityUpsert) =>
    http.post<Availability>('/api/admin/availability', data).then((r) => r.data),

  studentApplications: (params: { status?: ApplicationStatus | ''; page?: number; page_size?: number } = {}) =>
    http
      .get<Page<StudentApplication>>('/api/admin/student-applications', { params: clean({ ...params }) })
      .then((r) => r.data),

  updateStudentApplicationStatus: (id: number, status: ApplicationStatus) =>
    http
      .patch<StudentApplication>(`/api/admin/student-applications/${id}`, { status })
      .then((r) => r.data),
}

/** Загружает все страницы каталога (для админки и фильтров; бэкенд отдаёт максимум 100 за раз). */
export async function fetchAllMedicines(): Promise<Medicine[]> {
  const all: Medicine[] = []
  let page = 1
  for (;;) {
    const res = await api.medicines({ page, page_size: 100 })
    all.push(...res.items)
    if (all.length >= res.total || res.items.length === 0) break
    page += 1
  }
  return all
}
