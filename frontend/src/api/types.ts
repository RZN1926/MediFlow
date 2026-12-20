// Типы повторяют Pydantic-схемы бэкенда (app/schemas.py в RZN1926/MediFlow).

export type AvailabilityStatus = 'in_stock' | 'out_of_stock' | 'on_request' | 'unknown'
export type RequestStatus = 'new' | 'under_review' | 'found' | 'not_available' | 'closed'
export type ApplicationStatus = 'new' | 'under_review' | 'accepted' | 'rejected'

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface Medicine {
  id: number
  name: string
  active_ingredient: string | null
  dosage_form: string | null
  strength: string | null
  description: string | null
  /** Показывать только если не null — заполняется только вместе с source_note */
  registration_status: string | null
  source_note: string | null
  is_demo: boolean
  created_at: string
  /** Сводный статус по аптекам, считается только по свежим записям */
  availability_status: AvailabilityStatus
  pharmacies_in_stock: number
  last_verified_at: string | null
}

export interface MedicineInput {
  name: string
  active_ingredient?: string | null
  dosage_form?: string | null
  strength?: string | null
  description?: string | null
  registration_status?: string | null
  source_note?: string | null
  is_demo?: boolean
}

export interface Pharmacy {
  id: number
  name: string
  region: string
  address: string
  phone: string | null
  latitude: number | null
  longitude: number | null
  verified: boolean
  is_demo: boolean
}

export interface PharmacyInput {
  name: string
  region: string
  address: string
  phone?: string | null
  latitude?: number | null
  longitude?: number | null
  verified?: boolean
  is_demo?: boolean
}

export interface Availability {
  id: number
  medicine_id: number
  pharmacy: Pharmacy
  quantity: number | null
  /** То, что записал администратор */
  availability_status: AvailabilityStatus
  /** То, что показываем пользователю: если запись устарела — unknown */
  effective_status: AvailabilityStatus
  is_stale: boolean
  last_verified_at: string
}

export interface AvailabilityUpsert {
  medicine_id: number
  pharmacy_id: number
  availability_status: AvailabilityStatus
  quantity?: number | null
  last_verified_at?: string | null
}

export interface RequestCreate {
  medicine_id?: number | null
  medicine_name?: string | null
  requested_quantity: number
  region: string
  contact_phone: string
  comment?: string | null
  /** Ловушка для ботов: у людей всегда пустая строка */
  website?: string
}

export interface RequestCreated {
  id: number
  medicine_name: string
  status: RequestStatus
  created_at: string
}

export interface MedicineRequestAdmin {
  id: number
  medicine_id: number | null
  medicine_name: string
  requested_quantity: number
  region: string
  contact_phone: string
  comment: string | null
  status: RequestStatus
  created_at: string
  updated_at: string
}

export interface StudentApplicationCreate {
  full_name: string
  university: string
  specialty: string
  email: string
  interest_area: string
}

export interface StudentApplicationCreated {
  id: number
  status: ApplicationStatus
  created_at: string
}

export interface StudentApplication extends StudentApplicationCreate {
  id: number
  status: ApplicationStatus
  created_at: string
}

export interface TokenOut {
  access_token: string
  token_type: string
  expires_in: number
}

export interface User {
  id: number
  full_name: string
  email: string | null
  role: string
}

// ---------- Чат-ассистент ----------
export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatSource {
  medicine_id: number
  name: string
}

export interface ChatResponse {
  reply: string
  sources: ChatSource[]
}
