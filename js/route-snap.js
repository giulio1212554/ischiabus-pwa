// ============================================================
// IschiaBus – Snap GPS sulla linea 198 (fermate in ordine)
// Uso FUNZIONALE: riduce errori GPS (20–30 m fuori strada)
// proiettando il punto sul tratto più vicino della linea.
// ============================================================

/**
 * Polilinea ordinata dalle fermate (campo ordine).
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

export function distM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function projectOnSegment(pLat, pLng, aLat, aLng, bLat, bLng) {
  const midLat = toRad((aLat + bLat) / 2);
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos(midLat);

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

  const qx = t * bx;
  const qy = t * by;
  const lat = aLat + qy / mPerDegLat;
  const lng = aLng + qx / mPerDegLng;
  const d = Math.sqrt((px - qx) ** 2 + (py - qy) ** 2);

  return { lat, lng, t, distanceM: d };
}

/**
 * Appoggia il GPS sul tratto più vicino della linea 198.
 * Se oltre maxSnapM (default 250 m) non forza: probabilmente fuori percorso.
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
