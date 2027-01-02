// ============================================================
// IschiaBus – Logica TURISTA (luoghi, percorso, biglietto, ultimo bus)
// ============================================================

import { LINEA } from './config.js';
import { getStops, haversineKm, nearestStop } from './stops.js';
import { findScheduleForStop, nextDepartures } from './stop-detail.js';
import { minutesUntilTime } from './base-comune.js';

/** POI noti sull'isola → coordinate + parole chiave IT/EN/DE */
export const POIS = [
  {
    id: 'maronti',
    names: ['spiaggia dei maronti', 'maronti', 'maronti beach', 'strand maronti'],
    lat: 40.702,
    lng: 13.912,
    area: 'Barano'
  },
  {
    id: 'porto',
    names: ['porto', 'ischia porto', 'port', 'hafen', 'harbour', 'harbor', 'molo'],
    lat: 40.746,
    lng: 13.938,
    area: 'Ischia Porto'
  },
  {
    id: 'forio',
    names: ['forio', 'forio porto', 'citara', 'poseidon'],
    lat: 40.734,
    lng: 13.858,
    area: 'Forio'
  },
  {
    id: 'lacco',
    names: ['lacco ameno', 'lacco', 'fungo'],
    lat: 40.755,
    lng: 13.89,
    area: 'Lacco Ameno'
  },
  {
    id: 'casamicciola',
    names: ['casamicciola', 'casamicciola terme'],
    lat: 40.749,
    lng: 13.912,
    area: 'Casamicciola'
  },
  {
    id: 'aragonese',
    names: ['castello aragonese', 'aragonese', 'ischia ponte', 'castle'],
    lat: 40.731,
    lng: 13.955,
    area: 'Ischia Ponte'
  },
  {
    id: 'santangelo',
    names: ['sant angelo', 'sant\'angelo', 'santangelo'],
    lat: 40.699,
    lng: 13.894,
    area: 'Sant\'Angelo'
  },
  {
    id: 'citara',
    names: ['spiaggia citara', 'citara', 'giardini poseidon'],
    lat: 40.724,
    lng: 13.85,
    area: 'Forio'
  },
  {
    id: 'hotel_generic',
    names: ['hotel', 'albergo', 'resort'],
    lat: 40.74,
    lng: 13.92,
    area: 'centro'
  }
];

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
  for (const p of POIS) {
    for (const n of p.names) {
      if (q.includes(norm(n)) || norm(n).includes(q)) return p;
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
  if (i < 0 || j < 0) return Math.max(1, Math.round(haversineKm(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng) / 0.8));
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
    // prova match fermata per nome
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

/** Ultimo orario utile verso una zona (usa tabella orari del capolinea più vicino) */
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
    // fallback area keywords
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
    // Indicativo – non ufficiale EAV; aggiornare con tariffario reale
    fareHint: 'urban',
    buyAt: ['tabacchi', 'rivendite', 'bordo'],
    onBoard: true,
    cashLikely: true,
    eavUrl: 'https://www.eavsrl.it/'
  };
}

/** Suggerimento bus per arrivare al porto in tempo per traghetti (orari tipici mattina/sera) */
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
      out.push({ type: 'poi', label: p.names[0], poi: p });
    }
  }
  const stops = getStops() || [];
  for (const s of stops) {
    if (norm(s.nome).includes(q)) {
      out.push({ type: 'stop', label: s.nome, stop: s });
    }
  }
  return out.slice(0, 12);
}
