import i18n from '@/i18n'

/** Haversine distance in metres (client-side preview only — the server re-validates). */
export function distanceM(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
const isMac = () => /Macintosh|Mac OS X/i.test(navigator.userAgent) && !isMobile()

/** Map a GeolocationPositionError code to a stable key: denied | mac | unavailable | timeout */
function keyFor(code) {
  if (code === 1) return 'denied'
  if (isMac()) return 'mac'
  return code === 2 ? 'unavailable' : 'timeout'
}

/** Error with a stable `.key` (for UI translation) and a translated message. */
function geoError(key) {
  const err = new Error(i18n.t(`employee:geo.${key}`))
  err.key = key
  return err
}

const toFix = (pos) => ({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) })

/** One-shot low-accuracy (Wi-Fi / network) position — works on laptops without GPS. */
function networkPosition(timeout) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition((p) => resolve(toFix(p)), reject, { enableHighAccuracy: false, maximumAge: 60000, timeout })
  })
}

/**
 * Sample GPS for up to `maxWaitMs`, resolving early once accuracy <= `goodEnoughM`.
 * If high-accuracy GPS gives nothing (common on desktops), falls back to network location.
 * Returns the most accurate fix: { latitude, longitude, accuracy }.
 */
export function getBestPosition({ maxWaitMs = 12000, goodEnoughM = 25, onUpdate } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(geoError('unsupported'))
    if (!window.isSecureContext) return reject(geoError('secure'))

    let best = null
    let done = false
    let lastCode = 3
    // Desktops have no GPS chip: don't wait the full window for a high-accuracy fix.
    const highWait = isMobile() ? maxWaitMs : Math.min(maxWaitMs, 6000)

    const fallback = async () => {
      if (lastCode === 1) return reject(geoError('denied'))
      try {
        const fix = await networkPosition(15000)
        onUpdate?.(fix)
        resolve(fix)
      } catch (err) {
        reject(geoError(keyFor(err.code || lastCode)))
      }
    }

    const finish = (ok) => {
      if (done) return
      done = true
      navigator.geolocation.clearWatch(id)
      clearTimeout(timer)
      if (ok && best) resolve(best)
      else fallback()
    }

    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const fix = toFix(pos)
        if (!best || fix.accuracy < best.accuracy) { best = fix; onUpdate?.(fix) }
        if (fix.accuracy <= goodEnoughM) finish(true)
      },
      (err) => { lastCode = err.code; finish(!!best) },
      { enableHighAccuracy: true, maximumAge: 0, timeout: highWait },
    )
    const timer = setTimeout(() => finish(!!best), highWait)
  })
}
