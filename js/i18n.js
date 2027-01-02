// ============================================================
// IschiaBus – i18n (IT / EN / DE) rilevamento automatico
// ============================================================

const STR = {
  it: {
    searchPh: 'Spiaggia, porto, hotel…',
    takeMe: 'Portami a',
    ticket: 'Biglietto',
    lastBus: 'Ultimo bus',
    ferry: 'Traghetti',
    walk: 'A piedi',
    bus: 'Bus',
    getOff: 'Scendi tra {n} fermate',
    boardAt: 'Sali a',
    alightAt: 'Scendi a',
    noRoute: 'Percorso non trovato',
    ticketBody:
      'Corsa urbana Ischia (indicativa): biglietto a bordo o rivendite autorizzate. Controlla tariffe EAV aggiornate. Pagamento a bordo spesso in contanti.',
    ticketWhere: 'Dove: tabacchi, rivendite EAV, a volte a bordo.',
    lastBusTo: 'Ultima corsa verso {place}: {time}',
    noLast: 'Orario ultimo bus non disponibile',
    ferryHint: 'Per l’aliscafo: bus 198 verso Ischia Porto. Parti con margine (traffico + imbarco).',
    lang: 'Lingua'
  },
  en: {
    searchPh: 'Beach, port, hotel…',
    takeMe: 'Take me to',
    ticket: 'Ticket',
    lastBus: 'Last bus',
    ferry: 'Ferries',
    walk: 'Walk',
    bus: 'Bus',
    getOff: 'Get off in {n} stops',
    boardAt: 'Board at',
    alightAt: 'Get off at',
    noRoute: 'No route found',
    ticketBody:
      'Ischia urban ride (indicative): buy at authorized shops or sometimes on board. Check current EAV fares. On-board payment is often cash only.',
    ticketWhere: 'Where: tobacco shops, EAV sellers, sometimes on the bus.',
    lastBusTo: 'Last bus toward {place}: {time}',
    noLast: 'Last bus time not available',
    ferryHint: 'For hydrofoils: take line 198 to Ischia Porto. Leave extra time (traffic + boarding).',
    lang: 'Language'
  },
  de: {
    searchPh: 'Strand, Hafen, Hotel…',
    takeMe: 'Bring mich zu',
    ticket: 'Fahrkarte',
    lastBus: 'Letzter Bus',
    ferry: 'Fähren',
    walk: 'Zu Fuß',
    bus: 'Bus',
    getOff: 'Aussteigen in {n} Haltestellen',
    boardAt: 'Einsteigen an',
    alightAt: 'Aussteigen an',
    noRoute: 'Keine Route gefunden',
    ticketBody:
      'Stadtfahrt Ischia (ungefähr): Karte in autorisierten Verkaufsstellen oder manchmal im Bus. Aktuelle EAV-Tarife prüfen. Zahlung im Bus oft nur bar.',
    ticketWhere: 'Wo: Tabakläden, EAV-Verkauf, manchmal im Bus.',
    lastBusTo: 'Letzte Fahrt Richtung {place}: {time}',
    noLast: 'Letzte Buszeit nicht verfügbar',
    ferryHint: 'Für Tragflügelboote: Linie 198 nach Ischia Porto. Zeitpuffer einplanen (Verkehr + Boarding).',
    lang: 'Sprache'
  }
};

let current = 'it';

export function detectLang() {
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'it';
  const low = String(nav).toLowerCase();
  if (low.startsWith('de')) return 'de';
  if (low.startsWith('en')) return 'en';
  if (low.startsWith('it')) return 'it';
  // default for tourists on Ischia: English if not Italian
  if (!low.startsWith('it')) return 'en';
  return 'it';
}

export function setLang(code) {
  if (STR[code]) current = code;
  else current = 'en';
  try {
    localStorage.setItem('ischiabus_lang', current);
  } catch {}
  document.documentElement.lang = current;
  return current;
}

export function initLang() {
  let saved = null;
  try {
    saved = localStorage.getItem('ischiabus_lang');
  } catch {}
  if (saved && STR[saved]) return setLang(saved);
  return setLang(detectLang());
}

export function getLang() {
  return current;
}

export function t(key, vars = {}) {
  const table = STR[current] || STR.en;
  let s = table[key] || STR.en[key] || STR.it[key] || key;
  for (const [k, v] of Object.entries(vars)) {
    s = s.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  }
  return s;
}

export function availableLangs() {
  return [
    { code: 'it', label: 'Italiano' },
    { code: 'en', label: 'English' },
    { code: 'de', label: 'Deutsch' }
  ];
}
