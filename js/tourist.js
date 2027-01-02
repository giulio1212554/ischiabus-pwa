// ============================================================
// IschiaBus – Logica TURISTA (luoghi, percorso, biglietto, ultimo bus)
// ============================================================

import { LINEA } from './config.js';
import { getStops, haversineKm, nearestStop } from './stops.js';
import { findScheduleForStop, nextDepartures } from './stop-detail.js';
import { minutesUntilTime } from './base-comune.js';

/**
 * POI isolani – spiagge da guide locali (ischiaonline, visitischia, ischia.it).
 * Coordinate approssimative del centro spiaggia; il bus va alla fermata più vicina.
 * Nota: «Poetto» non è ad Ischia (Cagliari); qui le spiagge vere dell’isola.
 */
export const POIS = [
  // —— SPIAGGE ——
  {
    id: 'maronti',
    kind: 'beach',
    names: [
      'spiaggia dei maronti',
      'maronti',
      'maronti beach',
      'strand maronti',
      'spiaggia maronti'
    ],
    lat: 40.702,
    lng: 13.912,
    area: 'Barano'
  },
  {
    id: 'citara',
    kind: 'beach',
    names: [
      'spiaggia di citara',
      'spiaggia citara',
      'citara',
      'giardini poseidon',
      'poseidon',
      'citara beach'
    ],
    lat: 40.724,
    lng: 13.85,
    area: 'Forio'
  },
  {
    id: 'san_montano',
    kind: 'beach',
    names: [
      'san montano',
      'baia di san montano',
      'spiaggia san montano',
      'negombo',
      'san montano beach'
    ],
    lat: 40.755,
    lng: 13.875,
    area: 'Lacco Ameno'
  },
  {
    id: 'cartaromana',
    kind: 'beach',
    names: [
      'cartaromana',
      'baia di cartaromana',
      'spiaggia cartaromana',
      'cartaromana beach'
    ],
    lat: 40.7238,
    lng: 13.9591,
    area: 'Ischia'
  },
  {
    id: 'sorgeto',
    kind: 'beach',
    names: ['sorgeto', 'baia di sorgeto', 'spiaggia sorgeto', 'terme sorgeto'],
    lat: 40.708,
    lng: 13.863,
    area: 'Forio · Panza'
  },
  {
    id: 'chiaia',
    kind: 'beach',
    names: ['chiaia', 'spiaggia chiaia', 'chiaia forio', 'spiaggia della chiaia'],
    lat: 40.738,
    lng: 13.858,
    area: 'Forio'
  },
  {
    id: 'san_francesco',
    kind: 'beach',
    names: ['san francesco', 'spiaggia san francesco', 'baia san francesco'],
    lat: 40.742,
    lng: 13.855,
    area: 'Forio'
  },
  {
    id: 'cava_isola',
    kind: 'beach',
    names: ["cava dell'isola", 'cava isola', 'cava dell isola', 'spiaggia cava'],
    lat: 40.73,
    lng: 13.852,
    area: 'Forio'
  },
  {
    id: 'san_pietro',
    kind: 'beach',
    names: ['san pietro', 'spiaggia san pietro', 'spiaggia di san pietro'],
    lat: 40.743,
    lng: 13.945,
    area: 'Ischia'
  },
  {
    id: 'pescatori',
    kind: 'beach',
    names: ['spiaggia dei pescatori', 'pescatori', 'spiaggia pescatori'],
    lat: 40.735,
    lng: 13.948,
    area: 'Ischia'
  },
  {
    id: 'fumarole',
    kind: 'beach',
    names: ['fumarole', 'spiaggia fumarole', 'le fumarole'],
    lat: 40.698,
    lng: 13.9,
    area: 'Serrara Fontana'
  },
  {
    id: 'scarrupata',
    kind: 'beach',
    names: ['scarrupata', 'spiaggia scarrupata'],
    lat: 40.695,
    lng: 13.905,
    area: 'Barano'
  },
  // —— LUOGHI ——
  {
    id: 'porto',
    kind: 'place',
    names: ['porto', 'ischia porto', 'port', 'hafen', 'harbour', 'harbor', 'molo', 'aliscafo'],
    lat: 40.746,
    lng: 13.938,
    area: 'Ischia Porto'
  },
  {
    id: 'forio',
    kind: 'place',
    names: ['forio', 'forio porto', 'centro forio'],
    lat: 40.734,
    lng: 13.858,
    area: 'Forio'
  },
  {
    id: 'lacco',
    kind: 'place',
    names: ['lacco ameno', 'lacco', 'fungo', 'il fungo'],
    lat: 40.755,
    lng: 13.89,
    area: 'Lacco Ameno'
  },
  {
    id: 'casamicciola',
    kind: 'place',
    names: ['casamicciola', 'casamicciola terme'],
    lat: 40.749,
    lng: 13.912,
    area: 'Casamicciola'
  },
  {
    id: 'aragonese',
    kind: 'place',
    names: ['castello aragonese', 'aragonese', 'ischia ponte', 'castle', 'castello'],
    lat: 40.731,
    lng: 13.955,
    area: 'Ischia Ponte'
  },
  {
    id: 'santangelo',
    kind: 'place',
    names: ["sant'angelo", 'sant angelo', 'santangelo', 'borgo sant angelo'],
    lat: 40.699,
    lng: 13.894,
    area: "Sant'Angelo"
  },
  {
    id: 'barano',
    kind: 'place',
    names: ['barano', "barano d'ischia"],
    lat: 40.72,
    lng: 13.92,
    area: 'Barano'
  },
  {
    id: 'hotel_generic',
    kind: 'place',
    names: ['hotel', 'albergo', 'resort', 'alloggio'],
    lat: 40.74,
    lng: 13.92,
    area: 'centro'
  }
];

export function beachesOnly() {
  return POIS.filter((p) => p.kind === 'beach');
}

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findPoi(query) {
  const q = norm(query);
  if (!q) return null;
  // prefer exact-ish beach match
  for (const p of POIS) {
    for (const n of p.names) {
      const nn = norm(n);
      if (q === nn || q.includes(nn) || nn.includes(q)) return p;
    }
  }
  return null;
}

/** Fermata più vicina a un POI o coordinate */
export function stopNearPoint(lat, lng) {
  const stops = getStops() || [];
  if (!stops.length) return null;
  let best = null;
  let min = Infinity;
  for (const s of stops) {
    if (s.lat == null) continue;
    const d = haversineKm(lat, lng, s.lat, s.lng);
    if (d < min) {
      min = d;
      best = s;
    }
  }
  return best ? { stop: best, distanceKm: min } : null;
}

/** Ordine fermate sulla linea (ordine campo) */
export function orderedStops() {
  const stops = [...(getStops() || [])];
  stops.sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
  return stops;
}

export function stopsBetween(fromStop, toStop) {
  const list = orderedStops();
  if (!list.length || !fromStop || !toStop) return 0;
  const i = list.findIndex((s) => String(s.id) === String(fromStop.id));
  const j = list.findIndex((s) => String(s.id) === String(toStop.id));
  if (i < 0 || j < 0)
    return Math.max(1, Math.round(haversineKm(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng) / 0.8));
  return Math.max(1, Math.abs(j - i));
}

/**
 * Portami a: da posizione utente (o centro) a luogo/testo.
 * walk → board → bus → alight → walk
 */
export function planJourney(fromLat, fromLng, query) {
  const poi = findPoi(query);
  let destLat;
  let destLng;
  let destLabel = query;

  if (poi) {
    destLat = poi.lat;
    destLng = poi.lng;
    destLabel = poi.names[0];
  } else {
    const stops = getStops() || [];
    const q = norm(query);
    const stopHit = stops.find((s) => norm(s.nome).includes(q) || q.includes(norm(s.nome)));
    if (stopHit) {
      destLat = stopHit.lat;
      destLng = stopHit.lng;
      destLabel = stopHit.nome;
    } else {
      return null;
    }
  }

  const board = stopNearPoint(fromLat, fromLng);
  const alight = stopNearPoint(destLat, destLng);
  if (!board || !alight) return null;

  const walkToM = Math.round(board.distanceKm * 1000);
  const walkFromM = Math.round(alight.distanceKm * 1000);
  const nStops = stopsBetween(board.stop, alight.stop);
  const sched = findScheduleForStop(board.stop);
  const next = nextDepartures(sched?.o, 1)[0] || null;
  const nextMin = next != null ? minutesUntilTime(next) : null;

  return {
    destLabel,
    linea: LINEA,
    boardStop: board.stop,
    alightStop: alight.stop,
    walkToM,
    walkFromM,
    stopsCount: nStops,
    nextDeparture: next,
    nextInMin: nextMin,
    poi
  };
}

/** Ultimo orario utile verso una zona */
export function lastBusToward(query) {
  const poi = findPoi(query);
  const stops = getStops() || [];
  let targetStop = null;
  if (poi) {
    targetStop = stopNearPoint(poi.lat, poi.lng)?.stop;
  } else {
    const q = norm(query);
    targetStop = stops.find((s) => norm(s.nome).includes(q)) || null;
  }
  if (!targetStop) {
    const row = findScheduleForStop({ nome: query, lat: 40.73, lng: 13.9 });
    if (!row?.o?.length) return null;
    const last = row.o[row.o.length - 1];
    return { time: last, place: row.n, stop: null };
  }
  const row = findScheduleForStop(targetStop);
  if (!row?.o?.length) return null;
  const last = row.o[row.o.length - 1];
  return { time: last, place: targetStop.nome || row.n, stop: targetStop };
}

export function ticketInfo() {
  return {
    fareHint: 'urban',
    buyAt: ['tabacchi', 'rivendite', 'bordo'],
    onBoard: true,
    cashLikely: true,
    eavUrl: 'https://www.eavsrl.it/'
  };
}

export function ferryConnectionHint(fromLat, fromLng) {
  const porto = POIS.find((p) => p.id === 'porto');
  if (!porto) return null;
  const plan = planJourney(fromLat ?? 40.74, fromLng ?? 13.9, 'porto');
  const last = lastBusToward('porto');
  return {
    plan,
    lastToPort: last,
    note: 'aliscafi'
  };
}

export function searchPlaces(query) {
  const q = norm(query);
  if (!q || q.length < 2) return [];
  const out = [];
  for (const p of POIS) {
    if (p.names.some((n) => norm(n).includes(q) || q.includes(norm(n)))) {
      out.push({ type: 'poi', kind: p.kind || 'place', label: p.names[0], poi: p });
    }
  }
  const stops = getStops() || [];
  for (const s of stops) {
    if (norm(s.nome).includes(q)) {
      out.push({ type: 'stop', label: s.nome, stop: s });
    }
  }
  // spiagge prima
  out.sort((a, b) => (a.kind === 'beach' ? -1 : 0) - (b.kind === 'beach' ? -1 : 0));
  return out.slice(0, 14);
}
