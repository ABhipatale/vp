import { useEffect } from 'react'
import { Circle, CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip as LTooltip, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

// OpenStreetMap standard tiles (no API key). Dark mode is produced by a CSS filter in index.css.
// For heavy production traffic, point VITE_MAP_TILES at a commercial tile provider.
const TILE_URL = import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

function FitBounds({ points }) {
  const map = useMap()
  const key = JSON.stringify(points)
  useEffect(() => {
    const valid = points.filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    if (valid.length === 1) map.setView(valid[0], 16)
    else if (valid.length > 1) map.fitBounds(valid, { padding: [40, 40], maxZoom: 16 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])
  return null
}

/**
 * Generic map.
 * sites:   [{ id, name, latitude, longitude, geofence_radius_m }]
 * markers: [{ id, lat, lng, label, sub, tone: 'success'|'warning'|'danger'|'primary' }]
 * path:    [[lat,lng], ...]
 */
export default function MapView({ sites = [], markers = [], path, height = 360, className = '', fitTo, zoom = 12 }) {
  const toneColor = { success: '#10b981', warning: '#f59e0b', danger: '#ef4444', primary: '#2563eb', info: '#0ea5e9' }
  const pts = fitTo || [...sites.map((s) => [s.latitude, s.longitude]), ...markers.map((m) => [m.lat, m.lng])]
  const center = pts.find((p) => p && Number.isFinite(p[0])) || [18.5204, 73.8567]

  return (
    <div className={`overflow-hidden rounded-xl border ${className}`} style={{ height }}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer url={TILE_URL} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' maxZoom={19} />
        <FitBounds points={pts} />
        {sites.filter((s) => s.latitude && s.longitude).map((s) => (
          <Circle key={`s${s.id}`} center={[s.latitude, s.longitude]} radius={s.geofence_radius_m || 200}
            pathOptions={{ color: '#2563eb', weight: 1.5, fillColor: '#2563eb', fillOpacity: 0.08, dashArray: '4 4' }}>
            <LTooltip direction="top" permanent={sites.length <= 6} className="!rounded-md !border-0 !px-2 !py-0.5 !text-[11px] !font-medium">{s.name}</LTooltip>
          </Circle>
        ))}
        {path?.length > 1 && <Polyline positions={path} pathOptions={{ color: '#2563eb', weight: 3, opacity: 0.7 }} />}
        {markers.filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng)).map((m) => (
          <CircleMarker key={m.id} center={[m.lat, m.lng]} radius={m.radius || 7}
            pathOptions={{ color: '#fff', weight: 2, fillColor: toneColor[m.tone] || toneColor.primary, fillOpacity: 1 }}>
            <Popup><div className="font-semibold">{m.label}</div>{m.sub && <div className="opacity-70">{m.sub}</div>}</Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
