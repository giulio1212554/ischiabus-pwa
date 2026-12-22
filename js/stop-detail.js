// ============================================================
// IschiaBus – Dettaglio fermata (foto, orari EAV, POI)
// ============================================================

import { haversineKm } from './stops.js';

const ORARI = [
  { n: 'Ischia Porto', k: 'ischia porto', lat: 40.746, lng: 13.938, o: ['04:20','04:50','05:30','05:50','06:30','06:50','07:30','08:00','08:30','09:00','09:15','09:30','10:00','10:30','11:00','11:30','12:05','12:30','13:00','13:30','14:05','14:30','15:00','15:30','16:00','16:30','17:00','17:30','18:00','18:30','19:00','19:30','20:00','20:30','21:00','21:30','22:00','22:30','23:05','00:00'] },
  { n: 'Casamicciola', k: 'casamicciola', lat: 40.749, lng: 13.912, o: ['04:28','04:58','05:40','06:00','06:38','07:00','07:40','08:10','08:40','09:10','09:25','09:40','10:10','10:40','11:10','11:40','12:15','12:40','13:10','13:40','14:15','14:40','15:10','15:40','16:10','16:40','17:10','17:40','18:10','18:40','19:10','19:40','20:10','20:40','21:10','21:40','22:10','22:40','23:15','00:08'] },
  { n: 'Lacco Ameno', k: 'lacco', lat: 40.755, lng: 13.890, o: ['04:31','05:00','05:45','06:05','06:41','07:05','07:45','08:15','08:45','09:15','09:30','09:45','10:15','10:45','11:15','11:45','12:20','12:45','13:15','13:45','14:20','14:45','15:15','15:45','16:15','16:45','17:15','17:45','18:15','18:45','19:15','19:45','20:15','20:45','21:15','21:45','22:15','22:45','23:25','00:10'] },
  { n: 'Forio', k: 'forio', lat: 40.734, lng: 13.858, o: ['04:39','05:08','05:55','06:15','06:51','07:15','07:55','08:25','08:55','09:25','09:40','09:55','10:25','10:55','11:25','11:55','12:30','12:55','13:25','13:55','14:30','14:55','15:25','15:55','16:25','16:55','17:25','17:55','18:25','18:55','19:25','19:55','20:25','20:55','21:25','21:55','22:25','22:55','23:30','00:18'] },
  { n: 'Barano', k: 'barano', lat: 40.720, lng: 13.920, o: ['05:22','05:55','06:45','07:05','07:20','07:40','07:55','08:05','08:45','09:15','09:45','10:15','10:30','10:45','11:15','11:45','12:15','12:45','13:20','13:45','14:15','14:45','15:00','15:25','15:45','16:15','16:45','17:15','17:45','18:15','18:45','19:15','19:45','20:15','20:45','21:15','21:45','22:15','22:45','23:15','23:45','00:10'] }
];

function normalize(name) {
  return (name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function findScheduleForStop(stop) {
  if (!stop) return null;
  const name = normalize(stop.nome || stop.name || '');
  for (const row of ORARI) {
    if (name.includes(row.k) || row.k.includes(name.split(' ')[0])) return row;
  }
  if (name.includes('porto') || name.includes('trieste')) return ORARI[0];
  if (name.includes('casamicciola')) return ORARI[1];
  if (name.includes('lacco')) return ORARI[2];
  if (name.includes('forio')) return ORARI[3];
  if (name.includes('barano')) return ORARI[4];
  // nearest by coords
  if (stop.lat != null) {
    let best = null, minD = Infinity;
    for (const row of ORARI) {
      const d = haversineKm(stop.lat, stop.lng, row.lat, row.lng);
      if (d < minD) { minD = d; best = row; }
    }
    if (best && minD < 3) return best;
  }
  return null;
}

export function nextDepartures(orari, n = 8) {
  if (!orari?.length) return [];
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const parsed = orari.map(t => {
    const [h, m] = String(t).split(':').map(Number);
    return { t, mins: h * 60 + m };
  }).sort((a, b) => a.mins - b.mins);
  const upcoming = parsed.filter(x => x.mins >= mins);
  const list = upcoming.length ? upcoming : parsed;
  return list.slice(0, n).map(x => x.t);
}

/** Foto del luogo per zona (Wikimedia) */
export function heroImageUrl(lat, lng, nome = '') {
  const n = (nome || '').toLowerCase();
  if (lat > 40.74 && lng > 13.92 || /porto|trieste/.test(n))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Ischia%2C_le_Port.jpg/1280px-Ischia%2C_le_Port.jpg';
  if (lat > 40.745 || /casamicciola|lacco/.test(n))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/Porto_di_Casamicciola.jpg/1280px-Porto_di_Casamicciola.jpg';
  if (lng < 13.88 || /forio|citara|panza/.test(n))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/Ischia-Forio.jpg/1280px-Ischia-Forio.jpg';
  if (/aragonese|castello|ischia ponte/.test(n))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Ischia_castello_Aragonese.JPG/1280px-Ischia_castello_Aragonese.JPG';
  return 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Ischia_da_procida.jpg/1280px-Ischia_da_procida.jpg';
}

export function mapsLinks(lat, lng) {
  return {
    maps: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    street: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`
  };
}

export function walkMinutes(distanceM) {
  if (distanceM == null) return null;
  return Math.max(1, Math.round(distanceM / 80));
}

export function walkDirectionsText(distanceM) {
  if (distanceM == null) return 'Attiva la posizione per calcolare la distanza';
  const min = walkMinutes(distanceM);
  if (distanceM < 50) return `Sei alla fermata (${distanceM} m)`;
  return `${distanceM} m · circa ${min} min a piedi`;
}

export function nearbyIdeas(lat, lng, nome = '') {
  const n = (nome || '').toLowerCase();
  if ((lat > 40.735 && lng > 13.93) || /porto|trieste|eroi|mazzella|pilastri/.test(n))
    return ['Passeggiata sul porto e lungomare', 'Aliscafi / traghetti Napoli–Procida', 'Bar e gelaterie in centro'];
  if (lat > 40.745 || /casamicciola|lacco|bagni/.test(n))
    return ['Stabilimenti termali storici', 'Passeggiata a mare verso Lacco', 'Il Fungo di Lacco Ameno'];
  if (lng < 13.875 || /forio|citara|panza|chiaia/.test(n))
    return ['Spiaggia Citara / Giardini Poseidon', 'Centro Forio e Chiesa del Soccorso', 'Tramonto costa ovest'];
  if (/barano|maronti|serrara|fontana/.test(n))
    return ['Spiaggia dei Maronti', 'Sorgeto (acqua calda)', 'Belvedere e sentieri'];
  return ['Esplora i dintorni a piedi', 'Chiedi info in fermata EAV', 'Controlla orari aliscafi se in porto'];
}

export function formatDistanceM(m) {
  if (m == null || Number.isNaN(m)) return '';
  if (m < 1000) return `${Math.round(m)} m da te`;
  return `${(m / 1000).toFixed(1)} km da te`;
}
