// ============================================================
// IschiaBus – Application bootstrap
// ============================================================

import { STORAGE_KEYS, LINEA } from './config.js';
import { saveConsenso } from './supabase.js';
import { loadStops, searchStops, getStopById } from './stops.js';
import { initMap, renderStops, selectStop, startBusRefresh, recenter, showUserPosition } from './map.js';
import { startTracking, stopTracking, isCurrentlyTracking, getElapsedSeconds, on as onTracking } from './tracking.js';
import { requestNotificationPermission, checkProximity, getNotifyDistances } from './notifications.js';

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
      window.dispatchEvent(new Event('resize'));
    }, 50);
  }
}

function initConsent() {
  const consenso = localStorage.getItem(STORAGE_KEYS.CONSENSO);
  if (consenso === null) {
    showScreen('consent');
  } else {
    showScreen('map');
    bootMap();
  }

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
    if (matches.length === 0) {
      results.innerHTML = '<div class="search-item muted">Nessuna fermata trovata</div>';
    } else {
      results.innerHTML = matches.map(s =>
        `<div class="search-item" data-id="${s.id}"><span class="dot"></span>${s.nome}</div>`
      ).join('');
    }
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

function openStopDetail(stop) {
  const sheet = document.getElementById('stop-sheet');
  if (!sheet) return;
  document.getElementById('sheet-stop-name').textContent = stop.nome || 'Fermata';
  sheet.classList.add('open');
  sheet.dataset.stopId = stop.id;
}

document.getElementById('sheet-close')?.addEventListener('click', () => {
  document.getElementById('stop-sheet')?.classList.remove('open');
});

function initTrackingUI() {
  const btnStart = document.getElementById('btn-start-track');
  const btnStop = document.getElementById('btn-stop-track');
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  const timerEl = document.getElementById('track-timer');

  let timerInterval = null;

  btnStart?.addEventListener('click', async () => {
    const consenso = localStorage.getItem(STORAGE_KEYS.CONSENSO);
    if (consenso !== 'true') {
      alert('Per tracciare devi prima accettare di aiutare. Vai in Impostazioni.');
      return;
    }
    try {
      await startTracking(ANON_ID);
    } catch (_) {}
  });

  btnStop?.addEventListener('click', async () => {
    await stopTracking(ANON_ID, 'manual');
  });

  onTracking('onStart', () => {
    idle?.classList.add('hidden');
    active?.classList.remove('hidden');
    timerInterval = setInterval(() => {
      const s = getElapsedSeconds();
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      if (timerEl) timerEl.textContent = `${mm}:${ss}`;
    }, 1000);
  });

  onTracking('onStop', () => {
    idle?.classList.remove('hidden');
    active?.classList.add('hidden');
    if (timerInterval) clearInterval(timerInterval);
    if (timerEl) timerEl.textContent = '00:00';
  });

  onTracking('onError', (err) => {
    if (err.code === 'PERMISSION_DENIED') {
      alert('Permesso posizione negato. Abilitalo nelle impostazioni del browser/telefono.');
    } else {
      console.warn('[track]', err);
    }
  });

  onTracking('onPosition', (coords) => {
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
      if (!val && isCurrentlyTracking()) {
        await stopTracking(ANON_ID, 'revoked');
      }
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

  document.getElementById('btn-recenter')?.addEventListener('click', recenter);
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js')
      .then(reg => console.log('[sw] registered', reg.scope))
      .catch(err => console.warn('[sw]', err));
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
