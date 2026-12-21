// ============================================================
// IschiaBus – Application bootstrap
// ============================================================

import { STORAGE_KEYS, LINEA } from './config.js';
import { saveConsenso } from './supabase.js';
import { loadStops, searchStops, getStopById, haversineKm } from './stops.js';
import { initMap, renderStops, selectStop, startBusRefresh, recenter, showUserPosition, showRouteToStop } from './map.js';
import { startTracking, stopTracking, isCurrentlyTracking, getElapsedSeconds, on as onTracking } from './tracking.js';
import {
  findScheduleForStop,
  nextDepartures,
  heroImageUrl,
  nearbyIdeas,
  formatDistanceM,
  walkDirectionsText
} from './stop-detail.js';

function getAnonId() {
  let id = localStorage.getItem(STORAGE_KEYS.ANON_ID);
  if (!id) {
    id = (crypto.randomUUID)
      ? crypto.randomUUID()
      : 'anon-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(STORAGE_KEYS.ANON_ID, id);
  }
  return id;
}
const ANON_ID = getAnonId();

const screens = {
  consent: document.getElementById('screen-consent'),
  map: document.getElementById('screen-map'),
  track: document.getElementById('screen-track'),
  settings: document.getElementById('screen-settings')
};

function showScreen(name) {
  Object.values(screens).forEach(el => el?.classList.remove('active'));
  screens[name]?.classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const nav = document.querySelector(`.nav-btn[data-screen="${name}"]`);
  if (nav) nav.classList.add('active');
  if (name === 'map') {
    setTimeout(() => {
      const m = document.getElementById('map');
      if (m) window.dispatchEvent(new Event('resize'));
    }, 50);
  }
}

function initConsent() {
  const consenso = localStorage.getItem(STORAGE_KEYS.CONSENSO);
  if (consenso === null) showScreen('consent');
  else { showScreen('map'); bootMap(); }

  document.getElementById('btn-consent-yes')?.addEventListener('click', async () => {
    localStorage.setItem(STORAGE_KEYS.CONSENSO, 'true');
    try { await saveConsenso(ANON_ID, true); } catch (_) {}
    showScreen('map');
    bootMap();
  });

  document.getElementById('btn-consent-no')?.addEventListener('click', async () => {
    localStorage.setItem(STORAGE_KEYS.CONSENSO, 'false');
    try { await saveConsenso(ANON_ID, false); } catch (_) {}
    showScreen('map');
    bootMap();
  });
}

let mapReady = false;
async function bootMap() {
  if (mapReady) return;
  mapReady = true;
  initMap('map');
  await loadStops();
  renderStops();
  startBusRefresh();
  requestUserPositionOnce();
}

function initSearch() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  if (!input || !results) return;

  input.addEventListener('input', () => {
    const q = input.value;
    const matches = searchStops(q);
    if (!q.trim()) {
      results.classList.remove('open');
      results.innerHTML = '';
      return;
    }
    results.innerHTML = matches.length === 0
      ? '<div class="search-item muted">Nessuna fermata trovata</div>'
      : matches.map(s => `<div class="search-item" data-id="${s.id}"><span class="dot"></span>${s.nome}</div>`).join('');
    results.classList.add('open');
  });

  results.addEventListener('click', (e) => {
    const item = e.target.closest('.search-item');
    if (!item?.dataset.id) return;
    const stop = getStopById(Number(item.dataset.id) || item.dataset.id);
    if (stop) {
      selectStop(stop.id);
      input.value = stop.nome;
      results.classList.remove('open');
      openStopDetail(stop);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) results.classList.remove('open');
  });
}

let lastUserPos = null;

function requestUserPositionOnce() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      lastUserPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      showUserPosition(lastUserPos.lat, lastUserPos.lng);
    },
    () => {},
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

function openStopDetail(stop) {
  const sheet = document.getElementById('stop-sheet');
  if (!sheet || !stop) return;

  sheet.dataset.stopId = stop.id;
  document.getElementById('sheet-stop-name').textContent = stop.nome || 'Fermata';

  const heroImg = document.getElementById('sheet-hero-img');
  if (heroImg && stop.lat != null && stop.lng != null) {
    heroImg.src = heroImageUrl(stop.lat, stop.lng, stop.nome);
    heroImg.alt = stop.nome || 'Fermata';
  }

  const distEl = document.getElementById('sheet-distance');
  const walkSum = document.getElementById('sheet-walk-summary');
  const walkDet = document.getElementById('sheet-walk-detail');

  function fillDistanceAndWalk() {
    let m = null;
    if (lastUserPos && stop.lat != null) {
      m = haversineKm(lastUserPos.lat, lastUserPos.lng, stop.lat, stop.lng) * 1000;
    }
    if (distEl) distEl.textContent = m != null ? (formatDistanceM(m) || '') : '';
    const walk = walkDirectionsText(m);
    if (walkSum) walkSum.textContent = walk.summary;
    if (walkDet) walkDet.textContent = walk.detail;
  }

  fillDistanceAndWalk();
  if (!lastUserPos) {
    requestUserPositionOnce();
    setTimeout(() => {
      if (sheet.classList.contains('open') && sheet.dataset.stopId == stop.id) fillDistanceAndWalk();
    }, 2500);
  }

  const orariEl = document.getElementById('sheet-orari');
  if (orariEl) {
    const sched = findScheduleForStop(stop);
    const times = sched ? nextDepartures(sched.o, 8) : [];
    orariEl.innerHTML = times.length
      ? times.map((t, i) => `<span class="chip${i === 0 ? ' next' : ''}">${t}</span>`).join('')
      : '<span class="muted">Orari non disponibili per questa fermata</span>';
  }

  const nearbyEl = document.getElementById('sheet-nearby');
  if (nearbyEl) {
    nearbyEl.innerHTML = nearbyIdeas(stop.lat, stop.lng, stop.nome).map(txt => `<li>${txt}</li>`).join('');
  }

  const btnRoute = document.getElementById('btn-show-route');
  if (btnRoute) {
    btnRoute.onclick = () => {
      if (!lastUserPos) {
        requestUserPositionOnce();
        alert('Attiva la posizione per vedere il percorso sulla mappa.');
        return;
      }
      showRouteToStop(lastUserPos.lat, lastUserPos.lng, stop.lat, stop.lng, stop.id);
      sheet.classList.remove('open');
    };
  }

  sheet.classList.add('open');
}

document.getElementById('sheet-close')?.addEventListener('click', () => {
  document.getElementById('stop-sheet')?.classList.remove('open');
});

window.addEventListener('stop-selected', (e) => {
  if (e.detail) openStopDetail(e.detail);
});

function initTrackingUI() {
  const btnStart = document.getElementById('btn-start-track');
  const btnStop = document.getElementById('btn-stop-track');
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  const timerEl = document.getElementById('track-timer');
  let timerInterval = null;

  btnStart?.addEventListener('click', async () => {
    if (localStorage.getItem(STORAGE_KEYS.CONSENSO) !== 'true') {
      alert('Per tracciare devi prima accettare di aiutare. Vai in Impostazioni.');
      return;
    }
    try { await startTracking(ANON_ID); } catch (_) {}
  });

  btnStop?.addEventListener('click', async () => {
    await stopTracking(ANON_ID, 'manual');
  });

  onTracking('onStart', () => {
    idle?.classList.add('hidden');
    active?.classList.remove('hidden');
    timerInterval = setInterval(() => {
      const s = getElapsedSeconds();
      if (timerEl) timerEl.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }, 1000);
  });

  onTracking('onStop', () => {
    idle?.classList.remove('hidden');
    active?.classList.add('hidden');
    if (timerInterval) clearInterval(timerInterval);
    if (timerEl) timerEl.textContent = '00:00';
  });

  onTracking('onError', (err) => {
    if (err.code === 'PERMISSION_DENIED') alert('Permesso posizione negato.');
  });

  onTracking('onPosition', (coords) => {
    lastUserPos = { lat: coords.latitude, lng: coords.longitude };
    showUserPosition(coords.latitude, coords.longitude);
  });
}

function initSettings() {
  const toggle = document.getElementById('consent-toggle');
  if (toggle) {
    toggle.checked = localStorage.getItem(STORAGE_KEYS.CONSENSO) === 'true';
    toggle.addEventListener('change', async () => {
      const val = toggle.checked;
      localStorage.setItem(STORAGE_KEYS.CONSENSO, String(val));
      try { await saveConsenso(ANON_ID, val); } catch (_) {}
      if (!val && isCurrentlyTracking()) await stopTracking(ANON_ID, 'revoked');
    });
  }
}

function initNav() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const screen = btn.dataset.screen;
      if (screen) showScreen(screen);
      if (screen === 'map' && !mapReady) bootMap();
    });
  });
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initConsent();
  initSearch();
  initTrackingUI();
  initSettings();
  initNav();
  registerSW();
});
