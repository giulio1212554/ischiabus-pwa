// ============================================================
// IschiaBus – Modalità RESIDENTE (veloce, preferite, esci ora)
// ============================================================

import { STORAGE_KEYS, LINEA } from './config.js';
import { getStopById, getStops } from './stops.js';
import { getStopArrivalInfo } from './base-comune.js';
import { fetchPosizioniBus } from './supabase.js';
import { POSITION_MAX_AGE_SEC } from './config.js';

const KEY_FAV = 'ischiabus_fav_stops';
const KEY_LEAVE = 'ischiabus_leave_now';
const KEY_LINES = 'ischiabus_my_lines';
const KEY_CROWD = 'ischiabus_crowd_reports';
const KEY_SERVICE = 'ischiabus_service_alerts';

/** @typedef {{ casa?: string|null, lavoro?: string|null, scuola?: string|null }} FavStops */

export function getFavorites() {
  try {
    return JSON.parse(localStorage.getItem(KEY_FAV) || '{}') || {};
  } catch {
    return {};
  }
}

export function setFavorite(slot, stopId) {
  const f = getFavorites();
  if (!stopId) delete f[slot];
  else f[slot] = String(stopId);
  localStorage.setItem(KEY_FAV, JSON.stringify(f));
  return f;
}

export function getMyLines() {
  try {
    const arr = JSON.parse(localStorage.getItem(KEY_LINES) || 'null');
    if (Array.isArray(arr) && arr.length) return arr.map(String);
  } catch {}
  return [LINEA];
}

export function setMyLines(lines) {
  const list = (lines || []).map(String).filter(Boolean);
  localStorage.setItem(KEY_LINES, JSON.stringify(list.length ? list : [LINEA]));
  return getMyLines();
}

/** { enabled, arriveBy: 'HH:MM', walkMin, stopId, slot } */
export function getLeaveNow() {
  try {
    return JSON.parse(localStorage.getItem(KEY_LEAVE) || 'null') || null;
  } catch {
    return null;
  }
}

export function setLeaveNow(cfg) {
  if (!cfg) {
    localStorage.removeItem(KEY_LEAVE);
    return null;
  }
  localStorage.setItem(KEY_LEAVE, JSON.stringify(cfg));
  return cfg;
}

/**
 * Quando uscire: arriveBy − walkMin − etaBus (con ritardo live).
 * @returns {{ shouldLeave: boolean, leaveInMin: number|null, message: string, info: object|null }}
 */
export function computeLeaveNow(liveBuses = []) {
  const cfg = getLeaveNow();
  if (!cfg?.enabled || !cfg.arriveBy || !cfg.stopId) {
    return { shouldLeave: false, leaveInMin: null, message: '', info: null };
  }
  const stop = getStopById(cfg.stopId);
  if (!stop) return { shouldLeave: false, leaveInMin: null, message: 'Fermata non trovata', info: null };

  const info = getStopArrivalInfo(stop, liveBuses);
  const walk = Number(cfg.walkMin) || 8;
  const [ah, am] = String(cfg.arriveBy).split(':').map(Number);
  const now = new Date();
  const arrive = new Date(now);
  arrive.setHours(ah, am, 0, 0);
  if (arrive < now) arrive.setDate(arrive.getDate() + 1);

  const eta =
    info.liveEtaMin != null
      ? info.liveEtaMin
      : info.scheduledInMin != null
        ? Math.max(0, info.scheduledInMin)
        : null;

  if (eta == null) {
    return { shouldLeave: false, leaveInMin: null, message: 'Nessun orario', info };
  }

  // Deve essere alla fermata per prendere il bus: leaveAt = busArrival - walk
  // busArrival ≈ now + eta
  const busAt = new Date(now.getTime() + eta * 60000);
  const leaveAt = new Date(busAt.getTime() - walk * 60000);
  const leaveInMin = Math.round((leaveAt - now) / 60000);

  // Anche vincolo arriveBy: se il bus fa arrivare tardi a destinazione non serve (semplificato: solo fermata)
  if (leaveInMin <= 0 && leaveInMin >= -2) {
    return {
      shouldLeave: true,
      leaveInMin: 0,
      message: `Esci ora · ${LINEA} tra ~${eta} min`,
      info
    };
  }
  if (leaveInMin > 0 && leaveInMin <= 12) {
    return {
      shouldLeave: leaveInMin <= 3,
      leaveInMin,
      message: `Esci tra ${leaveInMin} min · ${LINEA} tra ~${eta} min`,
      info
    };
  }
  return {
    shouldLeave: false,
    leaveInMin,
    message: leaveInMin != null ? `Prossima uscita tra ${leaveInMin} min` : '',
    info
  };
}

export async function loadFavoriteArrivals() {
  const fav = getFavorites();
  const buses = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC).catch(() => []);
  const slots = ['casa', 'lavoro', 'scuola'];
  const rows = [];
  for (const slot of slots) {
    const id = fav[slot];
    if (!id) continue;
    const stop = getStopById(id);
    if (!stop) continue;
    const info = getStopArrivalInfo(stop, buses || []);
    rows.push({ slot, stop, info });
  }
  return { rows, buses: buses || [] };
}

/** Segnalazione affollamento locale (e best-effort rete) */
export function reportCrowding(stopId, level = 'pieno') {
  const report = {
    stopId: String(stopId),
    level,
    linea: LINEA,
    at: Date.now()
  };
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem(KEY_CROWD) || '[]');
  } catch {}
  list = list.filter((r) => Date.now() - r.at < 30 * 60 * 1000);
  list.push(report);
  localStorage.setItem(KEY_CROWD, JSON.stringify(list.slice(-40)));
  // broadcast stesso tab / altri script
  try {
    window.dispatchEvent(new CustomEvent('crowd-report', { detail: report }));
  } catch {}
  return report;
}

export function recentCrowdForStop(stopId, maxAgeMin = 20) {
  try {
    const list = JSON.parse(localStorage.getItem(KEY_CROWD) || '[]');
    const cut = Date.now() - maxAgeMin * 60 * 1000;
    return list.filter((r) => String(r.stopId) === String(stopId) && r.at >= cut);
  } catch {
    return [];
  }
}

/** Avvisi servizio solo linee utente (storage locale / futuro feed) */
export function getServiceAlerts() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY_SERVICE) || '[]');
    const lines = new Set(getMyLines());
    return (all || []).filter((a) => !a.linea || lines.has(String(a.linea)));
  } catch {
    return [];
  }
}

export function addServiceAlert({ linea, type, message }) {
  const a = {
    id: 'a-' + Date.now(),
    linea: linea || LINEA,
    type: type || 'info', // sciopero | deviazione | soppressa | info
    message: message || '',
    at: Date.now()
  };
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem(KEY_SERVICE) || '[]');
  } catch {}
  list.unshift(a);
  localStorage.setItem(KEY_SERVICE, JSON.stringify(list.slice(0, 30)));
  return a;
}

export function slotLabel(slot) {
  if (slot === 'casa') return 'Casa';
  if (slot === 'lavoro') return 'Lavoro';
  if (slot === 'scuola') return 'Scuola';
  return slot;
}
