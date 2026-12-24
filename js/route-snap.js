// ============================================================
// IschiaBus – Snap GPS sulla linea 198 (fermate in ordine)
// GPS grezzo resta grezzo; sulla mappa mostriamo solo il punto
// proiettato sul tratto più vicino della linea.
// ============================================================

/**
 * Polilinea ordinata dalle fermate (campo ordine già ordinato).
 * @returns {{lat:number,lng:number}[]}
 */
export function buildRoutePolyline(stops) {
  if (!stops || !stops.length) return [];
  const sorted = [...stops]
    .filter(s => s.lat != null && s.lng != null)
    .sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
  return sorted.map(s => ({ lat: Number(s.lat), lng: Number(s.lng) }));
}

function toRad(d) {
  return (d * Math.PI) / 180;
}

/** Distanza in metri (haversine) */
export function distM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Proiezione del punto P sul segmento A→B in coordinate locali
 * (metri approssimati al lat medio). Restituisce t in [0,1] e punto.
 */
function projectOnSegment(pLat, pLng, aLat, aLng, bLat, bLng) {
  const midLat = toRad((aLat + bLat) / 2);
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos(midLat);

  const ax = 0;
  const ay = 0;
  const bx = (bLng - aLng) * mPerDegLng;
  const by = (bLat - aLat) * mPerDegLat;
  const px = (pLng - aLng) * mPerDegLng;
  const py = (pLat - aLat) * mPerDegLat;

  const ab2 = bx * bx + by * by;
  let t = 0;
  if (ab2 > 1e-6) {
    t = (px * bx + py * by) / ab2;
    t = Math.max(0, Math.min(1, t));
  }

  const qx = ax + t * bx;
  const qy = ay + t * by;
  const lat = aLat + qy / mPerDegLat;
  const lng = aLng + qx / mPerDegLng;
  const d = Math.sqrt((px - qx) ** 2 + (py - qy) ** 2);

  return { lat, lng, t, distanceM: d };
}

/**
 * Trova il tratto più vicino al GPS e appoggia il punto sulla linea.
 * @param {number} lat GPS grezzo
 * @param {number} lng GPS grezzo
 * @param {{lat:number,lng:number}[]} polyline fermate collegate
 * @param {{ maxSnapM?: number }} opts se oltre maxSnapM resta grezzo (opzionale)
 * @returns {{ lat:number, lng:number, snapped:boolean, distanceM:number, segmentIndex:number, raw:{lat,lng} }}
 */
export function snapToRoute(lat, lng, polyline, opts = {}) {
  const maxSnapM = opts.maxSnapM ?? 250;
  const raw = { lat, lng };

  if (!polyline || polyline.length < 2 || lat == null || lng == null) {
    return { lat, lng, snapped: false, distanceM: 0, segmentIndex: -1, raw };
  }

  let best = null;
  let bestIdx = -1;

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const proj = projectOnSegment(lat, lng, a.lat, a.lng, b.lat, b.lng);
    if (!best || proj.distanceM < best.distanceM) {
      best = proj;
      bestIdx = i;
    }
  }

  if (!best) {
    return { lat, lng, snapped: false, distanceM: 0, segmentIndex: -1, raw };
  }

  // Troppo lontano dalla linea → non forzare (es. fuori servizio)
  if (best.distanceM > maxSnapM) {
    return {
      lat,
      lng,
      snapped: false,
      distanceM: best.distanceM,
      segmentIndex: bestIdx,
      raw
    };
  }

  return {
    lat: best.lat,
    lng: best.lng,
    snapped: true,
    distanceM: best.distanceM,
    segmentIndex: bestIdx,
    t: best.t,
    raw
  };
}
