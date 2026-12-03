import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import L from 'leaflet'
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { Loader2, LocateFixed, MapPin, MousePointerClick, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, errorMessage } from '@/lib/api'
import { getBestPosition } from '@/lib/geo'
import { useDebounced } from '@/hooks/useApi'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

const TILE_URL = import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const DEFAULT_CENTER = [20.5937, 78.9629] // India

const pinIcon = L.divIcon({
  className: '',
  html: `<div style="transform:translate(-50%,-100%);position:absolute;left:0;top:0">
    <svg width="30" height="40" viewBox="0 0 30 40" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 4px rgb(0 0 0 / .3))">
      <path d="M15 39c0 0 13-13.3 13-23.5C28 7.5 22.2 1.5 15 1.5S2 7.5 2 15.5C2 25.7 15 39 15 39z" fill="#2563eb" stroke="#fff" stroke-width="2"/>
      <circle cx="15" cy="15" r="5" fill="#fff"/>
    </svg></div>`,
  iconSize: [0, 0],
})

function ClickToPlace({ onPick }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng, 'map') })
  return null
}

function FlyTo({ point, zoom }) {
  const map = useMap()
  const key = point ? `${point[0].toFixed(6)},${point[1].toFixed(6)}` : ''
  useEffect(() => {
    if (point) map.flyTo(point, Math.max(map.getZoom(), zoom), { duration: 0.6 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return null
}

/**
 * Site location picker: search by name/address, use current GPS, or click / drag on the map.
 * onChange({ latitude, longitude, address?, source: 'search'|'gps'|'map'|'drag' })
 */
export default function LocationPicker({ latitude, longitude, radius = 200, onChange, height = 320 }) {
  const { t } = useTranslation('workforce')
  const lat = parseFloat(latitude)
  const lng = parseFloat(longitude)
  const point = Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null

  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [openList, setOpenList] = useState(false)
  const [active, setActive] = useState(0)
  const [locating, setLocating] = useState(false)
  const debounced = useDebounced(query, 450)
  const boxRef = useRef(null)
  const skipNext = useRef(false)

  useEffect(() => {
    if (skipNext.current) { skipNext.current = false; return }
    if (debounced.trim().length < 3) { setResults([]); return }
    let cancelled = false
    setSearching(true)
    api.get('/company/geocode/search', { params: { q: debounced.trim() } })
      .then((r) => { if (!cancelled) { setResults(r.data.data); setOpenList(true); setActive(0) } })
      .catch((e) => { if (!cancelled) { setResults([]); toast.error(errorMessage(e)) } })
      .finally(() => { if (!cancelled) setSearching(false) })
    return () => { cancelled = true }
  }, [debounced])

  useEffect(() => {
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpenList(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const reverse = async (la, ln) => {
    try {
      const r = await api.get('/company/geocode/reverse', { params: { lat: la, lng: ln } })
      return r.data.data?.address || null
    } catch { return null }
  }

  const pick = async (la, ln, source, address) => {
    const latitude = Number(la).toFixed(7)
    const longitude = Number(ln).toFixed(7)
    onChange({ latitude, longitude, address: address || null, source })
    if (!address) {
      const found = await reverse(latitude, longitude)
      if (found) onChange({ latitude, longitude, address: found, source })
    }
  }

  const choose = (r) => {
    skipNext.current = true
    setQuery(r.name)
    setOpenList(false)
    pick(r.latitude, r.longitude, 'search', r.address)
  }

  const useCurrent = async () => {
    setLocating(true)
    try {
      const fix = await getBestPosition({ goodEnoughM: 30 })
      await pick(fix.latitude, fix.longitude, 'gps')
      toast.success(t('picker.located', { m: fix.accuracy }))
    } catch (e) {
      toast.error(e.message)
    } finally {
      setLocating(false)
    }
  }

  const markerHandlers = useMemo(() => ({
    dragend: (e) => { const p = e.target.getLatLng(); pick(p.lat, p.lng, 'drag') },
  }), []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div ref={boxRef} className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => results.length && setOpenList(true)}
            onKeyDown={(e) => {
              if (!openList || !results.length) return
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
              if (e.key === 'Enter') { e.preventDefault(); choose(results[active]) }
              if (e.key === 'Escape') setOpenList(false)
            }}
            placeholder={t('picker.searchPh')}
            className="flex h-9 w-full rounded-lg border border-input bg-card pl-9 pr-9 text-sm shadow-sm placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          {searching ? <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            : query && <button type="button" onClick={() => { setQuery(''); setResults([]) }} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /><span className="sr-only">{t('common:actions.clear')}</span></button>}

          {openList && (
            <div className="absolute inset-x-0 top-full z-[1000] mt-1 overflow-hidden rounded-lg border bg-popover shadow-elevated">
              {results.length === 0 ? (
                <p className="px-3 py-4 text-center text-[13px] text-muted-foreground">{t('picker.noResults')}</p>
              ) : results.map((r, i) => (
                <button type="button" key={`${r.latitude},${r.longitude},${i}`} onMouseEnter={() => setActive(i)} onClick={() => choose(r)}
                  className={cn('flex w-full items-start gap-2.5 px-3 py-2 text-left', i === active && 'bg-accent')}>
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium">{r.name}{r.type && <span className="ml-1.5 text-[11px] font-normal capitalize text-muted-foreground">{r.type}</span>}</span>
                    <span className="block truncate text-[11.5px] text-muted-foreground">{r.address}</span>
                  </span>
                </button>
              ))}
              <p className="border-t px-3 py-1.5 text-[10px] text-muted-foreground">{t('picker.attribution')}</p>
            </div>
          )}
        </div>
        <Button type="button" variant="outline" onClick={useCurrent} loading={locating}>{!locating && <LocateFixed />}{t('picker.current')}</Button>
      </div>

      <div className="relative overflow-hidden rounded-xl border" style={{ height }}>
        <MapContainer center={point || DEFAULT_CENTER} zoom={point ? 16 : 5} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
          <TileLayer url={TILE_URL} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' maxZoom={19} />
          <ClickToPlace onPick={pick} />
          <FlyTo point={point} zoom={16} />
          {point && (
            <>
              <Circle center={point} radius={Number(radius) || 200} pathOptions={{ color: '#2563eb', weight: 1.5, fillColor: '#2563eb', fillOpacity: 0.1, dashArray: '4 4' }} />
              <Marker position={point} icon={pinIcon} draggable eventHandlers={markerHandlers} />
            </>
          )}
        </MapContainer>
        <div className="pointer-events-none absolute bottom-2 left-2 z-[500] flex items-center gap-1.5 rounded-md bg-background/90 px-2 py-1 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur">
          <MousePointerClick className="h-3.5 w-3.5" />{point ? t('picker.adjust') : t('picker.start')}
        </div>
      </div>
    </div>
  )
}
