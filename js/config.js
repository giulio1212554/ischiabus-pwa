// ============================================================
// IschiaBus – Configurazione
// ============================================================

const env = (typeof window !== 'undefined' && window.__ISCHIABUS_ENV__) || {};

export const SUPABASE_URL = env.SUPABASE_URL || 'https://ekqrzearxxeptwjjewwu.supabase.co';
export const SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVrcXJ6ZWFyeHhlcHR3ampld3d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc4MjIxMTAsImV4cCI6MjExMzM5ODExMH0.bYLB4ny8ObMMDezdEk3JYORzmL0YK65rQh53mRwKTD4';

export const LINEA = '198';

export const MAP_CENTER = [40.7425, 13.9475];
export const MAP_ZOOM = 13;

// Ping posizione ogni 1 secondo
export const POSITION_UPDATE_MS = 1000;
export const BUS_REFRESH_MS = 1000;
export const MAX_TRACK_DURATION_MS = 2 * 60 * 60 * 1000;
// Bus considerato attivo se aggiornato negli ultimi 60 s
export const POSITION_MAX_AGE_SEC = 60;

export const AVG_SPEED_KMH = 18;
export const NOTIFY_DISTANCES = [200, 500, 1000];

export const STORAGE_KEYS = {
  ANON_ID: 'ischiabus_anon_id',
  CONSENSO: 'ischiabus_consenso',
  PREFERRED_STOP: 'ischiabus_preferred_stop',
  NOTIFY_DISTANCE: 'ischiabus_notify_distance',
  PUSH_SUBSCRIPTION: 'ischiabus_push_sub'
};
