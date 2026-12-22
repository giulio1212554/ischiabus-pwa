// ============================================================
// IschiaBus – Notifiche fermata
// ============================================================

import { STORAGE_KEYS, NOTIFY_DISTANCES } from './config.js';
import { savePushSubscription, disablePushSubscription } from './supabase.js';

let currentSubscription = null;
let lastNotifiedStop = null;
let lastNotifiedAt = 0;

export async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    return { ok: false, reason: 'NOT_SUPPORTED' };
  }
  if (Notification.permission === 'granted') {
    return { ok: true };
  }
  if (Notification.permission === 'denied') {
    return { ok: false, reason: 'DENIED' };
  }
  const result = await Notification.requestPermission();
  return { ok: result === 'granted' };
}

export function showLocalNotification(title, body, options = {}) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/assets/icon-192.png',
      badge: '/assets/icon-192.png',
      ...options
    });
  } catch (e) {
    console.warn('[notify] local fail', e);
  }
}

export function checkProximity(stop, buses, distanceMetri) {
  if (!stop || !buses || buses.length === 0) return false;
  const thresholdKm = (distanceMetri || 300) / 1000;
  // haversine simple
  const R = 6371;
  let nearest = null;
  let minD = Infinity;
  for (const b of buses) {
    if (b.lat == null || b.lng == null) continue;
    const dLat = (b.lat - stop.lat) * Math.PI / 180;
    const dLon = (b.lng - stop.lng) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(stop.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) *
      Math.sin(dLon / 2) ** 2;
    const d = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (d < minD) {
      minD = d;
      nearest = b;
    }
  }
  if (!nearest || minD > thresholdKm) return false;

  const now = Date.now();
  // evita spam: stesso stop entro 2 minuti
  if (lastNotifiedStop === stop.id && now - lastNotifiedAt < 120000) return false;
  lastNotifiedStop = stop.id;
  lastNotifiedAt = now;

  const m = Math.round(minD * 1000);
  showLocalNotification(
    'Bus in arrivo',
    `Il bus 198 e a circa ${m} m da ${stop.nome || 'fermata'}`
  );
  return true;
}

export async function subscribePush() {
  // placeholder per future web-push
  return null;
}
