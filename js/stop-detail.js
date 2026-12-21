// ============================================================
// IschiaBus – Dettaglio fermata (foto, orari EAV, POI)
// ============================================================

import { LINEA } from './config.js';
import { haversineKm } from './stops.js';

let scheduleCache = null;

async function loadSchedules() {
  if (scheduleCache) return scheduleCache;
  try {
    const res = await fetch('/data/orari_198.json', { cache: 'force-cache' });
    if (!res.ok) throw new Error('orari HTTP ' + res.status);
    scheduleCache = await res.json();
  } catch (e) {
    console.warn('[orari]', e.message);
    scheduleCache = [];
  }
  return scheduleCache;
}

function normName(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Trova orari EAV per fermata (match nome o coordinate) */
export async function findScheduleForStop(stop) {
  const list = await loadSchedules();
  if (!list.length || !stop) return null;

  const nk = normName(stop.nome);
  let best = null;
  let bestScore = 0;

  for (const row of list) {
    const rk = row.k || normName(row.n);
    let score = 0;
    if (rk === nk) score = 100;
    else if (rk.includes(nk) || nk.includes(rk)) score = 80;
    else {
      // token overlap
      const a = new Set(nk.split(' ').filter(t => t.length > 2));
      const b = new Set(rk.split(' ').filter(t => t.length > 2));
      let inter = 0;
      a.forEach(t => { if (b.has(t)) inter++; });
      if (inter >= 2) score = 50 + inter * 5;
    }
    // distanza geografica
    if (stop.lat != null && row.lat != null) {
      const d = haversineKm(stop.lat, stop.lng, row.lat, row.lng) * 1000;
      if (d < 40) score = Math.max(score, 90);
      else if (d < 120) score = Math.max(score, 60);
    }
    if (score > bestScore) {
      bestScore = score;
      best = row;
    }
  }
  if (bestScore < 50) return null;
  return best;
}

/** Prossimi N orari rispetto a ora locale */
export function nextDepartures(orari, n = 6) {
  if (!orari?.length) return [];
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const parsed = orari.map(t => {
    const [h, m] = t.split(':').map(Number);
    return { t, mins: h * 60 + m };
  }).sort((a, b) => a.mins - b.mins);

  const upcoming = parsed.filter(x => x.mins >= mins);
  const list = upcoming.length ? upcoming : parsed; // dopo mezzanotte: riparti
  return list.slice(0, n).map(x => x.t);
}

/** Hero image: static map OSM centrata sulla fermata */
export function heroImageUrl(lat, lng) {
  // OpenStreetMap static (no API key)
  return `https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lng}&zoom=17&size=720x320&maptype=mapnik&markers=${lat},${lng},red-pushpin`;
}

/** Link Google Maps / Street View */
export function mapsLinks(lat, lng, nome) {
  const q = encodeURIComponent(nome || `${lat},${lng}`);
  return {
    maps: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    street: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&destination_place_id=&travelmode=walking`
  };
}

/** Suggerimenti zone Ischia */
export function nearbyIdeas(lat, lng, nome = '') {
  const n = (nome || '').toLowerCase();
  const ideas = [];

  // zone grezze
  const porto = lat > 40.735 && lng > 13.93;
  const nord = lat > 40.745;
  const ovest = lng < 13.875;
  const sud = lat < 40.71;
  const barano = lng > 13.90 && lat < 40.725 && lat > 40.70;

  if (porto || /porto|trieste|eroi|mazzella|de luca|pilastri/.test(n)) {
    ideas.push('Passeggiata sul porto e lungomare');
    ideas.push('Aliscafi e traghetti per Napoli / Procida');
    ideas.push('Bar e gelaterie in centro Ischia');
  } else if (nord || /casamicciola|lacco|bagni/.test(n)) {
    ideas.push('Stabilimenti termali storici');
    ideas.push('Passeggiata a mare verso Lacco Ameno');
    ideas.push('Funghi di Lacco (scoglio) a pochi minuti');
  } else if (ovest || /forio|citara|panza|chiaia/.test(n)) {
    ideas.push('Spiaggia di Citara / Giardini Poseidon');
    ideas.push('Centro storico di Forio e Chiesa del Soccorso');
    ideas.push('Tramonto sulla costa ovest');
  } else if (sud || /angelo|cava|succhivo|serrara|fontana/.test(n)) {
    ideas.push('Sant’Angelo e marciapiede a mare');
    ideas.push('Belvedere e sentieri verso Epomeo');
    ideas.push('Bar e boutique a Sant’Angelo');
  } else if (barano || /barano|maronti|buonopane|testaccio|piedimonte/.test(n)) {
    ideas.push('Spiaggia dei Maronti (navetta / scendere a valle)');
    ideas.push('Sorgenti termali Nitrodi');
    ideas.push('Passeggiate nella campagna ischitana');
  } else {
    ideas.push('Chiedi in zona bar/tabacchi per indicazioni locali');
    ideas.push('Esplora botteghe e viste sul golfo');
    ideas.push('Controlla orari ritorno sulla 198');
  }

  return ideas.slice(0, 3);
}

export function formatDistanceM(m) {
  if (m == null || Number.isNaN(m)) return null;
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}
