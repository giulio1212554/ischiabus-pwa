import { haversineKm } from './stops.js';

// Estratto orari teorici EAV linea 198 (GTFS ufficiale)
const ORARI = [{"n":"Capolinea Piazzale Trieste","k":"capolinea piazzale trieste","lat":40.74313,"lng":13.93897,"o":["05:50","07:05","07:45","08:30","09:05","10:00","10:50","11:35","13:05","14:10","15:30","16:30","17:30","18:30","19:30","20:30"]},{"n":"Casamicciola - Piazza Marina","k":"casamicciola piazza marina","lat":40.74936,"lng":13.90586,"o":["06:00","07:00","07:55","08:10","09:10","10:10","11:10","12:15","13:10","14:15","15:40","16:40","17:40","18:40","19:40","20:40"]},{"n":"Lacco Ameno (Piazza Girardi)","k":"lacco ameno piazza girardi","lat":40.75225,"lng":13.89125,"o":["06:05","07:05","08:00","08:45","09:30","10:15","11:15","12:20","13:15","14:24","15:45","16:45","17:45","19:15","20:15"]},{"n":"Forio Porto","k":"forio porto","lat":40.7383,"lng":13.86061,"o":["06:18","07:18","08:28","09:28","09:58","10:58","11:58","12:58","14:34","15:28","16:28","17:28","18:28","19:28","20:28"]},{"n":"Piazza S.Leonardo (Panza)","k":"piazza s leonardo panza","lat":40.70866,"lng":13.87412,"o":["06:26","07:26","08:36","09:34","10:06","11:06","12:06","13:06","14:41","15:36","16:36","17:36","18:36","19:36","20:36"]},{"n":"Cava Grado","k":"cava grado","lat":40.70033,"lng":13.88873,"o":["06:32","07:32","08:42","09:43","10:12","11:12","12:12","13:12","14:12","15:12","16:12","17:12","18:12","19:12","20:12"]},{"n":"Serrara Centro","k":"serrara centro","lat":40.70901,"lng":13.89271,"o":["06:40","07:40","08:50","09:55","10:25","11:25","12:25","13:25","14:55","15:55","16:55","17:55","18:55","19:55","20:55"]},{"n":"Fontana Parcheggio Capol.","k":"fontana parcheggio capol","lat":40.71962,"lng":13.89917,"o":["06:48","07:48","08:58","10:03","10:33","11:33","12:33","13:33","15:03","16:03","17:03","18:03","19:03","20:03"]},{"n":"Barano Municipio","k":"barano municipio","lat":40.7083,"lng":13.91656,"o":["05:20","06:43","07:18","07:53","08:43","09:42","10:43","11:43","12:43","14:13","15:21","16:21","17:21","18:21","19:21","20:43"]},{"n":"Pilastri","k":"pilastri","lat":40.72139,"lng":13.94174,"o":["05:40","06:55","07:40","08:25","09:20","10:10","11:00","12:00","13:30","14:40","15:50","16:50","17:50","18:50","19:50","20:50"]},{"n":"Buonopane Centro","k":"buonopane centro","lat":40.71527,"lng":13.91085,"o":["05:17","06:40","07:15","07:50","08:40","09:39","10:40","11:40","12:40","14:10","15:18","16:18","17:18","18:18","19:18","20:40"]},{"n":"Centro Succhivo","k":"centro succhivo","lat":40.70243,"lng":13.88478,"o":["06:30","07:30","08:40","09:40","10:10","11:10","12:10","13:10","14:13","15:00","16:00","17:00","18:00","19:00","20:00"]}];

function normName(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function findScheduleForStop(stop) {
  if (!stop) return null;
  const nk = normName(stop.nome);
  let best = null, bestScore = 0;
  for (const row of ORARI) {
    const rk = row.k;
    let score = 0;
    if (rk === nk) score = 100;
    else if (rk.includes(nk) || nk.includes(rk)) score = 80;
    else {
      const a = new Set(nk.split(' ').filter(t => t.length > 2));
      const b = new Set(rk.split(' ').filter(t => t.length > 2));
      let inter = 0; a.forEach(t => { if (b.has(t)) inter++; });
      if (inter >= 2) score = 55 + inter * 5;
    }
    if (stop.lat != null) {
      const d = haversineKm(stop.lat, stop.lng, row.lat, row.lng) * 1000;
      if (d < 60) score = Math.max(score, 95);
      else if (d < 180) score = Math.max(score, 70);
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
  const up = parsed.filter(x => x.mins >= mins);
  return (up.length ? up : parsed).slice(0, n).map(x => x.t);
}

export function heroImageUrl(lat, lng, nome = '') {
  const n = (nome || '').toLowerCase();
  if ((lat > 40.735 && lng > 13.93) || /porto|trieste|eroi|mazzella|pilastri|castello|ponte/.test(n))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Ischia%2C_le_Port.jpg/1280px-Ischia%2C_le_Port.jpg';
  if (lat > 40.745 || /casamicciola|lacco|bagni|fungo/.test(n))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/Porto_di_Casamicciola.jpg/1280px-Porto_di_Casamicciola.jpg';
  if (lng < 13.875 || /forio|citara|panza|chiaia|soccorso/.test(n))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/Ischia-Forio.jpg/1280px-Ischia-Forio.jpg';
  if (lat < 40.71 || /angelo|cava|succhivo|serrara|fontana/.test(n))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Ischia_castello_Aragonese.JPG/1280px-Ischia_castello_Aragonese.JPG';
  if (/barano|maronti|buonopane|piedimonte|testaccio/.test(n) || (lng > 13.90 && lat < 40.725))
    return 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Ischia_da_procida.jpg/1280px-Ischia_da_procida.jpg';
  return 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Ischia_da_procida.jpg/1280px-Ischia_da_procida.jpg';
}

export function mapsLinks(lat, lng) {
  return {
    maps: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    street: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`
  };
}

export function nearbyIdeas(lat, lng, nome = '') {
  const n = (nome || '').toLowerCase();
  if ((lat > 40.735 && lng > 13.93) || /porto|trieste|eroi|mazzella|pilastri/.test(n))
    return ['Passeggiata sul porto e lungomare', 'Aliscafi / traghetti Napoli–Procida', 'Bar e gelaterie in centro'];
  if (lat > 40.745 || /casamicciola|lacco|bagni/.test(n))
    return ['Stabilimenti termali storici', 'Passeggiata a mare verso Lacco', 'Il “Fungo” di Lacco Ameno'];
  if (lng < 13.875 || /forio|citara|panza|chiaia/.test(n))
    return ['Spiaggia Citara / Giardini Poseidon', 'Centro Forio e Chiesa del Soccorso', 'Tramonto costa ovest'];
  if (lat < 40.71 || /angelo|cava|succhivo|serrara|fontana/.test(n))
    return ['Sant’Angelo e passeggiata a mare', 'Belvedere verso l’Epomeo', 'Bar e boutique a Sant’Angelo'];
  if (/barano|maronti|buonopane|piedimonte/.test(n) || (lng > 13.90 && lat < 40.725))
    return ['Spiaggia dei Maronti', 'Sorgenti termali Nitrodi', 'Campagna ischitana'];
  return ['Esplora i dintorni a piedi', 'Chiedi indicazioni in zona', 'Controlla orari ritorno 198'];
}

export function formatDistanceM(m) {
  if (m == null || Number.isNaN(m)) return null;
  if (m < 1000) return Math.round(m) + ' m da te';
  return (m / 1000).toFixed(1) + ' km da te';
}
