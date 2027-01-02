// ============================================================
// Tab bar stile WhatsApp: Mappa | Posti | Altro
// Casa/Lavoro/Scuola (e preferiti turista) nella scheda Posti
// ============================================================

import { getUserType } from './auth.js';
import { getStops, getStopById } from './stops.js';
import { LINEA } from './config.js';
import {
  getFavorites,
  setFavorite,
  loadFavoriteArrivals,
  slotLabel,
  getLeaveNow,
  setLeaveNow
} from './resident.js';
import { t, getLang } from './i18n.js';
import { planJourney, lastBusToward, POIS } from './tourist.js';

const TABS = ['map', 'places', 'more'];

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
    '#tab-bar{position:fixed;left:0;right:0;bottom:0;z-index:120;display:flex;background:#f7faf4;border-top:1px solid #d7e0d2;padding:6px 8px calc(6px + env(safe-area-inset-bottom));box-shadow:0 -4px 20px rgba(0,0,0,.06)}' +
    '#tab-bar button{flex:1;border:0;background:transparent;padding:8px 4px;font-size:11px;font-weight:700;color:#5a6b60;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer}' +
    '#tab-bar button.active{color:#3d6b1e}' +
    '#tab-bar button .tab-ico{font-size:20px;line-height:1}' +
    'body.has-tabs #screen-map.main-screen{padding-bottom:72px}' +
    'body.has-tabs .chat-fab{bottom:88px}' +
    '.tab-screen{position:fixed;inset:0 0 64px 0;z-index:110;background:#f7faf4;overflow-y:auto;-webkit-overflow-scrolling:touch;display:none;padding:16px 16px 24px}' +
    '.tab-screen.open{display:block}' +
    '.tab-screen h1{font-size:1.4rem;margin:8px 0 4px;color:#12303f}' +
    '.tab-screen .sub{font-size:13px;color:#5a6b60;margin-bottom:16px}' +
    '.place-card{background:#fff;border:1px solid #d7e0d2;border-radius:16px;padding:14px;margin-bottom:10px}' +
    '.place-card .slot{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#3d6b1e}' +
    '.place-card .name{font-size:17px;font-weight:700;margin:4px 0;color:#12303f}' +
    '.place-card .eta{font-size:22px;font-weight:800;color:#12303f}' +
    '.place-card .eta.soon{color:#c62828}' +
    '.place-card select{width:100%;margin-top:8px;min-height:40px;border-radius:10px;border:1.5px solid #d7e0d2;padding:8px;font-size:15px}' +
    '.place-card .actions{display:flex;gap:8px;margin-top:10px}' +
    '.place-card .actions button{flex:1;min-height:40px;border-radius:10px;border:0;font-weight:700;cursor:pointer}' +
    '.place-card .actions .go{background:#3d6b1e;color:#fff}' +
    '.place-card .actions .set{background:#eef2eb;color:#12303f}' +
    '.tourist-quick{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px}' +
    '.tourist-quick button{min-height:48px;border-radius:12px;border:1px solid #c5d4e8;background:#fff;font-weight:700;font-size:13px;color:#1a3a5c;cursor:pointer;text-align:left;padding:10px 12px}' +
    '#screen-map.tab-hidden{visibility:hidden;pointer-events:none}' +
    'body.tab-places .resident-panel,body.tab-places .tourist-bar{display:none!important}';
  document.head.appendChild(s);
}

function ensureTabBar() {
  if (document.getElementById('tab-bar')) return;
  document.body.classList.add('has-tabs');
  const bar = document.createElement('nav');
  bar.id = 'tab-bar';
  bar.innerHTML =
    '<button type="button" data-tab="map" class="active"><span class="tab-ico">🗺️</span><span class="tab-lab">Mappa</span></button>' +
    '<button type="button" data-tab="places"><span class="tab-ico">📍</span><span class="tab-lab">Posti</span></button>' +
    '<button type="button" data-tab="more"><span class="tab-ico">☰</span><span class="tab-lab">Menu</span></button>';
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
  el.innerHTML = '<h1 id="places-title">I miei posti</h1><p class="sub" id="places-sub"></p><div id="places-body"></div>';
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
    document.body.classList.add('tab-more');
    places.classList.remove('open');
    map?.classList.remove('tab-hidden');
    // apre drawer menu esistente
    document.getElementById('btn-menu')?.click();
  }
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

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function renderPlaces() {
  const body = document.getElementById('places-body');
  const title = document.getElementById('places-title');
  const sub = document.getElementById('places-sub');
  if (!body) return;

  if (isTourist()) {
    if (title) title.textContent = getLang() === 'de' ? 'Meine Orte' : getLang() === 'en' ? 'My places' : 'I miei posti';
    if (sub) sub.textContent = getLang() === 'de' ? 'Hotel, Strand, Hafen' : getLang() === 'en' ? 'Hotel, beach, port' : 'Hotel, spiaggia, porto';
    body.innerHTML = renderTouristPlaces();
    wireTouristPlaces();
    return;
  }

  // Residente (default anche senza profilo)
  if (title) title.textContent = 'Casa · Lavoro · Scuola';
  if (sub) sub.textContent = 'Tocca per vedere il prossimo bus';

  const fav = getFavorites();
  let arrivals = { rows: [] };
  try {
    arrivals = await loadFavoriteArrivals();
  } catch {}
  const bySlot = {};
  for (const r of arrivals.rows || []) bySlot[r.slot] = r;

  const slots = ['casa', 'lavoro', 'scuola'];
  body.innerHTML = slots
    .map((slot) => {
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
      return (
        `<div class="place-card" data-slot="${slot}">` +
        `<div class="slot">${slotLabel(slot)}</div>` +
        `<div class="name">${esc(stop?.nome || 'Nessuna fermata')}</div>` +
        `<div class="eta${soon ? ' soon' : ''}">${esc(eta)}</div>` +
        `<select data-fav-slot="${slot}">${stopOptionsHtml(stopId)}</select>` +
        `<div class="actions">` +
        `<button type="button" class="go" data-go-slot="${slot}">Apri</button>` +
        `<button type="button" class="set" data-save-slot="${slot}">Salva</button>` +
        `</div></div>`
      );
    })
    .join('');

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
}

function renderTouristPlaces() {
  const hotel = getFavorites().hotel || getFavorites().casa;
  const beach = getFavorites().spiaggia || getFavorites().lavoro;
  const port = getFavorites().porto || getFavorites().scuola;

  const quick = POIS.filter((p) => ['maronti', 'porto', 'forio', 'citara', 'aragonese'].includes(p.id))
    .map(
      (p) =>
        `<button type="button" data-poi="${p.id}">${esc(p.names[0])}</button>`
    )
    .join('');

  return (
    `<div class="tourist-quick">${quick}</div>` +
    placeEditCard('hotel', 'Hotel / alloggio', hotel) +
    placeEditCard('spiaggia', 'Spiaggia', beach) +
    placeEditCard('porto', 'Porto / traghetti', port)
  );
}

function placeEditCard(slot, label, stopId) {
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

function wireTouristPlaces() {
  const body = document.getElementById('places-body');
  if (!body) return;
  body.querySelectorAll('[data-poi]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-poi');
      const poi = POIS.find((p) => p.id === id);
      if (!poi) return;
      switchTab('map');
      const q = poi.names[0];
      const input = document.getElementById('search-input');
      if (input) input.value = q;
      // trigger take-me via custom event
      window.dispatchEvent(new CustomEvent('tourist-take-me', { detail: { query: q } }));
    });
  });
  body.querySelectorAll('[data-save-fav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = btn.getAttribute('data-save-fav');
      const sel = body.querySelector(`select[data-fav-slot="${slot}"]`);
      setFavorite(slot, sel?.value || null);
      // mirror to casa/lavoro/scuola for shared storage slots used above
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

function localizeTabLabels() {
  const mapLab = document.querySelector('#tab-bar [data-tab="map"] .tab-lab');
  const placesLab = document.querySelector('#tab-bar [data-tab="places"] .tab-lab');
  const moreLab = document.querySelector('#tab-bar [data-tab="more"] .tab-lab');
  const lang = getLang?.() || 'it';
  if (lang === 'en') {
    if (mapLab) mapLab.textContent = 'Map';
    if (placesLab) placesLab.textContent = 'Places';
    if (moreLab) moreLab.textContent = 'Menu';
  } else if (lang === 'de') {
    if (mapLab) mapLab.textContent = 'Karte';
    if (placesLab) placesLab.textContent = 'Orte';
    if (moreLab) moreLab.textContent = 'Menü';
  } else {
    if (mapLab) mapLab.textContent = 'Mappa';
    if (placesLab) placesLab.textContent = 'Posti';
    if (moreLab) moreLab.textContent = 'Menu';
  }
}

function bootTabs() {
  ensureStyles();
  ensureTabBar();
  ensurePlacesScreen();
  localizeTabLabels();
  switchTab('map');

  // nascondi pannello residente in header (spostato in tab)
  const hideHeaderPanels = () => {
    const rp = document.getElementById('resident-panel');
    if (rp) rp.hidden = true;
  };
  setInterval(hideHeaderPanels, 3000);

  window.addEventListener('tourist-take-me', (e) => {
    const q = e.detail?.query;
    if (!q) return;
    // best-effort: fill search and click take me flow from tourist-ui
    const input = document.getElementById('search-input');
    if (input) {
      input.value = q;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  // riallinea label lingua
  setInterval(localizeTabLabels, 5000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(bootTabs, 500));
} else {
  setTimeout(bootTabs, 500);
}
