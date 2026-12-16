import L from 'leaflet'
import { useEffect } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import type { Pharmacy } from '../api/types'
import { hasValidCoords } from '../lib/geo'

// Собственный маркер в стиле сайта (HTML-иконка, без картинок Leaflet).
function markerIcon(selected: boolean, demo: boolean) {
  const size = selected ? 46 : 36
  const fill = selected ? '#d4ff5a' : demo ? '#fde68a' : '#34d39f'
  return L.divIcon({
    className: 'mf-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
    html: `<svg viewBox="0 0 36 36" width="${size}" height="${size}" style="filter:drop-shadow(0 8px 12px rgb(4 17 15 / .35));transition:all .3s">
      <path d="M18 35s-12-10.2-12-20a12 12 0 0 1 24 0c0 9.8-12 20-12 20z" fill="#071a17"/>
      <circle cx="18" cy="15" r="6.5" fill="${fill}"/>
    </svg>`,
  })
}

const KG_CENTER: [number, number] = [41.5, 74.6]

function FitBounds({ points, selectedId }: { points: Pharmacy[]; selectedId?: number | null }) {
  const map = useMap()
  useEffect(() => {
    const valid = points.filter(hasValidCoords)
    const selected = valid.find((p) => p.id === selectedId)
    if (selected) {
      map.flyTo([selected.latitude!, selected.longitude!], 14, { duration: 0.6 })
      return
    }
    if (valid.length === 0) {
      map.setView(KG_CENTER, 6)
    } else if (valid.length === 1) {
      map.setView([valid[0].latitude!, valid[0].longitude!], 13)
    } else {
      map.fitBounds(L.latLngBounds(valid.map((p) => [p.latitude!, p.longitude!] as [number, number])), { padding: [40, 40] })
    }
  }, [map, points, selectedId])
  return null
}

interface Props {
  pharmacies: Pharmacy[]
  selectedId?: number | null
  onSelect?: (id: number) => void
  /** Доп. строка в попапе (например, статус наличия препарата) */
  extra?: (p: Pharmacy) => React.ReactNode
  className?: string
}

export default function PharmacyMap({ pharmacies, selectedId, onSelect, extra, className = 'h-[420px]' }: Props) {
  const valid = pharmacies.filter(hasValidCoords)
  return (
    <div className={`overflow-hidden ${className}`}>
      <MapContainer center={KG_CENTER} zoom={6} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={valid} selectedId={selectedId} />
        {valid.map((p) => (
          <Marker
            key={p.id}
            position={[p.latitude, p.longitude]}
            icon={markerIcon(p.id === selectedId, p.is_demo)}
            zIndexOffset={p.id === selectedId ? 1000 : 0}
            eventHandlers={{ click: () => onSelect?.(p.id) }}
          >
            <Popup>
              <div className="min-w-48 space-y-1">
                <p className="font-display text-base font-semibold text-ink-900">{p.name}</p>
                <p className="text-ink-600/75">
                  {p.region}, {p.address}
                </p>
                {p.phone && <p className="text-ink-600/75">Тел.: {p.phone}</p>}
                {extra?.(p)}
                {p.is_demo ? (
                  <p className="mt-1 rounded-xl bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
                    ДЕМО: вымышленная аптека, препараты здесь не продаются
                  </p>
                ) : (
                  !p.verified && <p className="text-xs text-ink-600/80">Аптека ещё не прошла проверку</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
