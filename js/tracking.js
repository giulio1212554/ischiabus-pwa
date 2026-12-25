// ============================================================
// IschiaBus – Tracciamento GPS volontario
// Snap funzionale sulla linea 198, poi invio a Supabase ogni 1s
// ============================================================

import {
  LINEA,
  POSITION_UPDATE_MS,
  MAX_TRACK_DURATION_MS
} from './config.js';
import { upsertPosition, deletePosition, createCorsa, endCorsa } from './supabase.js';
import { getStops } from './stops.js';
import { buildRoutePolyline, snapToRoute } from './route-snap.js';

let isTracking = false;
let watchId = null;
let intervalId = null;
let autoStopTimer = null;
let startTime = null;
let corsaId = null;
let lastSentAt = 0;
let routePolylineCache = [];

const listeners = {
  onStart: [],
  onStop: [],
  onTick: [],
  onError: [],
  onPosition: []
};

const TRACK_KEY = 'ischiabus_tracking';
const RAW_TRAIL_KEY = 'ischiabus_raw_trail';
const RAW_TRAIL_MAX = 8000;

function getRoute() {
  if (routePolylineCache.length >= 2) return routePolylineCache;
  try {
    routePolylineCache = buildRoutePolyline(getStops() || []);
  } catch (_) {
    routePolylineCache = [];
  }
  return routePolylineCache;
}

function appendRawTrail(lat, lng, speed, snapped) {
  try {
    let trail = [];
    try { trail = JSON.parse(localStorage.getItem(RAW_TRAIL_KEY) || '[]'); } catch (_) { trail = []; }
    if (!Array.isArray(trail)) trail = [];
    trail.push({
      lat,
      lng,
      speed: speed != null && speed >= 0 ? speed : null,
      t: Date.now(),
      snapLat: snapped?.snapped ? snapped.lat : null,
      snapLng: snapped?.snapped ? snapped.lng : null,
      offRouteM: snapped?.distanceM ?? null
    });
    if (trail.length > RAW_TRAIL_MAX) trail = trail.slice(-RAW_TRAIL_MAX);
    localStorage.setItem(RAW_TRAIL_KEY, JSON.stringify(trail));
  } catch (_) {}
}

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
  if (!pos?.coords) return;
  const now = Date.now();
  if (now - lastSentAt < POSITION_UPDATE_MS) return;
  lastSentAt = now;

  const rawLat = pos.coords.latitude;
  const rawLng = pos.coords.longitude;
  const speed = pos.coords.speed;
  if (rawLat == null || rawLng == null || Number.isNaN(rawLat) || Number.isNaN(rawLng)) return;

  let lat = rawLat;
  let lng = rawLng;
  let snapped = { snapped: false, distanceM: 0 };

  try {
    const route = getRoute();
    snapped = snapToRoute(rawLat, rawLng, route, { maxSnapM: 300 });
    if (snapped.snapped) {
      lat = snapped.lat;
      lng = snapped.lng;
    }
  } catch (e) {
    console.warn('[tracking] snap', e);
  }

  appendRawTrail(rawLat, rawLng, speed, snapped);

  try {
    await upsertPosition({
      codiceAnonimo: anonId,
      linea: LINEA,
      lat,
      lng,
      velocita: speed != null && speed >= 0 ? Math.round(speed * 3.6) : 0
    });
    emit('onPosition', {
      lat,
      lng,
      raw: { lat: rawLat, lng: rawLng },
      snapped: !!snapped.snapped,
      offRouteM: snapped.distanceM
    });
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
    routePolylineCache = buildRoutePolyline(getStops() || []);
  } catch (_) {
    routePolylineCache = [];
  }

  try {
    corsaId = await createCorsa(anonId, LINEA);
  } catch (e) {
    console.warn('[tracking] createCorsa', e);
    corsaId = null;
  }

  isTracking = true;
  startTime = Date.now();
  lastSentAt = 0;
  try { localStorage.setItem(TRACK_KEY, '1'); } catch (_) {}
  emit('onStart');

  const geoOpts = {
    enableHighAccuracy: true,
    maximumAge: 0,
    timeout: 15000
  };

  watchId = navigator.geolocation.watchPosition(
    (pos) => { sendPosition(pos, anonId); },
    (err) => emit('onError', err),
    geoOpts
  );

  intervalId = setInterval(() => {
    emit('onTick', getElapsedSeconds());
    navigator.geolocation.getCurrentPosition(
      (pos) => { sendPosition(pos, anonId); },
      () => {},
      geoOpts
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
