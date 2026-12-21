// ============================================================
// IschiaBus – Configurazione
// ============================================================
// Su Vercel puoi impostare le Environment Variables:
//   SUPABASE_URL
//   SUPABASE_ANON_KEY
//
// ATTENZIONE: le env vars di Vercel NON vengono iniettate
// automaticamente nel JS client senza un build step.
//
// Opzioni:
// 1) (Consigliata per ora) Inserisci i valori qui sotto
// 2) Oppure crea un file /env.js generato al deploy che fa:
//      window.__ISCHIABUS_ENV__ = { SUPABASE_URL: '...', SUPABASE_ANON_KEY: '...' }
// ============================================================

const env = (typeof window !== 'undefined' && window.__ISCHIABUS_ENV__) || {};

export const SUPABASE_URL = env.SUPABASE_URL || 'INCOLLA_QUI_PROJECT_URL';
export const SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY || 'INCOLLA_QUI_ANON_KEY';

// Linea attiva
export const LINEA = '198';

// Centro mappa Ischia Porto
export const MAP_CENTER = [40.7425, 13.9475];
export const MAP_ZOOM = 13;

// Intervalli
export const POSITION_UPDATE_MS = 10000;   // 10 secondi
export const BUS_REFRESH_MS = 10000;
export const MAX_TRACK_DURATION_MS = 2 * 60 * 60 * 1000; // 2 ore
export const POSITION_MAX_AGE_SEC = 120;       // posizioni più vecchie di 2 min non mostrate

// Velocità media stimata (km/h) per ETA grezzo
export const AVG_SPEED_KMH = 18;

// Distanze notifica (metri)
export const NOTIFY_DISTANCES = [200, 500, 1000];

// Storage keys
export const STORAGE_KEYS = {
  ANON_ID: 'ischiabus_anon_id',
  CONSENSO: 'ischiabus_consenso',
  PREFERRED_STOP: 'ischiabus_preferred_stop',
  NOTIFY_DISTANCE: 'ischiabus_notify_distance',
  PUSH_SUBSCRIPTION: 'ischiabus_push_sub'
};
