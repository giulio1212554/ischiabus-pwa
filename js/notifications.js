// ============================================================
// IschiaBus – Notifiche fermata
// ============================================================

import { STORAGE_KEYS, NOTIFY_DISTANCES } from './config.js';
import { savePushSubscription, disablePushSubscription } from './supabase.js';

let currentSubscription = null;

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
  const thresholdKm = distanceMetri / 1000;
  for (const b of buses) {
    const R = 6371;
    const dLat = (b.lat - stop.lat) * Math.PI / 180;
    const dLon = (b.lng - stop.lng) * Math.PI / 180;
    const a = Math.sin(dLat/2)**2 + Math.cos(stop.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dLon/2)**2;
    const d = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    if (d <= thresholdKm) {
      showLocalNotification(
        'Bus in arrivo',
        `Il bus 198 \u00e8 a circa ${(d*1000).toFixed(0)} m da ${stop.nome}`
      );
      return true;
    }
  }
  return false;
}

export async function subscribePush(codiceAnonimo, fermataId, distanzaMetri, vapidPublicKey) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { ok: false, reason: 'PUSH_NOT_SUPPORTED' };
  }
  if (!vapidPublicKey) {
    return { ok: false, reason: 'NO_VAPID_KEY' };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
      });
    }
    currentSubscription = sub;
    await savePushSubscription(codiceAnonimo, sub.toJSON(), fermataId, distanzaMetri);
    localStorage.setItem(STORAGE_KEYS.PUSH_SUBSCRIPTION, JSON.stringify(sub.toJSON()));
    return { ok: true, subscription: sub };
  } catch (e) {
    console.warn('[notify] subscribe failed', e);
    return { ok: false, reason: e.message };
  }
}

export async function unsubscribePush(codiceAnonimo) {
  try {
    if (currentSubscription) {
      await currentSubscription.unsubscribe();
      currentSubscription = null;
    }
    await disablePushSubscription(codiceAnonimo);
    localStorage.removeItem(STORAGE_KEYS.PUSH_SUBSCRIPTION);
  } catch (e) {
    console.warn('[notify] unsubscribe', e);
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export function getNotifyDistances() {
  return NOTIFY_DISTANCES;
}
