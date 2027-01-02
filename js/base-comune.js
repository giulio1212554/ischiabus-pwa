// ============================================================
// IschiaBus – BASE COMUNE (residente + turista)
//
// 1. Mappa con bus in tempo reale (layer live esistente)
// 2. Fermate e linee (oggi statiche / Supabase; pronto a GTFS)
// 3. Clic fermata → prossimo bus tra X minuti
// 4. Avvisi ritardo o possibile corsa saltata
// ============================================================

import { LINEA, AVG_SPEED_KMH } from './config.js';
import { haversineKm, estimateEtaMinutes, nearestBus } from './stops.js';
import { findScheduleForStop, nextDepartures } from './stop-detail.js';

/** Minuti da ora a orario HH:MM (oggi; se passato → domani) */
export function minutesUntilTime(hhmm) {
  if (!hhmm) return null;
  const [h, m] = String(hhmm).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const now = new Date();
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  let diff = Math.round((target - now) / 60000);
  if (diff < -5) diff += 24 * 60; // corsa di ieri sera → domani
  return diff;
}

/**
 * Info unificata per una fermata (base comune).
 * @returns {{
 *   linea: string,
 *   scheduledNext: string|null,
 *   scheduledInMin: number|null,
 *   liveEtaMin: number|null,
 *   liveDistanceKm: number|null,
 *   status: 'live'|'on_time'|'delay'|'skipped'|'no_data',
 *   delayMin: number|null,
 *   headline: string,
 *   detail: string
 * }}
 */
export function getStopArrivalInfo(stop, liveBuses = []) {
  const linea = LINEA;
  const sched = findScheduleForStop(stop);
  const nextList = nextDepartures(sched?.o, 3);
  const scheduledNext = nextList[0] || null;
  const scheduledInMin = scheduledNext != null ? minutesUntilTime(scheduledNext) : null;

  const near = nearestBus(stop, liveBuses);
  let liveEtaMin = null;
  let liveDistanceKm = null;
  if (near && near.distanceKm != null) {
    liveDistanceKm = near.distanceKm;
    liveEtaMin =
      typeof estimateEtaMinutes === 'function'
        ? estimateEtaMinutes(near.distanceKm)
        : Math.max(1, Math.round((near.distanceKm / (AVG_SPEED_KMH || 18)) * 60));
  }

  let status = 'no_data';
  let delayMin = null;
  let headline = 'Nessun orario disponibile';
  let detail = `Linea ${linea}`;

  if (liveEtaMin != null && scheduledInMin != null) {
    delayMin = liveEtaMin - scheduledInMin;
    if (delayMin >= 5) {
      status = 'delay';
      headline = `Prossimo bus tra ~${liveEtaMin} min`;
      detail = `In ritardo di ~${delayMin} min rispetto all’orario ${scheduledNext}`;
    } else if (delayMin <= -8 && scheduledInMin <= 12) {
      // live molto prima o bus non allineato: possibile corsa già passata / saltata teorica
      status = 'live';
      headline = `Bus live a ~${liveEtaMin} min`;
      detail = `Orario teorico ${scheduledNext} (tra ${scheduledInMin} min)`;
    } else {
      status = 'on_time';
      headline = `Prossimo bus tra ~${Math.min(liveEtaMin, Math.max(0, scheduledInMin))} min`;
      detail = `Live ~${liveEtaMin} min · orario ${scheduledNext}`;
    }
  } else if (liveEtaMin != null) {
    status = 'live';
    headline = `Prossimo bus tra ~${liveEtaMin} min`;
    detail =
      liveDistanceKm != null
        ? `Bus live a ${(liveDistanceKm).toFixed(1)} km · linea ${linea}`
        : `Posizione live · linea ${linea}`;
  } else if (scheduledInMin != null) {
    // Nessun live: se l’orario è appena passato senza bus → possibile saltata
    if (scheduledInMin <= 0 && scheduledInMin >= -8) {
      status = 'skipped';
      headline = `Orario ${scheduledNext} senza bus live`;
      detail = 'Possibile ritardo o corsa non tracciata / saltata';
    } else if (scheduledInMin < -8) {
      const next2 = nextList[1];
      const m2 = next2 != null ? minutesUntilTime(next2) : null;
      status = m2 != null ? 'on_time' : 'no_data';
      headline = m2 != null ? `Prossimo bus tra ~${m2} min` : 'Consulta orari';
      detail = m2 != null ? `Orario teorico ${next2}` : `Linea ${linea}`;
    } else {
      status = 'on_time';
      headline = `Prossimo bus tra ~${scheduledInMin} min`;
      detail = `Orario teorico ${scheduledNext} · linea ${linea}`;
    }
  }

  return {
    linea,
    scheduledNext,
    scheduledInMin,
    liveEtaMin,
    liveDistanceKm,
    status,
    delayMin,
    headline,
    detail,
    nextTimes: nextList
  };
}

/** Testo corto per badge UI */
export function statusBadge(status) {
  switch (status) {
    case 'delay':
      return { label: 'Ritardo', className: 'badge-delay' };
    case 'skipped':
      return { label: 'Verifica corsa', className: 'badge-skip' };
    case 'live':
      return { label: 'Live', className: 'badge-live' };
    case 'on_time':
      return { label: 'In orario', className: 'badge-ok' };
    default:
      return { label: 'Info', className: 'badge-muted' };
  }
}

/**
 * Valuta avviso ritardo / saltata per notifiche (base comune).
 * Ritorna payload se va notificato, altrimenti null.
 */
export function evaluateServiceAlert({ stop, liveBuses, userLat, userLng }) {
  if (!stop) return null;
  const info = getStopArrivalInfo(stop, liveBuses || []);
  if (info.status === 'delay' && info.delayMin >= 7) {
    return {
      title: `Ritardo linea ${info.linea}`,
      body: `${stop.nome || 'Fermata'}: ~${info.delayMin} min di ritardo. ${info.headline}`,
      tag: `delay-${stop.id}`
    };
  }
  if (info.status === 'skipped') {
    return {
      title: `Corsa da verificare · ${info.linea}`,
      body: `${stop.nome || 'Fermata'}: orario ${info.scheduledNext} senza bus in tracciamento.`,
      tag: `skip-${stop.id}-${info.scheduledNext}`
    };
  }
  return null;
}
