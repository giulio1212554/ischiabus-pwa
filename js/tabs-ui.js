// ============================================================
// Tab bar: solo icone SVG, stile menu hamburger
// Scheda Posti: residente + turista (tasti funzionanti)
// ============================================================

import { getUserType } from './auth.js';
import { getStops, getStopById } from './stops.js';
import { LINEA } from './config.js';
import {
  getFavorites,
  setFavorite,
  loadFavoriteArrivals,
  slotLabel
} from './resident.js';
import { getLang, setLang, availableLangs, t, initLang } from './i18n.js';
import {
  planJourney,
  lastBusToward,
  ticketInfo,
  ferryConnectionHint,
  POIS,
  searchPlaces
} from './tourist.js';

const ICO = {
  map:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>',
  pin:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  menu:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>',
  ticket:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2"/><path d="M3 15v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/><path d="M3 9h18v6H3z"/><circle cx="12" cy="12" r="1.5"/></svg>',
  clock:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>',
  ferry:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 20h20"/><path d="M4 20c1-3 3-5 8-5s7 2 8 5"/><path d="M6 15V8l6-3 6 3v7"/></svg>',
  bus:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="3" width="16" height="14" rx="2"/><path d="M4 11h16"/><path d="M8 17v2"/><path d="M16 17v2"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/></svg>'
};

function isResident() {
  return getUserType(null) === 'residente' || document.body.classList.contains('mode-residente');
}
function isTourist() {
  return getUserType(null) === 'turista' || document.body.classList.contains('mode-turista');
}

function ensureStyles() {
  if (document.getElementById('tabs-style')) return;
  const s = document.createElement('style');
  s.id = 'tabs-style';
  s.textContent =
    '#tab-bar{position:fixed;left:0;right:0;bottom:0;z-index:120;display:flex;justify-content:space-around;align-items:center;background:#fff;border-top:1px solid #e2e8e0;padding:8px 12px calc(8px + env(safe-area-inset-bottom));box-shadow:0 -2px 16px rgba(18,48,63,.06)}' +
    '#tab-bar button{flex:1;max-width:96px;border:0;background:transparent;padding:8px;color:#7a8a80;display:flex;align-items:center;justify-content:center;cursor:pointer;border-radius:12px;transition:color .15s,background .15s}' +
    '#tab-bar button.active{color:#3d6b1e;background:#eef5e8}' +
    '#tab-bar button svg{display:block}' +
    'body.has-tabs #screen-map.main-screen{padding-bottom:70px}' +
    'body.has-tabs .chat-fab{bottom:84px}' +
    '.tab-screen{position:fixed;inset:0 0 62px 0;z-index:110;background:#f4f7f2;overflow-y:auto;-webkit-overflow-scrolling:touch;display:none;padding:0 0 24px}' +
    '.tab-screen.open{display:block}' +
    '.tab-screen .tab-head{padding:20px 18px 8px;background:#fff;border-bottom:1px solid #e2e8e0}' +
    '.tab-screen .tab-head h1{font-family:Fraunces,Georgia,serif;font-size:1.35rem;margin:0;color:#12303f}' +
    '.tab-screen .tab-head .sub{font-size:13px;color:#5a6b60;margin:6px 0 0}' +
    '.tab-section{margin:14px 14px 0;background:#fff;border:1px solid #e2e8e0;border-radius:16px;overflow:hidden;box-shadow:0 2px 10px rgba(18,48,63,.04)}' +
    '.tab-section h3{margin:0;padding:12px 14px 0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5a6b60}' +
    '.place-card{padding:12px 14px;border-top:1px solid #eef2eb}' +
    '.tab-section .place-card:first-of-type{border-top:0}' +
    '.place-card .slot{font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#3d6b1e}' +
    '.place-card .name{font-size:16px;font-weight:600;margin:2px 0 4px;color:#12303f}' +
    '.place-card .eta{font-size:20px;font-weight:700;color:#12303f}' +
    '.place-card .eta.soon{color:#c62828}' +
    '.place-card select{width:100%;margin-top:8px;min-height:40px;border-radius:10px;border:1.5px solid #d7e0d2;padding:8px 10px;font-size:15px;background:#fafcf9;color:#12303f}' +
    '.place-card .actions{display:flex;gap:8px;margin-top:10px}' +
    '.place-card .actions button{flex:1;min-height:40px;border-radius:10px;border:0;font-weight:600;font-size:14px;cursor:pointer}' +
    '.place-card .actions .go{background:#3d6b1e;color:#fff}' +
    '.place-card .actions .set{background:#eef2eb;color:#12303f}' +
    '.quick-grid{display:grid;grid-template-columns:1fr 1fr;gap:0}' +
    '.quick-grid button{display:flex;align-items:center;gap:10px;padding:14px;border:0;border-right:1px solid #eef2eb;border-bottom:1px solid #eef2eb;background:#fff;font-size:13px;font-weight:600;color:#12303f;text-align:left;cursor:pointer}' +
    '.quick-grid button:nth-child(2n){border-right:0}' +
    '.quick-grid button svg{flex-shrink:0;color:#3d6b1e}' +
    '.action-row{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0}' +
    '.action-row button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 8px;border:0;border-right:1px solid #eef2eb;background:#fff;font-size:11px;font-weight:700;color:#12303f;cursor:pointer}' +
    '.action-row button:last-child{border-right:0}' +
    '.action-row button svg{color:#3d6b1e}' +
    '.result-box{margin:12px 14px 0;padding:14px;border-radius:14px;background:#fff;border:1px solid #e2e8e0;font-size:14px;line-height:1.5;color:#12303f;display:none}' +
    '.result-box.open{display:block}' +
    '.result-box strong{display:block;margin-bottom:6px;font-size:15px}' +
    '.lang-pills{display:flex;gap:8px;padding:12px 14px}' +
    '.lang-pills button{flex:1;min-height:36px;border-radius:10px;border:1.5px solid #d7e0d2;background:#fafcf9;font-size:13px;font-weight:600;color:#12303f;cursor:pointer}' +
    '.lang-pills button.active{background:#3d6b1e;border-color:#3d6b1e;color:#fff}' +
    '#screen-map.tab-hidden{visibility:hidden;pointer-events:none}' +
    'body.tab-places .resident-panel,body.tab-places .tourist-bar{display:none!important}' +
    /* nascondi hamburger in basso: tab menu lo apre */
    'body.has-tabs .btn-hamburger{opacity:.85}';
  document.head.appendChild(s);
}

function ensureTabBar() {
  if (document.getElementById('tab-bar')) return;
  document.body.classList.add('has-tabs');
  const bar = document.createElement('nav');
  bar.id = 'tab-bar';
  bar.setAttribute('aria-label', 'Navigazione');
  bar.innerHTML =
    `<button type="button" data-tab="map" class="active" aria-label="Mappa">${ICO.map}</button>` +
    `<button type="button" data-tab="places" aria-label="Posti">${ICO.pin}</button>` +
    `<button type="button" data-tab="more" aria-label="Menu">${ICO.menu}</button>`;
  document.body.appendChild(bar);
  bar.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => switchTab(b.getAttribute('data-tab')));
  });
}

function ensurePlacesScreen() {
  let el = document.getElementById('tab-places');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'tab-places';
  el.className = 'tab-screen';
  el.innerHTML =
    '<div class="tab-head"><h1 id="places-title">I miei posti</h1><p class="sub" id="places-sub"></p></div>' +
    '<div id="places-body"></div>' +
    '<div id="places-result" class="result-box"></div>';
  document.body.appendChild(el);
  return el;
}

function switchTab(tab) {
  document.querySelectorAll('#tab-bar button').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-tab') === tab);
  });
  const map = document.getElementById('screen-map');
  const places = ensurePlacesScreen();
  document.body.classList.remove('tab-places', 'tab-more');

  if (tab === 'map') {
    places.classList.remove('open');
    map?.classList.remove('tab-hidden');
    return;
  }
  if (tab === 'places') {
    document.body.classList.add('tab-places');
    map?.classList.add('tab-hidden');
    places.classList.add('open');
    renderPlaces();
    return;
  }
  if (tab === 'more') {
    places.classList.remove('open');
    map?.classList.remove('tab-hidden');
    const menuBtn = document.getElementById('btn-menu');
    if (menuBtn) menuBtn.click();
    // resta su mappa sotto il drawer
    document.querySelectorAll('#tab-bar button').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === 'map');
    });
  }
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function stopOptionsHtml(selectedId) {
  const stops = getStops() || [];
  return (
    '<option value="">—</option>' +
    stops
      .map(
        (s) =>
          `<option value="${s.id}" ${String(s.id) === String(selectedId || '') ? 'selected' : ''}>${esc(
            s.nome || 'Fermata'
          )}</option>`
      )
      .join('')
  );
}

function showResult(html) {
  const box = document.getElementById('places-result');
  if (!box) return;
  box.innerHTML = html;
  box.classList.add('open');
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function userLatLng() {
  return {
    lat: window.__ischiaUserLat ?? 40.74,
    lng: window.__ischiaUserLng ?? 13.94
  };
}

function runTakeMe(query) {
  if (!query) return;
  const { lat, lng } = userLatLng();
  const plan = planJourney(lat, lng, query);
  if (!plan) {
    showResult(`<strong>${t('noRoute')}</strong>`);
    return;
  }
  const walk1 = plan.walkToM < 1000 ? `${plan.walkToM} m` : `${(plan.walkToM / 1000).toFixed(1)} km`;
  const walk2 = plan.walkFromM < 1000 ? `${plan.walkFromM} m` : `${(plan.walkFromM / 1000).toFixed(1)} km`;
  const eta =
    plan.nextInMin != null ? ` · ${plan.linea} ~${plan.nextInMin} min` : plan.nextDeparture ? ` · ${plan.nextDeparture}` : '';
  let html =
    `<strong>${t('takeMe')}: ${esc(plan.destLabel)}</strong>` +
    `1. ${t('walk')} ${walk1} → <b>${esc(plan.boardStop.nome)}</b><br>` +
    `2. ${t('bus')} ${plan.linea}${eta}<br>` +
    `3. ${t('getOff', { n: plan.stopsCount })} → <b>${esc(plan.alightStop.nome)}</b><br>` +
    `4. ${t('walk')} ${walk2}`;
  const last = lastBusToward(query);
  if (last) {
    html += `<br><br><b>${t('lastBus')}</b>: ${t('lastBusTo', { place: last.place, time: last.time })}`;
  }
  showResult(html);
  try {
    import('./map.js').then((m) => m.selectStop?.(plan.alightStop.id));
  } catch {}
}

function onTicket() {
  const info = ticketInfo();
  showResult(
    `<strong>${t('ticket')}</strong>${t('ticketBody')}<br><br>${t('ticketWhere')}<br>` +
      `<a href="${info.eavUrl}" target="_blank" rel="noopener">EAV</a>`
  );
}

function onLastBus() {
  const q = document.getElementById('search-input')?.value?.trim() || 'Forio';
  const last = lastBusToward(q);
  if (!last) {
    showResult(t('noLast'));
    return;
  }
  showResult(`<strong>${t('lastBus')}</strong>${t('lastBusTo', { place: last.place, time: last.time })}`);
}

function onFerry() {
  const hint = ferryConnectionHint();
  const last = hint?.lastToPort;
  let html = `<strong>${t('ferry')}</strong>${t('ferryHint')}`;
  if (last) html += `<br><br>${t('lastBusTo', { place: last.place, time: last.time })}`;
  if (hint?.plan) {
    html += `<br>${t('boardAt')}: <b>${esc(hint.plan.boardStop.nome)}</b> → ${t('alightAt')}: <b>${esc(
      hint.plan.alightStop.nome
    )}</b>`;
  }
  showResult(html);
}

async function renderPlaces() {
  const body = document.getElementById('places-body');
  const title = document.getElementById('places-title');
  const sub = document.getElementById('places-sub');
  if (!body) return;

  const lang = getLang();
  if (title) {
    title.textContent = lang === 'de' ? 'Meine Orte' : lang === 'en' ? 'My places' : 'I miei posti';
  }
  if (sub) {
    sub.textContent = isTourist()
      ? lang === 'de'
        ? 'Ziele, Ticket, letzter Bus'
        : lang === 'en'
          ? 'Destinations, ticket, last bus'
          : 'Destinazioni, biglietto, ultimo bus'
      : lang === 'de'
        ? 'Zuhause, Arbeit, Schule'
        : lang === 'en'
          ? 'Home, work, school'
          : 'Casa, lavoro, scuola';
  }

  // Sempre: lingua + azioni turista (funzionano sempre)
  let html =
    `<section class="tab-section"><h3>${t('lang')}</h3><div class="lang-pills" id="lang-pills"></div></section>` +
    `<section class="tab-section"><h3>${isTourist() ? (lang === 'de' ? 'Hilfe' : lang === 'en' ? 'Help' : 'Aiuto') : lang === 'en' ? 'Tourist tools' : 'Strumenti'}</h3>` +
    `<div class="action-row">` +
    `<button type="button" data-act="ticket">${ICO.ticket}<span>${t('ticket')}</span></button>` +
    `<button type="button" data-act="last">${ICO.clock}<span>${t('lastBus')}</span></button>` +
    `<button type="button" data-act="ferry">${ICO.ferry}<span>${t('ferry')}</span></button>` +
    `</div></section>` +
    `<section class="tab-section"><h3>${lang === 'en' ? 'Popular' : lang === 'de' ? 'Beliebt' : 'Popolari'}</h3>` +
    `<div class="quick-grid" id="quick-pois"></div></section>`;

  // Preferiti residente o turista
  if (isTourist()) {
    const fav = getFavorites();
    html += `<section class="tab-section"><h3>${lang === 'en' ? 'Saved' : lang === 'de' ? 'Gespeichert' : 'Salvati'}</h3>`;
    html += placeCard('hotel', lang === 'en' ? 'Hotel' : 'Hotel / alloggio', fav.hotel || fav.casa);
    html += placeCard('spiaggia', lang === 'en' ? 'Beach' : lang === 'de' ? 'Strand' : 'Spiaggia', fav.spiaggia || fav.lavoro);
    html += placeCard('porto', lang === 'en' ? 'Port' : lang === 'de' ? 'Hafen' : 'Porto', fav.porto || fav.scuola);
    html += `</section>`;
  } else {
    const fav = getFavorites();
    let arrivals = { rows: [] };
    try {
      arrivals = await loadFavoriteArrivals();
    } catch {}
    const bySlot = {};
    for (const r of arrivals.rows || []) bySlot[r.slot] = r;
    html += `<section class="tab-section"><h3>Casa · Lavoro · Scuola</h3>`;
    for (const slot of ['casa', 'lavoro', 'scuola']) {
      const row = bySlot[slot];
      const stopId = fav[slot];
      const stop = stopId ? getStopById(stopId) : null;
      const eta =
        row?.info?.liveEtaMin != null
          ? `${LINEA} tra ${row.info.liveEtaMin} min`
          : row?.info?.scheduledInMin != null && row.info.scheduledInMin >= 0
            ? `${LINEA} tra ${row.info.scheduledInMin} min`
            : stop
              ? '—'
              : 'Imposta fermata';
      const soon =
        (row?.info?.liveEtaMin != null && row.info.liveEtaMin <= 8) ||
        (row?.info?.scheduledInMin != null && row.info.scheduledInMin <= 8);
      html +=
        `<div class="place-card" data-slot="${slot}">` +
        `<div class="slot">${slotLabel(slot)}</div>` +
        `<div class="name">${esc(stop?.nome || 'Nessuna fermata')}</div>` +
        `<div class="eta${soon ? ' soon' : ''}">${esc(eta)}</div>` +
        `<select data-fav-slot="${slot}">${stopOptionsHtml(stopId)}</select>` +
        `<div class="actions">` +
        `<button type="button" class="go" data-go-slot="${slot}">Apri</button>` +
        `<button type="button" class="set" data-save-slot="${slot}">Salva</button>` +
        `</div></div>`;
    }
    html += `</section>`;
  }

  body.innerHTML = html;

  // lingue
  const pills = document.getElementById('lang-pills');
  if (pills) {
    for (const L of availableLangs()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = L.label;
      if (L.code === getLang()) b.classList.add('active');
      b.addEventListener('click', () => {
        setLang(L.code);
        renderPlaces();
      });
      pills.appendChild(b);
    }
  }

  // azioni turista – sempre attive
  body.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const act = btn.getAttribute('data-act');
      if (act === 'ticket') onTicket();
      else if (act === 'last') onLastBus();
      else if (act === 'ferry') onFerry();
    });
  });

  // POI popolari
  const grid = document.getElementById('quick-pois');
  if (grid) {
    const list = POIS.filter((p) => ['maronti', 'porto', 'forio', 'citara', 'aragonese', 'lacco'].includes(p.id));
    grid.innerHTML = list
      .map(
        (p) =>
          `<button type="button" data-poi="${p.id}">${ICO.pin}<span>${esc(p.names[0])}</span></button>`
      )
      .join('');
    grid.querySelectorAll('[data-poi]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const poi = POIS.find((p) => p.id === btn.getAttribute('data-poi'));
        if (!poi) return;
        runTakeMe(poi.names[0]);
      });
    });
  }

  // save/go preferiti
  body.querySelectorAll('[data-save-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = btn.getAttribute('data-save-slot');
      const sel = body.querySelector(`select[data-fav-slot="${slot}"]`);
      setFavorite(slot, sel?.value || null);
      renderPlaces();
    });
  });
  body.querySelectorAll('[data-go-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = btn.getAttribute('data-go-slot');
      const id = getFavorites()[slot];
      const stop = id ? getStopById(id) : null;
      if (!stop) return;
      switchTab('map');
      window.dispatchEvent(new CustomEvent('stop-selected', { detail: stop }));
      import('./map.js').then((m) => m.selectStop?.(stop.id)).catch(() => {});
    });
  });

  // tourist saved slots
  body.querySelectorAll('[data-save-fav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = btn.getAttribute('data-save-fav');
      const sel = body.querySelector(`select[data-fav-slot="${slot}"]`);
      setFavorite(slot, sel?.value || null);
      if (slot === 'hotel') setFavorite('casa', sel?.value || null);
      if (slot === 'spiaggia') setFavorite('lavoro', sel?.value || null);
      if (slot === 'porto') setFavorite('scuola', sel?.value || null);
      renderPlaces();
    });
  });
  body.querySelectorAll('[data-go-fav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = btn.getAttribute('data-go-fav');
      const fav = getFavorites();
      const id = fav[slot] || (slot === 'hotel' ? fav.casa : slot === 'spiaggia' ? fav.lavoro : fav.scuola);
      const stop = id ? getStopById(id) : null;
      if (!stop) return;
      switchTab('map');
      window.dispatchEvent(new CustomEvent('stop-selected', { detail: stop }));
      import('./map.js').then((m) => m.selectStop?.(stop.id)).catch(() => {});
    });
  });
}

function placeCard(slot, label, stopId) {
  const stop = stopId ? getStopById(stopId) : null;
  return (
    `<div class="place-card" data-slot="${slot}">` +
    `<div class="slot">${esc(label)}</div>` +
    `<div class="name">${esc(stop?.nome || '—')}</div>` +
    `<select data-fav-slot="${slot}">${stopOptionsHtml(stopId)}</select>` +
    `<div class="actions">` +
    `<button type="button" class="go" data-go-fav="${slot}">Vai</button>` +
    `<button type="button" class="set" data-save-fav="${slot}">Salva</button>` +
    `</div></div>`
  );
}

function trackUserPos() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        window.__ischiaUserLat = pos.coords.latitude;
        window.__ischiaUserLng = pos.coords.longitude;
      },
      () => {},
      { maximumAge: 60000, timeout: 8000 }
    );
  }
}

function bootTabs() {
  try {
    initLang();
  } catch {}
  ensureStyles();
  ensureTabBar();
  ensurePlacesScreen();
  trackUserPos();
  switchTab('map');

  // nascondi pannello residente header (spostato in tab)
  setInterval(() => {
    const rp = document.getElementById('resident-panel');
    if (rp) rp.hidden = true;
    const tb = document.getElementById('tourist-bar');
    if (tb) tb.hidden = true;
  }, 2500);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(bootTabs, 400));
} else {
  setTimeout(bootTabs, 400);
}
