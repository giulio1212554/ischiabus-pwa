// ============================================================
// IschiaBus – Tracciamento GPS volontario
// ============================================================
// I browser possono sospendere getCurrentPosition in background.
// ============================================================

import {
  LINEA,
  POSITION_UPDATE_MS,
  MAX_TRACK_DURATION_MS,
  STORAGE_KEYS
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

export function on(event, fn) {
  if (listeners[event]) listeners[event].push(fn);
  return () => {
    listeners[event] = listeners[event].filter(f => f !== fn);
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
  const { latitude: lat, longitude: lng, speed, heading, accuracy } = pos.coords;
  try {
    await upsertPosition({
      codice_anonimo: anonId,
      linea: LINEA,
      lat,
      lng,
      velocita: speed != null && speed >= 0 ? Math.round(speed * 3.6) : null,
      heading: heading != null && heading >= 0 ? Math.round(heading) : null,
      accuracy: accuracy != null ? Math.round(accuracy) : null,
      corsa_id: corsaId
    });
    emit('onPosition', { lat, lng });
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
    const corsa = await createCorsa({ codice_anonimo: anonId, linea: LINEA });
    corsaId = corsa?.id || null;
  } catch (e) {
    console.warn('[tracking] createCorsa', e);
    corsaId = null;
  }

  isTracking = true;
  startTime = Date.now();
  localStorage.setItem(STORAGE_KEYS.TRACKING, '1');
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
  }, POSITION_UPDATE_MS);

  autoStopTimer = setTimeout(() => {
    stopTracking(anonId);
  }, MAX_TRACK_DURATION_MS);
}

export async function stopTracking(anonId) {
  if (!isTracking) return;
  isTracking = false;
  localStorage.removeItem(STORAGE_KEYS.TRACKING);

  if (watchId != null) {
    navigator.geolocation.clearWatch(watchId);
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
    if (anonId) await deletePosition(anonId);
  } catch (e) {
    console.warn('[tracking] deletePosition', e);
  }
  try {
    if (corsaId) await endCorsa(corsaId);
  } catch (e) {
    console.warn('[tracking] endCorsa', e);
  }
  corsaId = null;
  startTime = null;
  emit('onStop');
}
