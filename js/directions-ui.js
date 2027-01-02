// ============================================================
// Come arrivo – UI stile Maps (mezzi: piedi | bus+piedi)
// ============================================================

import { getStops, getStopById, haversineKm } from './stops.js';
import { planJourney, findPoi, stopNearPoint, lastBusToward } from './tourist.js';
import { LINEA } from './config.js';
import { t, getLang } from './i18n.js';

let preferredMode = 'transit'; // transit | walk
let lastTarget = null; // { type, query, stop, lat, lng, label }

const ICO = {
  transit:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="3" width="16" height="14" rx="2"/><path d="M4 11h16"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/></svg>',
  walk:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="5" r="2"/><path d="M12 7v5l3 3"/><path d="M9 21l3-6 3 6"/><path d="M8 12h3"/></svg>',
  close:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  go:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>'
};

function ensureStyles() {
  if (document.getElementById('dir-style')) return;
  const s = document.createElement('style');
  s.id = 'dir-style';
  s.textContent =
    '#dir-sheet{position:fixed;left:0;right:0;bottom:0;z-index:140;max-height:78vh;background:#fff;border-radius:18px 18px 0 0;box-shadow:0 -8px 32px rgba(18,48,63,.18);transform:translateY(105%);transition:transform .28s ease;display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom)}' +
    '#dir-sheet.open{transform:translateY(0)}' +
    'body.has-tabs #dir-sheet{bottom:62px}' +
    '#dir-sheet .dir-handle{width:40px;height:4px;border-radius:2px;background:#d0d8d0;margin:10px auto 6px}' +
    '#dir-sheet .dir-top{padding:0 16px 10px;border-bottom:1px solid #eef2eb}' +
    '#dir-sheet .dir-title{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5a6b60;margin:0 0 6px}' +
    '#dir-sheet .dir-dest{font-size:18px;font-weight:700;color:#12303f;margin:0 0 10px;line-height:1.25}' +
    '#dir-sheet .dir-modes{display:flex;gap:8px;margin-bottom:4px}' +
    '#dir-sheet .dir-modes button{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;min-height:40px;border-radius:12px;border:1.5px solid #d7e0d2;background:#fafcf9;font-size:13px;font-weight:700;color:#5a6b60;cursor:pointer}' +
    '#dir-sheet .dir-modes button.active{background:#3d6b1e;border-color:#3d6b1e;color:#fff}' +
    '#dir-sheet .dir-modes button svg{flex-shrink:0}' +
    '#dir-sheet .dir-body{padding:12px 16px;overflow-y:auto;flex:1}' +
    '#dir-sheet .dir-card{border:1px solid #e2e8e0;border-radius:14px;padding:12px 14px;margin-bottom:10px;background:#fafcf9}' +
    '#dir-sheet .dir-card .dir-eta{font-size:22px;font-weight:800;color:#12303f}' +
    '#dir-sheet .dir-card .dir-meta{font-size:13px;color:#5a6b60;margin-top:2px}' +
    '#dir-sheet .dir-steps{margin:10px 0 0;padding:0;list-style:none}' +
    '#dir-sheet .dir-steps li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid #eef2eb;font-size:14px;color:#12303f;line-height:1.4}' +
    '#dir-sheet .dir-steps li:first-child{border-top:0}' +
    '#dir-sheet .dir-badge{flex-shrink:0;min-width:36px;height:24px;padding:0 6px;border-radius:8px;background:#eef5e8;color:#3d6b1e;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center}' +
    '#dir-sheet .dir-badge.bus{background:#0B5C8C;color:#fff}' +
    '#dir-sheet .dir-actions{display:flex;gap:8px;padding:10px 16px 14px;border-top:1px solid #eef2eb}' +
    '#dir-sheet .dir-actions button{flex:1;min-height:44px;border-radius:12px;border:0;font-weight:700;font-size:15px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px}' +
    '#dir-sheet .dir-actions .dir-start{background:#3d6b1e;color:#fff}' +
    '#dir-sheet .dir-actions .dir-close{background:#eef2eb;color:#12303f}' +
    '#dir-backdrop{position:fixed;inset:0;z-index:135;background:rgba(18,48,63,.35);opacity:0;pointer-events:none;transition:opacity .2s}' +
    '#dir-backdrop.open{opacity:1;pointer-events:auto}' +
    'body.has-tabs #dir-backdrop{bottom:62px}';
  document.head.appendChild(s);
}

function ensureDom() {
  if (document.getElementById('dir-sheet')) return;
  const back = document.createElement('div');
  back.id = 'dir-backdrop';
  back.addEventListener('click', closeDirections);
  document.body.appendChild(back);

  const sheet = document.createElement('div');
  sheet.id = 'dir-sheet';
  sheet.innerHTML =
    '<div class="dir-handle"></div>' +
    '<div class="dir-top">' +
    '<p class="dir-title" id="dir-title">Come arrivo</p>' +
    '<p class="dir-dest" id="dir-dest">—</p>' +
    '<div class="dir-modes">' +
    `<button type="button" data-mode="transit" class="active">${ICO.transit}<span>Mezzi</span></button>` +
    `<button type="button" data-mode="walk">${ICO.walk}<span>A piedi</span></button>` +
    '</div></div>' +
    '<div class="dir-body" id="dir-body"><p class="dir-meta">Calcolo percorso…</p></div>' +
    '<div class="dir-actions">' +
    `<button type="button" class="dir-start" id="dir-start">${ICO.go}<span>Avvia</span></button>` +
    `<button type="button" class="dir-close" id="dir-close">Chiudi</button>` +
    '</div>';
  document.body.appendChild(sheet);

  sheet.querySelectorAll('[data-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      preferredMode = b.getAttribute('data-mode');
      sheet.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('active', x === b));
      if (lastTarget) renderRoute(lastTarget);
    });
  });
  document.getElementById('dir-close')?.addEventListener('click', closeDirections);
  document.getElementById('dir-start')?.addEventListener('click', startLiveNav);
}

function labels() {
  const lang = getLang?.() || 'it';
  if (lang === 'en')
    return {
      title: 'Directions',
      transit: 'Transit',
      walk: 'Walk',
      start: 'Start',
      close: 'Close',
      calc: 'Calculating…',
      noRoute: 'No route found',
      board: 'Board',
      alight: 'Get off',
      walkTo: 'Walk to',
      busLine: `Bus ${LINEA}`,
      total: 'Total',
      last: 'Last bus'
    };
  if (lang === 'de')
    return {
      title: 'Route',
      transit: 'ÖPNV',
      walk: 'Zu Fuß',
      start: 'Start',
      close: 'Schließen',
      calc: 'Berechne…',
      noRoute: 'Keine Route',
      board: 'Einsteigen',
      alight: 'Aussteigen',
      walkTo: 'Gehen zu',
      busLine: `Bus ${LINEA}`,
      total: 'Gesamt',
      last: 'Letzter Bus'
    };
  return {
    title: 'Come arrivo',
    transit: 'Mezzi',
    walk: 'A piedi',
    start: 'Avvia',
    close: 'Chiudi',
    calc: 'Calcolo percorso…',
    noRoute: 'Percorso non trovato',
    board: 'Sali a',
    alight: 'Scendi a',
    walkTo: 'Cammina fino a',
    busLine: `Bus ${LINEA}`,
    total: 'Totale',
    last: 'Ultimo bus'
  };
}

function userPos() {
  return {
    lat: window.__ischiaUserLat ?? 40.74,
    lng: window.__ischiaUserLng ?? 13.94
  };
}

function openDirections(target) {
  ensureStyles();
  ensureDom();
  lastTarget = target;
  const L = labels();
  const title = document.getElementById('dir-title');
  const dest = document.getElementById('dir-dest');
  if (title) title.textContent = L.title;
  if (dest) dest.textContent = target.label || target.query || 'Destinazione';

  // mode buttons labels
  const modes = document.querySelectorAll('#dir-sheet [data-mode]');
  modes.forEach((b) => {
    const mode = b.getAttribute('data-mode');
    const span = b.querySelector('span');
    if (span) span.textContent = mode === 'transit' ? L.transit : L.walk;
    b.classList.toggle('active', mode === preferredMode);
  });
  const startBtn = document.querySelector('#dir-start span');
  if (startBtn) startBtn.textContent = L.start;
  const closeBtn = document.getElementById('dir-close');
  if (closeBtn) closeBtn.textContent = L.close;

  document.getElementById('dir-backdrop')?.classList.add('open');
  document.getElementById('dir-sheet')?.classList.add('open');
  renderRoute(target);
}

function closeDirections() {
  document.getElementById('dir-backdrop')?.classList.remove('open');
  document.getElementById('dir-sheet')?.classList.remove('open');
}

function fmtM(m) {
  if (m == null) return '—';
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

function renderRoute(target) {
  const body = document.getElementById('dir-body');
  if (!body) return;
  const L = labels();
  body.innerHTML = `<p class="dir-meta">${L.calc}</p>`;

  const { lat, lng } = userPos();
  const query = target.query || target.label || '';

  if (preferredMode === 'walk') {
    let destLat = target.lat;
    let destLng = target.lng;
    if (destLat == null && target.stop) {
      destLat = target.stop.lat;
      destLng = target.stop.lng;
    }
    if (destLat == null) {
      const poi = findPoi(query);
      if (poi) {
        destLat = poi.lat;
        destLng = poi.lng;
      }
    }
    if (destLat == null) {
      body.innerHTML = `<p>${L.noRoute}</p>`;
      return;
    }
    const dM = haversineKm(lat, lng, destLat, destLng) * 1000;
    const min = Math.max(1, Math.round(dM / 80)); // ~4.8 km/h
    body.innerHTML =
      `<div class="dir-card">` +
      `<div class="dir-eta">~${min} min</div>` +
      `<div class="dir-meta">${fmtM(dM)} · ${L.walk}</div>` +
      `<ul class="dir-steps">` +
      `<li><span class="dir-badge">1</span><span>${L.walkTo} <strong>${esc(target.label || query)}</strong></span></li>` +
      `</ul></div>`;
    lastTarget = { ...target, lat: destLat, lng: destLng, walkOnly: true };
    return;
  }

  // TRANSIT
  const plan = planJourney(lat, lng, query);
  if (!plan && target.stop) {
    // force from stop
    const board = stopNearPoint(lat, lng);
    if (!board) {
      body.innerHTML = `<p>${L.noRoute}</p>`;
      return;
    }
    const walkToM = Math.round(board.distanceKm * 1000);
    const walkFromM = 0;
    const busKm = haversineKm(board.stop.lat, board.stop.lng, target.stop.lat, target.stop.lng);
    const busMin = Math.max(3, Math.round((busKm / 18) * 60));
    const walkMin = Math.max(1, Math.round(walkToM / 80));
    body.innerHTML = transitHtml(L, {
      boardName: board.stop.nome,
      alightName: target.stop.nome,
      walkToM,
      walkFromM,
      walkMin,
      busMin,
      stopsCount: null,
      nextInMin: null,
      query
    });
    lastTarget = { ...target, stop: target.stop, boardStop: board.stop };
    return;
  }

  if (!plan) {
    body.innerHTML = `<p>${L.noRoute}</p>`;
    return;
  }

  const walkMin = Math.max(1, Math.round(plan.walkToM / 80));
  const walkMin2 = Math.max(1, Math.round(plan.walkFromM / 80));
  const busMin =
    plan.nextInMin != null
      ? Math.max(3, Math.round(plan.stopsCount * 2.2))
      : Math.max(3, Math.round(plan.stopsCount * 2.2));
  const total = walkMin + busMin + walkMin2;

  body.innerHTML = transitHtml(L, {
    boardName: plan.boardStop.nome,
    alightName: plan.alightStop.nome,
    walkToM: plan.walkToM,
    walkFromM: plan.walkFromM,
    walkMin,
    walkMin2,
    busMin,
    total,
    stopsCount: plan.stopsCount,
    nextInMin: plan.nextInMin,
    query: plan.destLabel
  });
  lastTarget = {
    ...target,
    label: plan.destLabel,
    stop: plan.alightStop,
    boardStop: plan.boardStop,
    plan
  };
}

function transitHtml(L, p) {
  const total = p.total ?? p.walkMin + p.busMin + (p.walkMin2 || 0);
  const last = lastBusToward(p.query || '');
  let steps =
    `<li><span class="dir-badge">1</span><span>${L.walkTo} <strong>${esc(p.boardName)}</strong> (${fmtM(p.walkToM)} · ~${p.walkMin} min)</span></li>` +
    `<li><span class="dir-badge bus">${LINEA}</span><span>${L.busLine}` +
    (p.stopsCount != null ? ` · ${t('getOff', { n: p.stopsCount })}` : '') +
    (p.nextInMin != null ? ` · partenza ~${p.nextInMin} min` : '') +
    ` · ~${p.busMin} min</span></li>` +
    `<li><span class="dir-badge">3</span><span>${L.alight} <strong>${esc(p.alightName)}</strong></span></li>`;
  if (p.walkFromM > 40) {
    steps += `<li><span class="dir-badge">4</span><span>${L.walk} ${fmtM(p.walkFromM)} (~${p.walkMin2 || 1} min)</span></li>`;
  }
  let extra = '';
  if (last) {
    extra = `<div class="dir-meta" style="margin-top:8px">${L.last}: <strong>${esc(last.time)}</strong> → ${esc(
      last.place
    )}</div>`;
  }
  return (
    `<div class="dir-card">` +
    `<div class="dir-eta">~${total} min</div>` +
    `<div class="dir-meta">${L.total} · ${L.transit} · ${LINEA}</div>` +
    `<ul class="dir-steps">${steps}</ul>${extra}</div>`
  );
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function startLiveNav() {
  if (!lastTarget) return;
  closeDirections();
  // switch to map tab
  document.querySelector('#tab-bar [data-tab="map"]')?.click();
  try {
    const mapMod = await import('./map.js');
    const stop = lastTarget.stop || lastTarget.plan?.alightStop;
    if (stop && mapMod.startNavigation) {
      await mapMod.startNavigation(stop);
      return;
    }
    if (lastTarget.lat != null && mapMod.startNavigation) {
      // synthetic stop
      await mapMod.startNavigation({
        id: 'dest',
        nome: lastTarget.label || 'Destinazione',
        lat: lastTarget.lat,
        lng: lastTarget.lng
      });
    }
  } catch (e) {
    console.warn('[directions]', e);
  }
}

/** API pubblica */
export function showDirectionsToQuery(query, label) {
  openDirections({ query, label: label || query });
}

export function showDirectionsToStop(stop) {
  if (!stop) return;
  openDirections({
    query: stop.nome,
    label: stop.nome,
    stop,
    lat: stop.lat,
    lng: stop.lng
  });
}

function wireSheetButton() {
  const btn = document.getElementById('btn-nav-start');
  if (!btn || btn.dataset.dirBound === '1') return;
  btn.dataset.dirBound = '1';
  btn.textContent = getLang?.() === 'en' ? 'Directions' : getLang?.() === 'de' ? 'Route' : 'Come arrivo';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const sheet = document.getElementById('stop-sheet');
    const id = sheet?.dataset?.stopId;
    const stop = id ? getStopById(id) : null;
    if (stop) showDirectionsToStop(stop);
    else {
      const name = document.getElementById('sheet-stop-name')?.textContent;
      if (name) showDirectionsToQuery(name, name);
    }
  });
}

function wireSearchEnter() {
  window.addEventListener('tourist-take-me', (e) => {
    const q = e.detail?.query;
    if (q) showDirectionsToQuery(q);
  });
}

function boot() {
  ensureStyles();
  wireSheetButton();
  wireSearchEnter();
  // esponi per tabs / tourist
  window.__ischiaDirections = { showDirectionsToQuery, showDirectionsToStop };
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 500));
} else {
  setTimeout(boot, 500);
}
