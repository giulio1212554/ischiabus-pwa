// SkyBus – bootstrap
import { loadStops, getStops, searchStops, haversineKm, nearestStop } from './stops.js';
import { initMap, renderStops, selectStop, setUserPosition, getUserPosition, showRouteToStop, clearRoute, startBusRefresh } from './map.js';
import { findScheduleForStop, nextDepartures, walkDirectionsText, walkMinutes } from './stop-detail.js';

let currentStop = null;
let mapReady = false;

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.screen === id.replace('screen-', ''));
  });
  if (id === 'screen-map' && mapReady) {
    setTimeout(() => {
      const m = document.getElementById('map');
      if (m) window.dispatchEvent(new Event('resize'));
    }, 50);
  }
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
    btn.addEventListener('click', () => {
      const scr = btn.dataset.screen;
      showScreen('screen-' + scr);
    });
  });
}

function setupTrack() {
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  const timerEl = document.getElementById('track-timer');
  let t0 = null;
  let interval = null;

  document.getElementById('btn-start-track')?.addEventListener('click', () => {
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

function requestGeo() {
  if (!navigator.geolocation) return;
  navigator.geolocation.watchPosition(
    (pos) => {
      setUserPosition(pos.coords.latitude, pos.coords.longitude);
    },
    () => {},
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
  );
}

async function boot() {
  const splashMin = new Promise(r => setTimeout(r, 1800));

  setupNav();
  setupSearch();
  setupTrack();
  document.getElementById('sheet-close')?.addEventListener('click', closeStopDetail);
  document.getElementById('btn-directions')?.addEventListener('click', onDirections);
  document.addEventListener('stop-selected', (e) => openStopDetail(e.detail));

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
}

boot();
