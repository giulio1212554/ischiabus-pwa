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

function emit(event, data) {
  (listeners[event] || []).forEach(fn => {
    try { fn(data); } catch (_) {}
  });
}

export function on(event, fn) {
  if (listeners[event]) listeners[event].push(fn);
}

export function isCurrentlyTracking() {
  return isTracking;
}

export function getElapsedSeconds() {
  if (!startTime) return 0;
  return Math.floor((Date.now() - startTime) / 1000);
}

export async function startTracking(codiceAnonimo) {
  if (isTracking) return;
  if (!navigator.geolocation) {
    emit('onError', { code: 'NO_GEO', message: 'Geolocalizzazione non supportata' });
    return;
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        isTracking = true;
        startTime = Date.now();
        corsaId = await createCorsa(codiceAnonimo, LINEA);

        await sendPosition(codiceAnonimo, pos);
        lastSentAt = Date.now();

        intervalId = setInterval(() => {
          if (!isTracking) return;
          navigator.geolocation.getCurrentPosition(
            (p) => sendPosition(codiceAnonimo, p),
            (err) => emit('onError', { code: 'GEO_ERROR', message: err.message }),
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
          );
        }, POSITION_UPDATE_MS);

        autoStopTimer = setTimeout(() => {
          stopTracking(codiceAnonimo, 'auto');
        }, MAX_TRACK_DURATION_MS);

        try {
          watchId = navigator.geolocation.watchPosition(
            (p) => {
              if (Date.now() - lastSentAt >= POSITION_UPDATE_MS - 1000) {
                sendPosition(codiceAnonimo, p);
                lastSentAt = Date.now();
              }
              emit('onPosition', p.coords);
            },
            () => {},
            { enableHighAccuracy: true, maximumAge: 5000 }
          );
        } catch (_) {}

        emit('onStart', { corsaId });
        resolve();
      } catch (e) {
        isTracking = false;
        emit('onError', { code: 'START_FAIL', message: e.message });
        reject(e);
      }
    }, (err) => {
      emit('onError', {
        code: err.code === 1 ? 'PERMISSION_DENIED' : 'GEO_ERROR',
        message: err.message
      });
      reject(err);
    }, { enableHighAccuracy: true, timeout: 15000 });
  });
}

async function sendPosition(codiceAnonimo, pos) {
  if (!isTracking) return;
  const { latitude, longitude, speed } = pos.coords;

  if (latitude < 40.5 || latitude > 41.0 || longitude < 13.5 || longitude > 14.3) {
    console.warn('[tracking] Coordinate fuori area Ischia, scartate');
    return;
  }

  const velocita = (speed != null && speed >= 0) ? Math.round(speed * 3.6) : 0;

  try {
    await upsertPosition({
      codiceAnonimo,
      linea: LINEA,
      lat: latitude,
      lng: longitude,
      velocita
    });
    emit('onTick', { lat: latitude, lng: longitude, velocita });
  } catch (e) {
    console.warn('[tracking] Invio fallito:', e.message);
  }
}

export async function stopTracking(codiceAnonimo, reason = 'manual') {
  if (!isTracking && !intervalId) return;

  isTracking = false;

  if (intervalId) { clearInterval(intervalId); intervalId = null; }
  if (autoStopTimer) { clearTimeout(autoStopTimer); autoStopTimer = null; }
  if (watchId != null) {
    try { navigator.geolocation.clearWatch(watchId); } catch (_) {}
    watchId = null;
  }

  try { await deletePosition(codiceAnonimo); } catch (_) {}
  try { await endCorsa(corsaId, codiceAnonimo); } catch (_) {}

  corsaId = null;
  startTime = null;
  emit('onStop', { reason });
}
