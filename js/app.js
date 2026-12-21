// ============================================================
// IschiaBus – Application bootstrap
// ============================================================

import { STORAGE_KEYS, LINEA } from './config.js';
import { saveConsenso } from './supabase.js';
import { loadStops, searchStops, getStopById, nearestStop, nearestBus, estimateEtaMinutes, haversineKm } from './stops.js';
import { initMap, renderStops, selectStop, startBusRefresh, recenter, showUserPosition, getSelectedStopId, refreshBuses } from './map.js';
import { startTracking, stopTracking, isCurrentlyTracking, getElapsedSeconds, on as onTracking } from './tracking.js';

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
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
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
let sheetRefreshTimer = null;

async function bootMap() {
  if (mapReady) return;
  mapReady = true;
  initMap('map');
  await loadStops();
  renderStops();
  startBusRefresh();
  // GPS utente → fermata più vicina
  locateNearestStop();
}

function locateNearestStop() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      showUserPosition(latitude, longitude);
      const near = nearestStop(latitude, longitude);
      if (near) {
        selectStop(near.stop.id);
        openStopDetail(near.stop, near.distanceM);
        const input = document.getElementById('search-input');
        if (input) input.value = near.stop.nome || '';
      }
    },
    () => {},
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
  );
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
    const stop = getStopById(item.dataset.id);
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

function openStopDetail(stop, userDistanceM) {
  const sheet = document.getElementById('stop-sheet');
  if (!sheet) return;
  document.getElementById('sheet-stop-name').textContent = stop.nome || 'Fermata';

  // meta: distanza utente se nota
  let meta = document.getElementById('sheet-meta');
  if (!meta) {
    meta = document.createElement('div');
    meta.id = 'sheet-meta';
    meta.className = 'meta';
    const h2 = document.getElementById('sheet-stop-name');
    h2?.insertAdjacentElement('afterend', meta);
  }
  meta.textContent = userDistanceM != null
    ? `Linea ${LINEA} · a ${userDistanceM} m da te`
    : `Linea ${LINEA}`;

  // live bus info
  let live = document.getElementById('sheet-live');
  if (!live) {
    live = document.createElement('div');
    live.id = 'sheet-live';
    live.className = 'meta';
    meta.insertAdjacentElement('afterend', live);
  }
  live.textContent = 'Aggiornamento…';

  sheet.classList.add('open');
  sheet.dataset.stopId = String(stop.id);

  // Aggiorna ogni 1 secondo mentre il sheet è aperto
  if (sheetRefreshTimer) clearInterval(sheetRefreshTimer);
  const tick = async () => {
    if (!sheet.classList.contains('open')) {
      clearInterval(sheetRefreshTimer);
      sheetRefreshTimer = null;
      return;
    }
    try {
      await refreshBuses();
      // refreshBuses aggiorna i popup; leggiamo di nuovo nearest
      const { fetchPosizioniBus } = await import('./supabase.js');
      const { POSITION_MAX_AGE_SEC } = await import('./config.js');
      const positions = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC);
      const n = nearestBus(stop, positions);
      if (!n) {
        live.textContent = 'Nessun bus tracciato al momento';
      } else {
        const m = Math.round(n.distanceKm * 1000);
        const speed = n.bus.velocita;
        const eta = estimateEtaMinutes(n.distanceKm, speed);
        const ageSec = Math.round((Date.now() - new Date(n.bus.updated_at).getTime()) / 1000);
        live.textContent = `Bus a ${m} m` +
          (eta != null ? ` · ~${eta} min` : '') +
          (speed > 0 ? ` · ${speed} km/h` : '') +
          ` · GPS ${ageSec}s fa`;
      }
    } catch (_) {
      live.textContent = 'Nessun bus tracciato al momento';
    }
  };
  tick();
  sheetRefreshTimer = setInterval(tick, 1000);
}

document.getElementById('sheet-close')?.addEventListener('click', () => {
  document.getElementById('stop-sheet')?.classList.remove('open');
  if (sheetRefreshTimer) {
    clearInterval(sheetRefreshTimer);
    sheetRefreshTimer = null;
  }
});

// click fermata sulla mappa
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
    const near = nearestStop(coords.latitude, coords.longitude);
    if (near) {
      // aggiorna hint sulla schermata tracking se presente
      const hint = document.querySelector('#track-active .hint');
      if (hint) {
        hint.textContent = `Fermata più vicina: ${near.stop.nome} (${near.distanceM} m). Posizione anonima.`;
      }
    }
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
