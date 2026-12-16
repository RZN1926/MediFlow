import type { Pharmacy } from '../api/types'

/** Только аптеки с корректными координатами (ТЗ 5.2 «Карта аптек»). */
export function hasValidCoords(p: Pharmacy): p is Pharmacy & { latitude: number; longitude: number } {
  return (
    typeof p.latitude === 'number' &&
    typeof p.longitude === 'number' &&
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude) &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180 &&
    !(p.latitude === 0 && p.longitude === 0)
  )
}
