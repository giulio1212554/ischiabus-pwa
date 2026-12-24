// ============================================================
// IschiaBus – Tracciamento GPS volontario (allineato a supabase.js)
// Invia e salva GPS GREZZO; lo snap è solo in visualizzazione.
// ============================================================

import {
  LINEA,
  POSITION_UPDATE_MS,
  MAX_TRACK_DURATION_MS
} from './config.js';
import { upsertPosition, deletePosition, createCorsa, endCorsa } from './supabase.js';

let isTracking = false;
let watchId = null;
let intervalId = null;
let autoStopTimer = null;
let startTime = null;
let corsaId = null;
let lastSentAt = 0;

const listeners = {
  onStart: [],
  onStop: [],
  onTick: [],
  onError: [],
  onPosition: []
};

const TRACK_KEY = 'ischiabus_tracking';
const RAW_TRAIL_KEY = 'ischiabus_raw_trail';
const RAW_TRAIL_MAX = 8000; // punti grezzi per sessione / demo

function appendRawTrail(lat, lng, speed) {
  try {
    let trail = [];
    try { trail = JSON.parse(localStorage.getItem(RAW_TRAIL_KEY) || '[]'); } catch (_) { trail = []; }
    if (!Array.isArray(trail)) trail = [];
    trail.push({
      lat,
      lng,
      speed: speed != null && speed >= 0 ? speed : null,
      t: Date.now()
    });
    if (trail.length > RAW_TRAIL_MAX) trail = trail.slice(-RAW_TRAIL_MAX);
    localStorage.setItem(RAW_TRAIL_KEY, JSON.stringify(trail));
  } catch (_) {}
}

/** Traccia GPS grezza salvata (per riproduzione / snap offline) */
export function getRawTrail() {
  try {
    const trail = JSON.parse(localStorage.getItem(RAW_TRAIL_KEY) || '[]');
    return Array.isArray(trail) ? trail : [];
  } catch (_) {
    return [];
  }
}

export function clearRawTrail() {
  try { localStorage.removeItem(RAW_TRAIL_KEY); } catch (_) {}
}

export function on(event, fn) {
  if (listeners[event]) listeners[event].push(fn);
  return () => {
    listeners[event] = (listeners[event] || []).filter(f => f !== fn);
  };
}

function emit(event, payload) {
  (listeners[event] || []).forEach(fn => {
    try { fn(payload); } catch (e) { console.warn(e); }
  });
}

export function isCurrentlyTracking() {
  return isTracking;
}

export function getElapsedSeconds() {
  if (!startTime) return 0;
  return Math.floor((Date.now() - startTime) / 1000);
}

async function sendPosition(pos, anonId) {
  const now = Date.now();
  if (now - lastSentAt < POSITION_UPDATE_MS - 500) return;
  lastSentAt = now;
  const { latitude: lat, longitude: lng, speed } = pos.coords;
  // Sempre grezzo: lo snap si applica solo in visualizzazione / riproduzione
  appendRawTrail(lat, lng, speed);
  try {
    await upsertPosition({
      codiceAnonimo: anonId,
      linea: LINEA,
      lat,
      lng,
      velocita: speed != null && speed >= 0 ? Math.round(speed * 3.6) : 0
    });
    emit('onPosition', { lat, lng, raw: true });
  } catch (e) {
    console.warn('[tracking] upsert', e);
    emit('onError', e);
  }
}

export async function startTracking(anonId) {
  if (isTracking) return;
  if (!navigator.geolocation) {
    throw new Error('Geolocalizzazione non supportata');
  }

  try {
    corsaId = await createCorsa(anonId, LINEA);
  } catch (e) {
    console.warn('[tracking] createCorsa', e);
    corsaId = null;
  }

  isTracking = true;
  startTime = Date.now();
  try { localStorage.setItem(TRACK_KEY, '1'); } catch (_) {}
  emit('onStart');

  watchId = navigator.geolocation.watchPosition(
    (pos) => sendPosition(pos, anonId),
    (err) => emit('onError', err),
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
  );

  intervalId = setInterval(() => {
    emit('onTick', getElapsedSeconds());
    navigator.geolocation.getCurrentPosition(
      (pos) => sendPosition(pos, anonId),
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  }, 1000);

  autoStopTimer = setTimeout(async () => {
    try { await stopTracking(anonId); } catch (_) {}
  }, MAX_TRACK_DURATION_MS);
}

export async function stopTracking(anonId) {
  if (!isTracking) return;
  isTracking = false;
  try { localStorage.removeItem(TRACK_KEY); } catch (_) {}

  if (watchId != null) {
    try { navigator.geolocation.clearWatch(watchId); } catch (_) {}
    watchId = null;
  }
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  if (autoStopTimer) {
    clearTimeout(autoStopTimer);
    autoStopTimer = null;
  }

  try {
    await endCorsa(corsaId, anonId);
  } catch (e) {
    console.warn('[tracking] endCorsa', e);
  }
  try {
    await deletePosition(anonId);
  } catch (e) {
    console.warn('[tracking] deletePosition', e);
  }

  corsaId = null;
  startTime = null;
  lastSentAt = 0;
  emit('onStop');
}
