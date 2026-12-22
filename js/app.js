// SkyBus – bootstrap (mappa + account + indicazioni)
import { loadStops, getStops, searchStops, haversineKm } from './stops.js';
import { initMap, renderStops, selectStop, setUserPosition, getUserPosition, showRouteToStop, clearRoute, startBusRefresh } from './map.js';
import { findScheduleForStop, nextDepartures, walkDirectionsText } from './stop-detail.js';
import { getUser, signIn, signUp, signOut, authUserLabel } from './auth.js';

let currentStop = null;
let mapReady = false;
let currentUser = null;
let authMode = 'login';

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.screen === id.replace('screen-', ''));
  });
  if (id === 'screen-map' && mapReady) {
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  }
  if (id === 'screen-track') updateTrackGate();
  if (id === 'screen-settings') refreshAccountUI();
}

function openStopDetail(stop) {
  currentStop = stop;
  selectStop(stop.id);
  clearRoute();

  document.getElementById('sheet-stop-name').textContent = stop.nome || stop.name || 'Fermata';
  document.getElementById('sheet-meta').textContent = 'Linea 198 · Circolare Sinistra';

  const user = getUserPosition();
  let distM = null;
  if (user) {
    distM = Math.round(haversineKm(user.lat, user.lng, stop.lat, stop.lng) * 1000);
  }
  document.getElementById('sheet-distance').textContent = walkDirectionsText(distM);
  document.getElementById('walk-summary').textContent = walkDirectionsText(distM);
  document.getElementById('walk-steps').innerHTML = '';

  const sched = findScheduleForStop(stop);
  const chips = document.getElementById('sheet-schedule');
  chips.innerHTML = '';
  const deps = nextDepartures(sched, 8);
  if (deps.length === 0) {
    chips.innerHTML = '<span>Orari non disponibili per questa fermata</span>';
  } else {
    for (const d of deps) {
      const sp = document.createElement('span');
      sp.textContent = d.time;
      if (d.next) sp.classList.add('next');
      chips.appendChild(sp);
    }
  }
  document.getElementById('stop-sheet').classList.add('open');
}

function closeStopDetail() {
  document.getElementById('stop-sheet').classList.remove('open');
  currentStop = null;
  clearRoute();
}

async function onDirections() {
  if (!currentStop) return;
  const user = getUserPosition();
  if (!user) {
    document.getElementById('walk-summary').textContent = 'Attiva la posizione GPS per le indicazioni';
    return;
  }
  const btn = document.getElementById('btn-directions');
  btn.disabled = true;
  btn.textContent = 'Calcolo percorso...';
  const info = await showRouteToStop(currentStop);
  btn.disabled = false;
  btn.textContent = 'Mostra percorso';
  if (info) {
    document.getElementById('walk-summary').textContent =
      `${info.distanceM} m · circa ${info.durationMin} min a piedi`;
    const ol = document.getElementById('walk-steps');
    ol.innerHTML = '';
    for (const s of info.steps || []) {
      const li = document.createElement('li');
      li.textContent = s;
      ol.appendChild(li);
    }
  }
}

function setupSearch() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  if (!input) return;
  input.addEventListener('input', () => {
    const q = input.value;
    const list = searchStops(q);
    results.innerHTML = '';
    if (!q.trim() || list.length === 0) {
      results.classList.remove('open');
      return;
    }
    for (const s of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = s.nome || s.name;
      b.addEventListener('click', () => {
        input.value = '';
        results.classList.remove('open');
        openStopDetail(s);
      });
      results.appendChild(b);
    }
    results.classList.add('open');
  });
}

function setupNav() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => showScreen('screen-' + btn.dataset.screen));
  });
}

function updateTrackGate() {
  const gate = document.getElementById('track-login-gate');
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  if (!gate || !idle) return;
  if (!currentUser) {
    gate.classList.remove('hidden');
    idle.classList.add('hidden');
    active?.classList.add('hidden');
  } else {
    gate.classList.add('hidden');
    if (!active || active.classList.contains('hidden')) {
      idle.classList.remove('hidden');
    }
  }
}

function setupTrack() {
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  const timerEl = document.getElementById('track-timer');
  let t0 = null;
  let interval = null;

  document.getElementById('btn-go-login')?.addEventListener('click', () => {
    showScreen('screen-settings');
  });

  document.getElementById('btn-start-track')?.addEventListener('click', () => {
    if (!currentUser) {
      updateTrackGate();
      return;
    }
    idle.classList.add('hidden');
    active.classList.remove('hidden');
    t0 = Date.now();
    interval = setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      timerEl.textContent = `${mm}:${ss}`;
    }, 1000);
  });
  document.getElementById('btn-stop-track')?.addEventListener('click', () => {
    active.classList.add('hidden');
    idle.classList.remove('hidden');
    if (interval) clearInterval(interval);
    timerEl.textContent = '00:00';
  });
}

function refreshAccountUI() {
  const logged = document.getElementById('account-logged');
  const guest = document.getElementById('account-guest');
  const emailEl = document.getElementById('settings-email');
  if (!logged || !guest) return;
  if (currentUser) {
    logged.classList.remove('hidden');
    guest.classList.add('hidden');
    if (emailEl) emailEl.textContent = authUserLabel(currentUser);
  } else {
    logged.classList.add('hidden');
    guest.classList.remove('hidden');
  }
}

function setupAuth() {
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      authMode = tab.dataset.mode || 'login';
      const submit = document.getElementById('auth-submit');
      if (submit) submit.textContent = authMode === 'register' ? 'Registrati' : 'Accedi';
      document.getElementById('auth-error')?.classList.add('hidden');
      document.getElementById('auth-ok')?.classList.add('hidden');
    });
  });

  document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email')?.value || '';
    const password = document.getElementById('auth-password')?.value || '';
    const errEl = document.getElementById('auth-error');
    const okEl = document.getElementById('auth-ok');
    errEl?.classList.add('hidden');
    okEl?.classList.add('hidden');
    try {
      if (authMode === 'register') {
        await signUp(email, password);
        if (okEl) {
          okEl.textContent = 'Registrato. Controlla email se richiesta conferma, poi accedi.';
          okEl.classList.remove('hidden');
        }
      } else {
        await signIn(email, password);
        currentUser = await getUser();
        refreshAccountUI();
        updateTrackGate();
        if (okEl) {
          okEl.textContent = 'Accesso effettuato';
          okEl.classList.remove('hidden');
        }
      }
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Errore autenticazione';
        errEl.classList.remove('hidden');
      }
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    try {
      await signOut();
    } catch (_) {}
    currentUser = null;
    refreshAccountUI();
    updateTrackGate();
  });
}

function requestGeo() {
  if (!navigator.geolocation) return;
  navigator.geolocation.watchPosition(
    (pos) => setUserPosition(pos.coords.latitude, pos.coords.longitude),
    () => {},
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
  );
}

async function boot() {
  const splashMin = new Promise(r => setTimeout(r, 1800));

  setupNav();
  setupSearch();
  setupTrack();
  setupAuth();
  document.getElementById('sheet-close')?.addEventListener('click', closeStopDetail);
  document.getElementById('btn-directions')?.addEventListener('click', onDirections);
  document.addEventListener('stop-selected', (e) => openStopDetail(e.detail));

  try {
    currentUser = await getUser();
  } catch (_) {
    currentUser = null;
  }

  try {
    await loadStops();
  } catch (e) {
    console.warn(e);
  }

  await splashMin;

  document.getElementById('screen-splash')?.classList.remove('active');
  showScreen('screen-map');

  initMap('map');
  mapReady = true;
  renderStops(getStops());
  startBusRefresh();
  requestGeo();
  refreshAccountUI();
}

boot();
