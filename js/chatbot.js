// ============================================================
// Felix – Agente mobilità Linea 198 (Ischia)
// Knowledge + tool locali (fermate, GPS app, orari)
// ============================================================

import { LINEA } from './config.js';

// --- Knowledge statica (validità 2026) ---
const TARIFFE = {
  singola: '€ 1,70',
  orario100: '€ 2,10',
  bordo: '€ 2,20',
  giornaliero: '€ 5,10',
  treGiorni: '€ 11,00',
  settimanale: '€ 14,50',
  mensile: '€ 33,60',
  annuale: '€ 235,20',
  fedeleSingola: '€ 1,20',
  fedele100: '€ 1,50'
};

const BAR_CALISE = [
  {
    id: 'calise-casamicciola',
    nome: 'Bar Calise – Casamicciola',
    indirizzo: 'Piazza Marina 24-26, Casamicciola Terme',
    orari: 'Tutti i giorni 07:00–20:00 (anche festivi)',
    fermataHint: ['casamicciola', 'piazza marina', 'marina'],
    walkMin: 1,
    walkM: 59
  },
  {
    id: 'calise-eroi',
    nome: 'Bar Calise – Piazza degli Eroi',
    indirizzo: 'Via Antonio Sogliuzzo 69, Ischia',
    orari: 'Lun–ven 07:00–21:00, sab–dom 07:00–23:00',
    fermataHint: ['eroi', 'de luca', 'sogliuzzo', 'piazza degli eroi'],
    walkMin: 2,
    walkM: 150
  },
  {
    id: 'calise-porto',
    nome: 'Bar Calise – Porto',
    indirizzo: 'Via Iasolino 19, Ischia Porto',
    orari: 'Tutti i giorni 05:30–21:30',
    fermataHint: ['porto', 'piazzale trieste', 'trieste', 'iasolino'],
    walkMin: 3,
    walkM: 200
  }
];

const LINE_NOTES = {
  '198': 'Linea 198 (ex CS) – Circolare Sinistra, senso antiorario: Ischia Porto → Casamicciola → Lacco Ameno → Forio → Panza → Cava Grado → Serrara → Fontana → Barano → Piazza degli Eroi → Ischia Porto. Giro completo ~90 min.',
  '197': 'Linea 197 (ex CD) – Circolare Destra, senso orario (spesso più rapida nel verso opposto alla 198).',
  '171': 'Linea 171 (ex 1) – Ischia Porto – Casamicciola – Lacco Ameno – Forio – Cava Grado (S. Angelo).'
};

const FAQ = [
  {
    keywords: ['ciao', 'salve', 'hey', 'buongiorno', 'buonasera'],
    answer: 'Ciao! Sono Felix, l’assistente mobilità di IschiaBus sulla Linea 198 (ex CS). Dimmi da dove parti e dove vuoi andare, oppure chiedi orari, tariffe o il bus in tempo reale.'
  },
  {
    keywords: ['tariffa', 'tariffe', 'biglietto', 'costa', 'prezzo', 'quanto costa'],
    answer: () =>
      `Tariffe EAV Ischia (dal 01/06/2026):
• Corsa singola: ${TARIFFE.singola}
• Orario 100 min: ${TARIFFE.orario100}
• A bordo: ${TARIFFE.bordo}
• Giornaliero: ${TARIFFE.giornaliero} · 3 giorni: ${TARIFFE.treGiorni} · Settimanale: ${TARIFFE.settimanale}
• Residenti Card Fedeltà: singola ${TARIFFE.fedeleSingola} / 100 min ${TARIFFE.fedele100}`
  },
  {
    keywords: ['198', 'circolare sinistra', 'ex cs', 'senso antiorario'],
    answer: LINE_NOTES['198'] + ' Frequenza indicativa ogni 20–35 min (lun–sab). Prima partenza da Piazzale Trieste ~04:20, ultima ~00:00 (orario invernale).'
  },
  {
    keywords: ['197', 'circolare destra', 'ex cd'],
    answer: LINE_NOTES['197']
  },
  {
    keywords: ['privacy', 'anonim', 'dati', 'tracci'],
    answer: 'Il tracciamento GPS in app è anonimo, solo mentre sei a bordo (o alla fermata per attivarlo), e scade automaticamente. Serve ad aiutare chi aspetta il bus. La mappa resta usabile senza account.'
  },
  {
    keywords: ['notific', 'campanella', 'avvis'],
    answer: 'Tocca la campanella in alto per gli avvisi sul tempo per prendere il bus rispetto alla tua posizione. Serve il permesso notifiche del browser.'
  },
  {
    keywords: ['grazie', 'perfetto', 'ok grazie'],
    answer: 'Prego! Se ti serve un altro percorso o le partenze live, chiedi pure.'
  }
];

// --- Tool locali ---

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function toolFindStopsAndPoi(query) {
  const q = (query || '').toLowerCase().trim();
  const results = [];

  // Bar Calise disambiguation
  if (q.includes('calise') || q.includes('bar calise')) {
    for (const b of BAR_CALISE) {
      results.push({
        type: 'poi',
        id: b.id,
        name: b.nome,
        address: b.indirizzo,
        hours: b.orari,
        walkMin: b.walkMin,
        walkM: b.walkM,
        stopHints: b.fermataHint
      });
    }
  }

  try {
    const { searchStops, getStops } = await import('./stops.js');
    let stops = searchStops(q);
    if (!stops.length && q) {
      const all = getStops() || [];
      stops = all.filter(s => (s.nome || '').toLowerCase().includes(q)).slice(0, 8);
    }
    for (const s of stops.slice(0, 8)) {
      results.push({
        type: 'stop',
        id: s.id,
        name: s.nome,
        lat: s.lat,
        lng: s.lng
      });
    }
  } catch (_) {}

  return results;
}

async function toolLiveBuses(line = '198') {
  try {
    const { fetchPosizioniBus } = await import('./supabase.js');
    const { POSITION_MAX_AGE_SEC, LINEA: L } = await import('./config.js');
    const positions = await fetchPosizioniBus(line || L || LINEA, POSITION_MAX_AGE_SEC);
    if (!positions?.length) return { available: false, vehicles: [] };
    return {
      available: true,
      source: 'gps_live',
      vehicles: positions.map(p => ({
        lat: p.lat,
        lng: p.lng,
        updated_at: p.updated_at || p.ts
      }))
    };
  } catch (_) {
    return { available: false, vehicles: [] };
  }
}

async function toolNextDepartures(stopNameOrId) {
  try {
    const { findScheduleForStop, nextDepartures } = await import('./stop-detail.js');
    const { getStopById, searchStops, getStops } = await import('./stops.js');
    let stop = null;
    if (stopNameOrId && getStopById) {
      stop = getStopById(stopNameOrId);
    }
    if (!stop) {
      const list = searchStops(String(stopNameOrId || '')) || [];
      stop = list[0] || null;
    }
    if (!stop) {
      const all = getStops() || [];
      const q = String(stopNameOrId || '').toLowerCase();
      stop = all.find(s => (s.nome || '').toLowerCase().includes(q)) || null;
    }
    if (!stop) return { available: false, times: [] };
    const sched = findScheduleForStop(stop);
    if (!sched?.o?.length) return { available: false, stop: stop.nome, times: [] };
    const next = nextDepartures(sched.o, 6);
    return { available: true, stop: stop.nome, times: next, source: 'orario_programmato' };
  } catch (_) {
    return { available: false, times: [] };
  }
}

function matchStopName(stops, hints) {
  if (!stops?.length) return null;
  const lowerHints = hints.map(h => h.toLowerCase());
  for (const s of stops) {
    const n = (s.nome || '').toLowerCase();
    if (lowerHints.some(h => n.includes(h))) return s;
  }
  return stops[0] || null;
}

async function toolNearbyTips(stopName) {
  const tips = [];
  const q = (stopName || '').toLowerCase();
  if (q.includes('casamicciola') || q.includes('marina')) {
    tips.push('Bar Calise Casamicciola a ~1 min a piedi (Piazza Marina). Lungomare e spiaggia del Bagnitiello nelle vicinanze.');
  } else if (q.includes('eroi') || q.includes('de luca')) {
    tips.push('Bar Calise Piazza degli Eroi (~2 min). Zona pineta e centro di Ischia.');
  } else if (q.includes('porto') || q.includes('trieste')) {
    tips.push('Capolinea e aliscafi. Bar Calise Porto in Via Iasolino. Castello Aragonese raggiungibile con la 177.');
  } else if (q.includes('forio')) {
    tips.push('Centro di Forio, Chiesa del Soccorso e Spiaggia della Chiaia nelle vicinanze.');
  } else if (q.includes('lacco')) {
    tips.push('Scoglio del Fungo e zona termale Negombo (San Montano).');
  } else if (q.includes('angelo') || q.includes('cava grado') || q.includes('succhivo')) {
    tips.push('Borgo pedonale di Sant’Angelo; baie e mare nelle immediate vicinanze.');
  } else {
    tips.push('Controlla sul display del bus destinazione e numero linea prima di salire. Bus con pedana dove indicato negli orari EAV.');
  }
  return tips;
}

// --- Agent reasoning ---

function detectIntent(msg) {
  const q = msg.toLowerCase();
  if (/come (arrivo|arrivo|raggiungo|vado)|da .+ a |percorso|portami|arrivare/.test(q) || (q.includes('da ') && q.includes(' a '))) {
    return 'route';
  }
  if (q.includes('calise')) return 'calise';
  if (/orari|partenz|prossima|quando parte|prossime/.test(q)) return 'departures';
  if (/dove (è|e) il bus|posizione|live|tempo reale|dov.?è il bus/.test(q)) return 'live';
  if (/tariff|bigliett|costa|prezzo/.test(q)) return 'fares';
  return 'general';
}

function extractPlaces(msg) {
  const q = msg.toLowerCase();
  // "da X a Y" / "da X col pullman"
  let origin = null;
  let dest = null;
  const m1 = q.match(/da\s+(.+?)\s+(?:a|ad|verso|fino a)\s+(.+)/);
  if (m1) {
    origin = m1[1].replace(/col pullman|con il bus|in bus|\?/g, '').trim();
    dest = m1[2].replace(/col pullman|con il bus|in bus|\?/g, '').trim();
  }
  const m2 = q.match(/(?:arrivo|vado|raggiungo)\s+(?:al|a|all[oa']?)?\s*(.+?)\s+(?:da|dal|dalla)\s+(.+)/);
  if (m2 && !origin) {
    dest = m2[1].replace(/col pullman|con il bus|\?/g, '').trim();
    origin = m2[2].replace(/col pullman|con il bus|\?/g, '').trim();
  }
  if (q.includes('calise') && !dest) dest = 'bar calise';
  if (q.includes('forio') && !origin && dest) origin = origin || 'forio';
  return { origin, dest };
}

function formatRouteAnswer({
  originLabel,
  destLabel,
  line = '198',
  boardStop,
  alightStop,
  walkStart,
  walkEnd,
  live,
  times,
  longLoopNote,
  altNote,
  tips,
  caliseNote
}) {
  const liveTag = live?.available ? 'Live GPS' : 'Da orario programmato';
  const lines = [];
  lines.push(`**Percorso consigliato**: ${originLabel} → ${destLabel}`);
  lines.push(`**Linea e direzione**: Linea ${line} (ex CS) – senso antiorario (${liveTag})`);
  if (longLoopNote) lines.push(longLoopNote);
  if (boardStop) lines.push(`**Fermata di salita**: ${boardStop}${walkStart != null ? ` (cammino: ~${walkStart} min)` : ''}`);
  if (alightStop) lines.push(`**Fermata di discesa**: ${alightStop}${walkEnd != null ? ` (cammino: ~${walkEnd} min)` : ''}`);
  if (times?.length) {
    lines.push(`**Prossime partenze (programma)**: ${times.slice(0, 5).join(', ')}`);
  } else {
    lines.push('**Prossime partenze**: apri la fermata sulla mappa per gli orari, oppure chiedimi una fermata precisa.');
  }
  if (live?.available) {
    lines.push(`**Bus in tracciamento**: ${live.vehicles.length} mezzo/i sulla ${line} (GPS app).`);
  } else {
    lines.push('**Bus live**: nessun mezzo tracciato ora — uso orari teorici EAV.');
  }
  lines.push(`**Biglietto**: Corsa singola ${TARIFFE.singola} · Orario 100 min ${TARIFFE.orario100} · A bordo ${TARIFFE.bordo}`);
  if (altNote) lines.push(`**Alternativa più rapida**: ${altNote}`);
  if (caliseNote) lines.push(caliseNote);
  if (tips?.length) lines.push(`**Consiglio**: ${tips[0]}`);
  lines.push('Vuoi che restringa su una sede o una fermata precisa?');
  return lines.join('\n');
}

async function handleRoute(msg) {
  const { origin, dest } = extractPlaces(msg);
  const destQ = dest || msg;
  const originQ = origin || 'la tua posizione';

  const destHits = await toolFindStopsAndPoi(destQ);
  const originHits = origin ? await toolFindStopsAndPoi(origin) : [];

  const caliseHits = destHits.filter(r => r.type === 'poi');
  let caliseNote = null;
  let preferredCalise = null;
  if (caliseHits.length) {
    preferredCalise = caliseHits[0];
    // Preferenza logica da Forio: Casamicciola più sensata su 197, su 198 giro lungo verso Eroi/Porto
    if ((originQ || '').includes('forio')) {
      preferredCalise = caliseHits.find(c => c.id === 'calise-casamicciola') || caliseHits[0];
    }
    caliseNote =
      '**Bar Calise – 3 sedi**: Casamicciola (Piazza Marina, ~1 min), Piazza degli Eroi (~2 min), Porto (Via Iasolino). ' +
      `Qui privilegio **${preferredCalise.nome}** (${preferredCalise.hours}).`;
  }

  const board =
    originHits.find(r => r.type === 'stop') ||
    (await toolFindStopsAndPoi(originQ || 'forio')).find(r => r.type === 'stop');

  let alight = destHits.find(r => r.type === 'stop');
  if (!alight && preferredCalise) {
    const stopHits = await toolFindStopsAndPoi(preferredCalise.stopHints[0]);
    alight = stopHits.find(r => r.type === 'stop') || {
      name: preferredCalise.stopHints[0],
      type: 'stop'
    };
  }

  const boardName = board?.name || originQ || 'Fermata di salita';
  const alightName = alight?.name || (preferredCalise ? preferredCalise.nome : destQ);

  const live = await toolLiveBuses('198');
  const deps = await toolNextDepartures(boardName);
  const tips = await toolNearbyTips(alightName);

  // Giro lungo se da Forio verso Eroi/Porto sulla 198
  let longLoopNote = null;
  let altNote = null;
  const o = (originQ || '').toLowerCase();
  const d = (destQ || '').toLowerCase();
  if (o.includes('forio') && (d.includes('calise') || d.includes('eroi') || d.includes('porto') || d.includes('ischia'))) {
    longLoopNote =
      '⚠️ La **198** da Forio fa il **giro lungo meridionale** (Panza → Cava Grado → Serrara → Fontana → Barano) prima di tornare verso Ischia (~fino a ~90 min di anello).';
    altNote =
      '**197 (ex CD, senso orario)** o **171 (ex 1)** da Forio verso Lacco/Casamicciola: spesso più rapide per Bar Calise Casamicciola (~1 min a piedi) o per rientrare verso il porto.';
  }

  return formatRouteAnswer({
    originLabel: boardName,
    destLabel: preferredCalise ? preferredCalise.nome : alightName,
    boardStop: boardName,
    alightStop: alightName,
    walkStart: 2,
    walkEnd: preferredCalise?.walkMin ?? 3,
    live,
    times: deps.times,
    longLoopNote,
    altNote,
    tips,
    caliseNote
  });
}

async function handleLive() {
  const live = await toolLiveBuses('198');
  if (!live.available) {
    return (
      'Nessun bus della **198** risulta tracciato in questo momento (GPS app). ' +
      'Uso il fallback sugli **orari programmati** EAV: frequenza indicativa ogni 20–35 min, giro ~90 min. ' +
      'Apri una fermata sulla mappa o dimmi il nome fermata per le prossime partenze.'
    );
  }
  return (
    `Ci sono **${live.vehicles.length}** mezzo/i tracciati sulla **Linea 198** (fonte: GPS app, live). ` +
    'Li vedi sulla mappa. Dimmi la fermata e ti stimo l’arrivo rispetto agli orari e alla posizione.'
  );
}

async function handleDepartures(msg) {
  const q = msg.replace(/orari|partenze|prossima|prossime|quando parte|della|del|per|fermata/gi, '').trim();
  const deps = await toolNextDepartures(q || 'trieste');
  if (!deps.available || !deps.times?.length) {
    return (
      'Non ho orari precisi per quella richiesta in cache. Tocca una fermata sulla mappa: trovi le prossime partenze programmate EAV. ' +
      'Ricorda: senza GPS bus in app mostro solo orario teorico, non minuti live.'
    );
  }
  return (
    `**Fermata**: ${deps.stop}\n` +
    `**Prossime partenze (programma EAV)**: ${deps.times.join(', ')}\n` +
    `**Linea**: 198 (ex CS) senso antiorario\n` +
    `**Biglietto**: singola ${TARIFFE.singola} · 100 min ${TARIFFE.orario100}`
  );
}

async function handleCalise(msg) {
  const { origin } = extractPlaces(msg);
  if (origin || /da\s+/.test(msg.toLowerCase())) {
    return handleRoute(msg.includes('calise') ? msg : msg + ' al Bar Calise');
  }
  const lines = [
    'A Ischia ci sono **3 sedi ufficiali del Bar Calise**:',
    `1. **Casamicciola** – Piazza Marina 24-26 · ${BAR_CALISE[0].orari} · fermata Piazza Marina (~${BAR_CALISE[0].walkMin} min)`,
    `2. **Piazza degli Eroi** – Via Sogliuzzo 69 · ${BAR_CALISE[1].orari} · fermata Via De Luca / Eroi (~${BAR_CALISE[1].walkMin} min)`,
    `3. **Porto** – Via Iasolino 19 · ${BAR_CALISE[2].orari} · area Piazzale Trieste`,
    '',
    LINE_NOTES['198'],
    `Biglietto: singola ${TARIFFE.singola} · 100 min ${TARIFFE.orario100}.`,
    'Dimmi da dove parti (es. Forio) e quale sede preferisci.'
  ];
  return lines.join('\n');
}

export async function replyTo(message) {
  const q = (message || '').trim();
  if (!q) return 'Scrivi pure: percorso, fermata, orari o “Bar Calise”.';

  const intent = detectIntent(q);

  // FAQ keyword first for simple intents
  if (intent === 'fares' || intent === 'general') {
    let best = null;
    let bestScore = 0;
    for (const entry of FAQ) {
      let score = 0;
      for (const kw of entry.keywords) {
        if (q.toLowerCase().includes(kw)) score += kw.length;
      }
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
    }
    if (bestScore > 0 && intent === 'general') {
      const a = typeof best.answer === 'function' ? best.answer() : best.answer;
      return a;
    }
    if (intent === 'fares') {
      const fare = FAQ.find(f => f.keywords.includes('tariffa'));
      return typeof fare.answer === 'function' ? fare.answer() : fare.answer;
    }
  }

  try {
    if (intent === 'calise') return await handleCalise(q);
    if (intent === 'route') return await handleRoute(q);
    if (intent === 'live') return await handleLive();
    if (intent === 'departures') return await handleDepartures(q);
  } catch (e) {
    console.warn('[felix]', e);
  }

  // fallback FAQ
  let best = null;
  let bestScore = 0;
  for (const entry of FAQ) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (q.toLowerCase().includes(kw)) score += kw.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  if (bestScore > 0) {
    return typeof best.answer === 'function' ? best.answer() : best.answer;
  }

  return (
    'Sono Felix, agente sulla **Linea 198 (ex CS)** ad Ischia. ' +
    'Posso aiutarti su percorsi, fermate, orari programmati, bus live (se tracciato) e le 3 sedi del Bar Calise. ' +
    'Esempio: «Come arrivo al Bar Calise da Forio?»'
  );
}

export function initChatbot() {
  const fab = document.getElementById('chat-fab');
  const panel = document.getElementById('chat-panel');
  const closeBtn = document.getElementById('chat-close');
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const messages = document.getElementById('chat-messages');
  if (!fab || !panel || !form || !input || !messages) return;

  const open = () => {
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    fab.classList.add('open');
    setTimeout(() => input.focus(), 200);
  };
  const close = () => {
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    fab.classList.remove('open');
  };

  fab.addEventListener('click', () => {
    if (panel.classList.contains('open')) close();
    else open();
  });
  closeBtn?.addEventListener('click', close);

  function addBubble(text, who) {
    const div = document.createElement('div');
    div.className = `chat-bubble ${who}`;
    // simple markdown-ish bold
    const html = String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
    div.innerHTML = html;
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
  }

  if (!messages.dataset.seeded) {
    addBubble(
      'Ciao! Sono **Felix**, agente mobilità sulla **Linea 198 (ex CS)** ad Ischia. Chiedimi un percorso, gli orari, il bus live o «Bar Calise da Forio».',
      'bot'
    );
    messages.dataset.seeded = '1';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    addBubble(text, 'user');
    input.value = '';
    const typing = document.createElement('div');
    typing.className = 'chat-bubble bot';
    typing.textContent = 'Felix sta pensando…';
    messages.appendChild(typing);
    messages.scrollTop = messages.scrollHeight;
    try {
      const answer = await replyTo(text);
      typing.remove();
      addBubble(answer, 'bot');
    } catch (err) {
      typing.remove();
      addBubble('Ho avuto un problema tecnico. Riprova tra poco.', 'bot');
    }
  });
}
