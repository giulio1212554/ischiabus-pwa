// ============================================================
// IschiaBus – Application bootstrap
// ============================================================

import { STORAGE_KEYS, LINEA } from './config.js';
import { saveConsenso } from './supabase.js';
import { getSession, signIn, signUp, signOut, authUserLabel } from './auth.js';
import { loadStops, searchStops, getStopById, nearestStop, nearestBus, estimateEtaMinutes } from './stops.js';
import { initMap, renderStops, selectStop, startBusRefresh, showUserPosition, refreshBuses } from './map.js';
import { startTracking, stopTracking, isCurrentlyTracking, getElapsedSeconds, on as onTracking } from './tracking.js';
import {
  findScheduleForStop,
  nextDepartures,
  heroImageUrl,
  mapsLinks,
  nearbyIdeas,
  formatDistanceM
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

let currentUser = null;
let authMode = 'login';
let lastUserPos = null;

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
  document.querySelectorAll(`.nav-btn[data-screen="${name}"]`).forEach(b => b.classList.add('active'));
  if (name === 'map') setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  if (name === 'settings') updateAccountUI();
  if (name === 'track') updateTrackGate();
}

function updateAccountUI() {
  const logged = document.getElementById('account-logged');
  const guest = document.getElementById('account-guest');
  const emailEl = document.getElementById('settings-email');
  if (currentUser) {
    logged?.classList.remove('hidden');
    guest?.classList.add('hidden');
    if (emailEl) emailEl.textContent = authUserLabel(currentUser);
  } else {
    logged?.classList.add('hidden');
    guest?.classList.remove('hidden');
  }
}

function updateTrackGate() {
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  const gate = document.getElementById('track-login-gate');
  const tracking = isCurrentlyTracking();
  if (tracking && currentUser) {
    idle?.classList.add('hidden');
    gate?.classList.add('hidden');
    active?.classList.remove('hidden');
    return;
  }
  active?.classList.add('hidden');
  if (!currentUser) {
    idle?.classList.add('hidden');
    gate?.classList.remove('hidden');
  } else {
    gate?.classList.add('hidden');
    idle?.classList.remove('hidden');
  }
}

async function bootstrap() {
  try {
    const session = await getSession();
    if (session?.user) currentUser = session.user;
  } catch (_) {}
  const consenso = localStorage.getItem(STORAGE_KEYS.CONSENSO);
  if (consenso === null) showScreen('consent');
  else { showScreen('map'); bootMap(); }
}

function setAuthError(msg) {
  const err = document.getElementById('auth-error');
  const ok = document.getElementById('auth-ok');
  if (ok) { ok.classList.add('hidden'); ok.textContent = ''; }
  if (!err) return;
  if (!msg) { err.classList.add('hidden'); err.textContent = ''; }
  else { err.textContent = msg; err.classList.remove('hidden'); }
}

function setAuthOk(msg) {
  const err = document.getElementById('auth-error');
  const ok = document.getElementById('auth-ok');
  if (err) { err.classList.add('hidden'); err.textContent = ''; }
  if (!ok) return;
  ok.textContent = msg;
  ok.classList.remove('hidden');
}

function initAuthUI() {
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      authMode = tab.dataset.mode || 'login';
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const btn = document.getElementById('auth-submit');
      if (btn) btn.textContent = authMode === 'register' ? 'Registrati' : 'Accedi';
      setAuthError(''); setAuthOk('');
    });
  });

  document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email')?.value?.trim() || '';
    const password = document.getElementById('auth-password')?.value || '';
    const btn = document.getElementById('auth-submit');
    if (!email || password.length < 6) {
      setAuthError('Inserisci email e password (min. 6 caratteri).');
      return;
    }
    setAuthError(''); setAuthOk('');
    if (btn) { btn.disabled = true; btn.textContent = 'Attendi…'; }
    try {
      if (authMode === 'register') {
        const data = await signUp(email, password);
        if (data.session?.user) {
          currentUser = data.session.user;
          setAuthOk('Account creato.');
          updateAccountUI(); updateTrackGate();
        } else if (data.user) {
          setAuthOk('Account creato. Se richiesto, conferma l’email poi accedi.');
          authMode = 'login';
          document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.mode === 'login'));
        } else setAuthError('Registrazione non completata.');
      } else {
        const data = await signIn(email, password);
        currentUser = data.user;
        setAuthOk('Accesso effettuato.');
        updateAccountUI(); updateTrackGate();
      }
    } catch (err) {
      const msg = err?.message || 'Errore';
      if (/Invalid login credentials/i.test(msg)) setAuthError('Email o password non corretti.');
      else if (/already registered/i.test(msg)) setAuthError('Email già registrata. Usa Accedi.');
      else if (/Email not confirmed/i.test(msg)) setAuthError('Conferma prima l’email.');
      else setAuthError(msg);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = authMode === 'register' ? 'Registrati' : 'Accedi';
      }
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    try {
      if (isCurrentlyTracking()) await stopTracking(ANON_ID, 'logout');
      await signOut();
    } catch (_) {}
    currentUser = null;
    updateAccountUI(); updateTrackGate();
  });

  document.getElementById('btn-go-login')?.addEventListener('click', () => showScreen('settings'));
}

function initConsent() {
  document.getElementById('btn-consent-yes')?.addEventListener('click', async () => {
    localStorage.setItem(STORAGE_KEYS.CONSENSO, 'true');
    try { await saveConsenso(ANON_ID, true); } catch (_) {}
    showScreen('map'); bootMap();
  });
  document.getElementById('btn-consent-no')?.addEventListener('click', async () => {
    localStorage.setItem(STORAGE_KEYS.CONSENSO, 'false');
    try { await saveConsenso(ANON_ID, false); } catch (_) {}
    showScreen('map'); bootMap();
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
  locateNearestStop();
}

function locateNearestStop() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      lastUserPos = { lat: latitude, lng: longitude };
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
    if (!q.trim()) { results.classList.remove('open'); results.innerHTML = ''; return; }
    results.innerHTML = matches.length === 0
      ? '<div class="search-item muted">Nessuna fermata trovata</div>'
      : matches.map(s => `<div class="search-item" data-id="${s.id}"><span class="dot"></span>${s.nome}</div>`).join('');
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
      let dist = null;
      if (lastUserPos) {
        dist = Math.round(haversineFromUser(stop) * 1000);
      }
      openStopDetail(stop, dist);
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) results.classList.remove('open');
  });
}

function haversineFromUser(stop) {
  if (!lastUserPos) return null;
  const R = 6371;
  const dLat = (stop.lat - lastUserPos.lat) * Math.PI / 180;
  const dLon = (stop.lng - lastUserPos.lng) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lastUserPos.lat * Math.PI / 180) * Math.cos(stop.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function openStopDetail(stop, userDistanceM) {
  const sheet = document.getElementById('stop-sheet');
  if (!sheet || !stop) return;

  document.getElementById('sheet-stop-name').textContent = stop.nome || 'Fermata';

  // distanza
  let distM = userDistanceM;
  if (distM == null && lastUserPos) {
    distM = Math.round(haversineFromUser(stop) * 1000);
  }
  const meta = document.getElementById('sheet-meta');
  if (meta) {
    const dStr = formatDistanceM(distM);
    meta.textContent = dStr ? `Linea ${LINEA} · ${dStr}` : `Linea ${LINEA}`;
  }

  // hero mappa + link Maps / Street View
  const hero = document.getElementById('sheet-hero-img');
  if (hero && stop.lat != null) {
    hero.src = heroImageUrl(stop.lat, stop.lng);
    hero.alt = stop.nome || 'Fermata';
  }
  const links = mapsLinks(stop.lat, stop.lng);
  const aMaps = document.getElementById('sheet-link-maps');
  const aStreet = document.getElementById('sheet-link-street');
  if (aMaps) aMaps.href = links.maps;
  if (aStreet) aStreet.href = links.street;

  // orari EAV
  const schedEl = document.getElementById('sheet-schedule');
  const sched = findScheduleForStop(stop);
  if (schedEl) {
    if (sched?.o?.length) {
      const next = nextDepartures(sched.o, 8);
      schedEl.innerHTML = next.map(t => `<span class="time-chip">${t}</span>`).join('');
    } else {
      schedEl.innerHTML = '<span class="muted">Orari non disponibili per questa fermata</span>';
    }
  }

  // dintorni
  const nearEl = document.getElementById('sheet-nearby');
  if (nearEl) {
    const ideas = nearbyIdeas(stop.lat, stop.lng, stop.nome);
    nearEl.innerHTML = ideas.map(i => `<li>${i}</li>`).join('');
  }

  const live = document.getElementById('sheet-live');
  if (live) live.textContent = 'Aggiornamento bus…';

  sheet.classList.add('open');
  sheet.dataset.stopId = String(stop.id);

  if (sheetRefreshTimer) clearInterval(sheetRefreshTimer);
  const tick = async () => {
    if (!sheet.classList.contains('open')) {
      clearInterval(sheetRefreshTimer);
      sheetRefreshTimer = null;
      return;
    }
    try {
      await refreshBuses();
      const { fetchPosizioniBus } = await import('./supabase.js');
      const { POSITION_MAX_AGE_SEC } = await import('./config.js');
      const positions = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC);
      const n = nearestBus(stop, positions);
      if (!live) return;
      if (!n) live.textContent = 'Nessun bus tracciato al momento';
      else {
        const m = Math.round(n.distanceKm * 1000);
        const speed = n.bus.velocita;
        const eta = estimateEtaMinutes(n.distanceKm, speed);
        const ageSec = Math.round((Date.now() - new Date(n.bus.updated_at).getTime()) / 1000);
        live.textContent = `Bus live a ${m} m` +
          (eta != null ? ` · ~${eta} min` : '') +
          (speed > 0 ? ` · ${speed} km/h` : '') +
          ` · GPS ${ageSec}s fa`;
      }
    } catch (_) {
      if (live) live.textContent = 'Nessun bus tracciato al momento';
    }
  };
  tick();
  sheetRefreshTimer = setInterval(tick, 1000);
}

document.getElementById('sheet-close')?.addEventListener('click', () => {
  document.getElementById('stop-sheet')?.classList.remove('open');
  if (sheetRefreshTimer) { clearInterval(sheetRefreshTimer); sheetRefreshTimer = null; }
});

window.addEventListener('stop-selected', (e) => {
  if (e.detail) {
    let dist = null;
    if (lastUserPos) dist = Math.round(haversineFromUser(e.detail) * 1000);
    openStopDetail(e.detail, dist);
  }
});

function initTrackingUI() {
  const btnStart = document.getElementById('btn-start-track');
  const btnStop = document.getElementById('btn-stop-track');
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  const timerEl = document.getElementById('track-timer');
  let timerInterval = null;

  btnStart?.addEventListener('click', async () => {
    if (!currentUser) { updateTrackGate(); showScreen('settings'); return; }
    if (localStorage.getItem(STORAGE_KEYS.CONSENSO) !== 'true') {
      alert('Per tracciare attiva “Aiuta con il tracciamento” in Impostazioni.');
      showScreen('settings');
      return;
    }
    try { await startTracking(ANON_ID); } catch (_) {}
  });

  btnStop?.addEventListener('click', async () => { await stopTracking(ANON_ID, 'manual'); });

  onTracking('onStart', () => {
    idle?.classList.add('hidden');
    document.getElementById('track-login-gate')?.classList.add('hidden');
    active?.classList.remove('hidden');
    timerInterval = setInterval(() => {
      const s = getElapsedSeconds();
      if (timerEl) timerEl.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }, 1000);
  });

  onTracking('onStop', () => {
    if (timerInterval) clearInterval(timerInterval);
    if (timerEl) timerEl.textContent = '00:00';
    updateTrackGate();
  });

  onTracking('onError', (err) => {
    if (err.code === 'PERMISSION_DENIED') alert('Permesso posizione negato.');
  });

  onTracking('onPosition', (coords) => {
    lastUserPos = { lat: coords.latitude, lng: coords.longitude };
    showUserPosition(coords.latitude, coords.longitude);
    const near = nearestStop(coords.latitude, coords.longitude);
    if (near) {
      const hint = document.querySelector('#track-active .hint');
      if (hint) hint.textContent = `Fermata più vicina: ${near.stop.nome} (${near.distanceM} m).`;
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
  initAuthUI();
  initConsent();
  initSearch();
  initTrackingUI();
  initSettings();
  initNav();
  registerSW();
  bootstrap();
});
