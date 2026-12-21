// ============================================================
// IschiaBus – Gestione fermate
// ============================================================

import { LINEA } from './config.js';
import { fetchFermate } from './supabase.js';

let stopsCache = [];

export async function loadStops() {
  try {
    stopsCache = await fetchFermate(LINEA);
  } catch (e) {
    console.warn('[stops] Errore caricamento fermate:', e.message);
    stopsCache = [];
  }
  return stopsCache;
}

export function getStops() {
  return stopsCache;
}

export function searchStops(query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];
  return stopsCache
    .filter(s => (s.nome || '').toLowerCase().includes(q))
    .slice(0, 15);
}

export function getStopById(id) {
  const n = Number(id);
  return stopsCache.find(s => s.id === id || s.id === n || String(s.id) === String(id)) || null;
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Fermata più vicina a un punto GPS (metri) */
export function nearestStop(lat, lng) {
  if (!stopsCache.length || lat == null || lng == null) return null;
  let best = null;
  let minM = Infinity;
  for (const s of stopsCache) {
    const dKm = haversineKm(lat, lng, s.lat, s.lng);
    const dM = dKm * 1000;
    if (dM < minM) {
      minM = dM;
      best = s;
    }
  }
  return best ? { stop: best, distanceM: Math.round(minM) } : null;
}

export function nearestBus(stop, buses) {
  if (!buses || buses.length === 0) return null;
  let best = null;
  let minD = Infinity;
  for (const b of buses) {
    const d = haversineKm(stop.lat, stop.lng, b.lat, b.lng);
    if (d < minD) {
      minD = d;
      best = b;
    }
  }
  return best ? { bus: best, distanceKm: minD } : null;
}

/** ETA in minuti: usa velocità bus se affidabile, altrimenti media */
export function estimateEtaMinutes(distanceKm, speedKmh) {
  if (distanceKm == null || distanceKm < 0) return null;
  let v = (speedKmh != null && speedKmh > 3) ? speedKmh : 18;
  return Math.max(1, Math.round((distanceKm / v) * 60));
}
