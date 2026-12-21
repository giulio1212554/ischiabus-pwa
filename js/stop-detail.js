// ============================================================
// IschiaBus – Dettaglio fermata (foto luogo, orari EAV, POI)
// ============================================================

import { haversineKm } from './stops.js';

const ORARI = [
  {"n":"Barano Municipio","k":"barano municipio","lat":40.7083,"lng":13.91656,"o":["00:05","05:20","06:43","07:18","07:53","08:43","09:42","10:43","11:43","12:43"]},
  {"n":"Buonopane Centro","k":"buonopane centro","lat":40.71527,"lng":13.91085,"o":["00:02","05:17","06:40","07:15","07:50","08:40","09:39","10:40","11:40","12:40"]},
  {"n":"Capolinea Piazzale Trieste","k":"capolinea piazzale trieste","lat":40.74313,"lng":13.93897,"o":["00:00","04:20","05:50","07:05","07:45","08:30","09:05","10:00","10:50","11:35"]},
  {"n":"Casamicciola - Ancora","k":"casamicciola ancora","lat":40.7492,"lng":13.91086,"o":["00:07","04:57","05:58","06:58","07:53","08:08","09:08","10:08","11:08","12:13"]},
  {"n":"Casamicciola - Madonnina","k":"casamicciola madonnina","lat":40.75029,"lng":13.91931,"o":["00:05","04:55","05:56","06:56","07:51","08:06","09:06","10:06","11:06","12:11"]},
  {"n":"Casamicciola - Piazza Marina","k":"casamicciola piazza marina","lat":40.74936,"lng":13.90586,"o":["00:08","04:58","06:00","07:00","07:55","08:10","09:10","10:10","11:10","12:15"]},
  {"n":"Cava Grado","k":"cava grado","lat":40.70033,"lng":13.88873,"o":["00:35","05:25","06:32","07:32","08:42","09:43","10:12","11:12","12:12","13:12"]},
  {"n":"Centro Succhivo","k":"centro succhivo","lat":40.70243,"lng":13.88478,"o":["00:31","05:21","06:30","07:30","08:40","09:40","10:10","11:10","12:10","13:10"]},
  {"n":"Fontana Parcheggio Capol.","k":"fontana parcheggio capol","lat":40.71962,"lng":13.89917,"o":["00:55","05:45","06:50","07:15","07:50","09:00","10:04","11:00","12:00","13:09"]},
  {"n":"Forio Porto","k":"forio porto","lat":40.7383,"lng":13.86061,"o":["00:19","05:09","06:15","07:15","08:10","08:55","09:40","10:25","11:25","12:30"]},
  {"n":"Incrocio per Maronti","k":"incrocio per maronti","lat":40.70836,"lng":13.92041,"o":["00:07","05:22","06:45","07:20","07:55","08:45","09:44","10:45","11:45","12:45"]},
  {"n":"Lacco Ameno (Piazza Girardi)","k":"lacco ameno piazza girardi","lat":40.75225,"lng":13.89125,"o":["06:05","07:05","08:00","08:45","09:30","10:15","11:15","12:20"]},
  {"n":"Panza - Farmacia","k":"panza farmacia","lat":40.728,"lng":13.858,"o":["06:20","07:20","08:15","09:00","09:45","10:30","11:30","12:35"]},
  {"n":"Pilastri","k":"pilastri","lat":40.72139,"lng":13.94174,"o":["05:40","06:55","07:40","08:25","09:20","10:10","11:00","12:00"]},
  {"n":"Serrara Centro","k":"serrara centro","lat":40.70901,"lng":13.89271,"o":["06:40","07:40","08:50","09:55","10:25","11:25","12:25","13:25"]}
];

function normName(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findScheduleForStop(stop) {
  if (!ORARI?.length || !stop) return null;
  const nk = normName(stop.nome);
  let best = null;
  let bestScore = 0;
  for (const row of ORARI) {
    const rk = row.k || normName(row.n);
    let score = 0;
    if (rk === nk) score = 100;
    else if (rk.includes(nk) || nk.includes(rk)) score = 80;
    else {
      const a = new Set(nk.split(' ').filter(t => t.length > 2));
      const b = new Set(rk.split(' ').filter(t => t.length > 2));
      let inter = 0;
      a.forEach(t => { if (b.has(t)) inter++; });
      if (inter >= 2) score = 50 + inter * 5;
    }
    if (stop.lat != null && row.lat != null) {
      const d = haversineKm(stop.lat, stop.lng, row.lat, row.lng) * 1000;
      if (d < 50) score = Math.max(score, 95);
      else if (d < 150) score = Math.max(score, 70);
    }
    if (score > bestScore) { bestScore = score; best = row; }
  }
  return bestScore >= 50 ? best : null;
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

/** Foto del luogo (non mappa) in base alla zona */
export function heroImageUrl(lat, lng, nome = '') {
  const n = (nome || '').toLowerCase();
  if ((lat > 40.735 && lng > 13.93) || /porto|trieste|eroi|mazzella|pilastri|castello|ponte/.test(n)) {
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Ischia%2C_le_Port.jpg/1280px-Ischia%2C_le_Port.jpg';
  }
  if (lat > 40.745 || /casamicciola|lacco|bagni|fungo/.test(n)) {
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/Porto_di_Casamicciola.jpg/1280px-Porto_di_Casamicciola.jpg';
  }
  if (lng < 13.875 || /forio|citara|panza|chiaia|soccorso/.test(n)) {
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/Ischia-Forio.jpg/1280px-Ischia-Forio.jpg';
  }
  if (lat < 40.71 || /angelo|cava|succhivo|serrara|fontana/.test(n)) {
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Ischia_castello_Aragonese.JPG/1280px-Ischia_castello_Aragonese.JPG';
  }
  if (/barano|maronti|buonopane|piedimonte|testaccio/.test(n) || (lng > 13.90 && lat < 40.725)) {
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Ischia_da_procida.jpg/1280px-Ischia_da_procida.jpg';
  }
  return 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Ischia_da_procida.jpg/1280px-Ischia_da_procida.jpg';
}

export function walkMinutes(distanceM) {
  if (distanceM == null || Number.isNaN(distanceM) || distanceM < 0) return null;
  const min = Math.round((distanceM / 1000) / 4.5 * 60);
  return Math.max(1, min);
}

export function walkDirectionsText(distanceM) {
  const dist = formatDistanceM(distanceM);
  const mins = walkMinutes(distanceM);
  if (!dist || mins == null) {
    return {
      summary: 'Attiva la posizione per le indicazioni',
      detail: 'Consenti il GPS per calcolare distanza e percorso a piedi verso la fermata.'
    };
  }
  return {
    summary: `${dist.replace(' da te', '')} · circa ${mins} min a piedi`,
    detail: mins <= 8
      ? 'Sei molto vicino: segui la strada principale verso la fermata evidenziata sulla mappa.'
      : mins <= 25
        ? 'Percorso pedonale: vai verso la fermata mostrata sulla mappa.'
        : 'Distanza media/lunga a piedi. Considera di prendere la 198 da una fermata più vicina.'
  };
}

export function nearbyIdeas(lat, lng, nome = '') {
  const n = (nome || '').toLowerCase();
  if ((lat > 40.735 && lng > 13.93) || /porto|trieste|eroi|mazzella|pilastri/.test(n)) {
    return ['Passeggiata sul porto e lungomare', 'Aliscafi / traghetti Napoli–Procida', 'Bar e gelaterie in centro Ischia'];
  }
  if (lat > 40.745 || /casamicciola|lacco|bagni/.test(n)) {
    return ['Stabilimenti termali storici', 'Passeggiata a mare verso Lacco', 'Il “Fungo” di Lacco Ameno'];
  }
  if (lng < 13.875 || /forio|citara|panza|chiaia/.test(n)) {
    return ['Spiaggia Citara / Giardini Poseidon', 'Centro Forio e Chiesa del Soccorso', 'Tramonto sulla costa ovest'];
  }
  if (lat < 40.71 || /angelo|cava|succhivo|serrara|fontana/.test(n)) {
    return ['Sant’Angelo e passeggiata a mare', 'Belvedere verso l’Epomeo', 'Bar e boutique a Sant’Angelo'];
  }
  if (/barano|maronti|buonopane|piedimonte|testaccio/.test(n) || (lng > 13.90 && lat < 40.725)) {
    return ['Spiaggia dei Maronti', 'Sorgenti termali Nitrodi', 'Campagna ischitana e belvedere'];
  }
  return ['Esplora i dintorni a piedi', 'Chiedi indicazioni in zona', 'Controlla gli orari di ritorno 198'];
}

export function formatDistanceM(m) {
  if (m == null || Number.isNaN(m)) return null;
  if (m < 1000) return Math.round(m) + ' m da te';
  return (m / 1000).toFixed(1) + ' km da te';
}
