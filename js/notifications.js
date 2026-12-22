// ============================================================
// IschiaBus – Notifiche: tempo per prendere il bus
// ============================================================

import { LINEA, AVG_SPEED_KMH } from './config.js';

const ALERT_KEY = 'ischiabus_alerts_on';
let alertsEnabled = localStorage.getItem(ALERT_KEY) === '1';
let watchTimer = null;
let lastBucket = null;
let lastNotifyAt = 0;

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isAlertsEnabled() {
  return alertsEnabled;
}

export async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    return { ok: false, reason: 'NOT_SUPPORTED' };
  }
  if (Notification.permission === 'granted') return { ok: true };
  if (Notification.permission === 'denied') return { ok: false, reason: 'DENIED' };
  try {
    const result = await Notification.requestPermission();
    return { ok: result === 'granted' };
  } catch (e) {
    return { ok: false, reason: 'ERROR' };
  }
}

export function showLocalNotification(title, body, options = {}) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      icon: '/assets/icon-192.png',
      badge: '/assets/icon-192.png',
      tag: options.tag || 'ischiabus-bus',
      renotify: !!options.renotify,
      ...options
    });
    return true;
  } catch (e) {
    console.warn('[notify]', e);
    return false;
  }
}

export function checkProximity(stop, buses, distanceMetri) {
  if (!alertsEnabled || !stop || !buses?.length) return false;
  const thresholdKm = (distanceMetri || 300) / 1000;
  let minD = Infinity;
  for (const b of buses) {
    if (b.lat == null || b.lng == null) continue;
    const d = haversineKm(stop.lat, stop.lng, b.lat, b.lng);
    if (d < minD) minD = d;
  }
  if (minD > thresholdKm) return false;

  const now = Date.now();
  if (lastNotifyAt && now - lastNotifyAt < 90000) return false;
  lastNotifyAt = now;
  const m = Math.round(minD * 1000);
  showLocalNotification(
    'Bus in arrivo',
    `Il bus ${LINEA} e a circa ${m} m da ${stop.nome || 'fermata'}`,
    { tag: 'proximity' }
  );
  return true;
}

export function evaluateBusAlert({ userLat, userLng, stops, buses }) {
  if (!alertsEnabled) return null;
  if (userLat == null || userLng == null) return null;
  if (!stops?.length) return null;

  let nearestStop = null;
  let stopDistKm = Infinity;
  for (const s of stops) {
    if (s.lat == null || s.lng == null) continue;
    const d = haversineKm(userLat, userLng, s.lat, s.lng);
    if (d < stopDistKm) {
      stopDistKm = d;
      nearestStop = s;
    }
  }
  if (!nearestStop) return null;

  let nearestBus = null;
  let busToStopKm = Infinity;
  if (buses?.length) {
    for (const b of buses) {
      if (b.lat == null || b.lng == null) continue;
      const d = haversineKm(nearestStop.lat, nearestStop.lng, b.lat, b.lng);
      if (d < busToStopKm) {
        busToStopKm = d;
        nearestBus = b;
      }
    }
  }

  const walkMin = Math.max(1, Math.round((stopDistKm * 1000) / 80));
  let busEtaMin = null;
  if (nearestBus) {
    busEtaMin = Math.max(1, Math.round((busToStopKm / (AVG_SPEED_KMH || 18)) * 60));
  }

  let message = null;
  let bucket = null;

  if (busEtaMin != null) {
    if (busEtaMin <= 2) {
      bucket = 'now';
      message = `Bus a ${nearestStop.nome}: circa ${busEtaMin} min. Vai subito (a piedi ~${walkMin} min).`;
    } else if (busEtaMin <= 5) {
      bucket = '5';
      message = `Tra ~${busEtaMin} min il bus e a ${nearestStop.nome}. Parti ora se sei a piedi (~${walkMin} min).`;
    } else if (busEtaMin <= 10) {
      bucket = '10';
      message = `Bus verso ${nearestStop.nome} tra circa ${busEtaMin} min. Cammino stimato ${walkMin} min.`;
    } else if (busEtaMin <= 15) {
      bucket = '15';
      message = `Prossimo bus a ${nearestStop.nome} tra ~${busEtaMin} min.`;
    }
  } else if (stopDistKm * 1000 < 200) {
    bucket = 'nostop';
    message = `Sei vicino a ${nearestStop.nome}. Nessun bus tracciato al momento.`;
  }

  if (!message || !bucket) return { nearestStop, walkMin, busEtaMin, notified: false };

  const now = Date.now();
  if (lastBucket === bucket && now - lastNotifyAt < 120000) {
    return { nearestStop, walkMin, busEtaMin, notified: false };
  }

  const ok = showLocalNotification('IschiaBus · Tempo per il bus', message, {
    tag: `eta-${bucket}`,
    renotify: true
  });
  if (ok) {
    lastBucket = bucket;
    lastNotifyAt = now;
  }
  return { nearestStop, walkMin, busEtaMin, notified: ok, message };
}

export async function enableAlerts() {
  const perm = await requestNotificationPermission();
  if (!perm.ok) {
    // Anche senza permesso browser teniamo lo stato "voluto" se supportato;
    // le Notification non partiranno finche non concede.
    if (perm.reason === 'DENIED') {
      alertsEnabled = false;
      localStorage.setItem(ALERT_KEY, '0');
      return { ok: false, reason: 'DENIED' };
    }
    if (perm.reason === 'NOT_SUPPORTED') {
      // Modalita solo in-app: attiva comunque il flag UI
      alertsEnabled = true;
      localStorage.setItem(ALERT_KEY, '1');
      return { ok: true, reason: 'LOCAL_ONLY' };
    }
    alertsEnabled = false;
    localStorage.setItem(ALERT_KEY, '0');
    return perm;
  }
  alertsEnabled = true;
  localStorage.setItem(ALERT_KEY, '1');
  return { ok: true };
}

export function disableAlerts() {
  alertsEnabled = false;
  localStorage.setItem(ALERT_KEY, '0');
  lastBucket = null;
}

export async function toggleAlerts() {
  if (alertsEnabled) {
    disableAlerts();
    return { ok: true, enabled: false };
  }
  const r = await enableAlerts();
  return { ok: !!r.ok, enabled: alertsEnabled, reason: r.reason };
}

export function startAlertWatch(getContext) {
  if (watchTimer) clearInterval(watchTimer);
  const tick = async () => {
    if (!alertsEnabled) return;
    try {
      const ctx = await getContext();
      if (ctx) evaluateBusAlert(ctx);
    } catch (e) {
      console.warn('[alert-watch]', e);
    }
  };
  tick();
  watchTimer = setInterval(tick, 20000);
}

export function stopAlertWatch() {
  if (watchTimer) clearInterval(watchTimer);
  watchTimer = null;
}
