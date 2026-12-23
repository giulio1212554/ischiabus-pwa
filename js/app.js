// ============================================================
// IschiaBus – Application bootstrap (one-page + hamburger)
// ============================================================

import { STORAGE_KEYS, LINEA } from './config.js';
import { saveConsenso } from './supabase.js';
import { getSession, signIn, signUp, signOut, authUserLabel } from './auth.js';
import { loadStops, searchStops, getStopById, nearestStop, nearestBus, estimateEtaMinutes } from './stops.js';
import { initMap, renderStops, selectStop, startBusRefresh, showUserPosition, refreshBuses, startNavigation, stopNavigation } from './map.js';
import { startTracking, stopTracking, isCurrentlyTracking, getElapsedSeconds, on as onTracking } from './tracking.js';
import {
  findScheduleForStop,
  nextDepartures,
  heroImageUrl,
  mapsLinks,
  nearbyIdeas,
  formatDistanceM
} from './stop-detail.js';
import { requestNotificationPermission, checkProximity, toggleAlerts, isAlertsEnabled, startAlertWatch, enableAlerts } from './notifications.js';
import { initChatbot } from './chatbot.js';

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
let sheetRefreshTimer = null;

const screens = {
  consent: document.getElementById('screen-consent'),
  map: document.getElementById('screen-map')
};

function openMenu() {
  document.getElementById('menu-drawer')?.classList.add('open');
  const bd = document.getElementById('menu-backdrop');
  if (bd) bd.hidden = false;
  document.getElementById('menu-drawer')?.setAttribute('aria-hidden', 'false');
  updateTrackGate();
  refreshAccountUI();
}

function closeMenu() {
  document.getElementById('menu-drawer')?.classList.remove('open');
  const bd = document.getElementById('menu-backdrop');
  if (bd) bd.hidden = true;
  document.getElementById('menu-drawer')?.setAttribute('aria-hidden', 'true');
}

function showScreen(name) {
  if (name === 'consent') {
    screens.consent?.classList.add('active');
    return;
  }
  screens.consent?.classList.remove('active');
  screens.map?.classList.add('active');
  if (name === 'track' || name === 'settings') openMenu();
  setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
}

function updateTrackGate() {
  const gate = document.getElementById('track-login-gate');
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  if (!gate || !idle) return;
  const tracking = isCurrentlyTracking();
  if (!currentUser) {
    gate.classList.remove('hidden');
    idle.classList.add('hidden');
    active?.classList.add('hidden');
  } else {
    gate.classList.add('hidden');
    if (tracking) {
      idle.classList.add('hidden');
      active?.classList.remove('hidden');
    } else {
      idle.classList.remove('hidden');
      active?.classList.add('hidden');
    }
  }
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

function initAuthUI() {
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
        const session = await getSession();
        currentUser = session?.user || null;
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
    try { await signOut(); } catch (_) {}
    currentUser = null;
    refreshAccountUI();
    updateTrackGate();
  });

  document.getElementById('btn-go-login')?.addEventListener('click', () => {
    openMenu();
    document.getElementById('account-card')?.scrollIntoView({ behavior: 'smooth' });
  });
}

function initConsent() {
  const yes = document.getElementById('btn-consent-yes');
  const no = document.getElementById('btn-consent-no');
  const toggle = document.getElementById('consent-toggle');

  const done = localStorage.getItem(STORAGE_KEYS.CONSENSO);
  if (done) showScreen('map');
  else if (screens.consent) screens.consent.classList.add('active');

  yes?.addEventListener('click', async () => {
    localStorage.setItem(STORAGE_KEYS.CONSENSO, 'true');
    try { await saveConsenso(ANON_ID, true); } catch (_) {}
    if (toggle) toggle.checked = true;
    showScreen('map');
  });
  no?.addEventListener('click', () => {
    localStorage.setItem(STORAGE_KEYS.CONSENSO, 'false');
    if (toggle) toggle.checked = false;
    showScreen('map');
  });
  toggle?.addEventListener('change', async () => {
    localStorage.setItem(STORAGE_KEYS.CONSENSO, toggle.checked ? 'true' : 'false');
    try { await saveConsenso(ANON_ID, !!toggle.checked); } catch (_) {}
  });
  if (toggle) toggle.checked = localStorage.getItem(STORAGE_KEYS.CONSENSO) === 'true';
}

function initSearch() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  if (!input || !results) return;
  input.addEventListener('input', () => {
    const list = searchStops(input.value);
    results.innerHTML = '';
    if (!input.value.trim() || !list.length) {
      results.classList.remove('open');
      return;
    }
    list.forEach(stop => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = stop.nome || 'Fermata';
      b.addEventListener('click', () => {
        input.value = '';
        results.classList.remove('open');
        let dist = null;
        if (lastUserPos) {
          const { haversineKm } = requireStopsHaversine();
          dist = Math.round(haversineKm(lastUserPos.lat, lastUserPos.lng, stop.lat, stop.lng) * 1000);
        }
        openStopDetail(stop, dist);
      });
      results.appendChild(b);
    });
    results.classList.add('open');
  });
}

function requireStopsHaversine() {
  return { haversineKm: (a,b,c,d) => {
    const R=6371; const dLat=(c-a)*Math.PI/180; const dLon=(d-b)*Math.PI/180;
    const x=Math.sin(dLat/2)**2+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(dLon/2)**2;
    return R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));
  }};
}

function haversineFromUser(stop) {
  if (!lastUserPos) return null;
  const { haversineKm } = requireStopsHaversine();
  return haversineKm(lastUserPos.lat, lastUserPos.lng, stop.lat, stop.lng);
}

function openStopDetail(stop, userDistanceM) {
  const sheet = document.getElementById('stop-sheet');
  if (!sheet || !stop) return;

  document.getElementById('sheet-stop-name').textContent = stop.nome || 'Fermata';

  let distM = userDistanceM;
  if (distM == null && lastUserPos) distM = Math.round(haversineFromUser(stop) * 1000);
  const meta = document.getElementById('sheet-meta');
  if (meta) {
    const dStr = formatDistanceM(distM);
    meta.textContent = dStr ? `Linea ${LINEA} · ${dStr}` : `Linea ${LINEA}`;
  }

  const hero = document.getElementById('sheet-hero-img');
  if (hero && stop.lat != null) {
    hero.src = heroImageUrl(stop.lat, stop.lng, stop.nome);
    hero.alt = stop.nome || 'Fermata';
  }
  const links = mapsLinks(stop.lat, stop.lng);
  const aStreet = document.getElementById('sheet-link-street');
  if (aStreet) aStreet.href = links.street;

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

  const nearEl = document.getElementById('sheet-nearby');
  if (nearEl) {
    nearEl.innerHTML = nearbyIdeas(stop.lat, stop.lng, stop.nome).map(i => `<li>${i}</li>`).join('');
  }

  const live = document.getElementById('sheet-live');
  if (live) live.textContent = 'Aggiornamento bus…';

  sheet.classList.add('open');
  sheet.dataset.stopId = String(stop.id);
  selectStop(stop.id);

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
      try { if (n) checkProximity(stop, positions, 300); } catch (_) {}
      if (!live) return;
      if (!n) live.textContent = 'Nessun bus tracciato al momento';
      else {
        const km = n.distanceKm.toFixed(1);
        const eta = estimateEtaMinutes(n.distanceKm);
        live.textContent = eta != null ? `Bus a ${km} km · ~${eta} min` : `Bus a ${km} km`;
      }
    } catch (_) {
      if (live) live.textContent = 'Errore aggiornamento';
    }
  };
  tick();
  sheetRefreshTimer = setInterval(tick, 4000);
}

const NEAR_TRACK_M = 150;
const NEAR_STOP_INVITE_M = 10;
let inviteDismissedStopId = null;
let lastInviteStopId = null;

function getNearestStopMeters() {
  if (!lastUserPos) return null;
  const near = nearestStop(lastUserPos.lat, lastUserPos.lng);
  if (!near?.stop) return null;
  let dM = near.distanceM;
  if (dM == null) {
    const { haversineKm } = requireStopsHaversine();
    dM = Math.round(haversineKm(lastUserPos.lat, lastUserPos.lng, near.stop.lat, near.stop.lng) * 1000);
  }
  return { stop: near.stop, distanceM: dM };
}

function updateSearchCmd(near) {
  const cmd = document.getElementById('search-cmd');
  const input = document.getElementById('search-input');
  if (!cmd || !input) return;
  if (near && near.distanceM <= NEAR_STOP_INVITE_M && !isCurrentlyTracking()) {
    cmd.hidden = false;
    cmd.textContent = '/traccia';
    input.placeholder = `Sei a ${near.stop.nome || 'fermata'} · tocca /traccia`;
  } else {
    cmd.hidden = true;
    input.placeholder = 'Cerca fermata...';
  }
}

function showTrackInvite(stop) {
  if (isCurrentlyTracking()) return;
  if (inviteDismissedStopId != null && String(inviteDismissedStopId) === String(stop.id)) return;
  const el = document.getElementById('track-invite');
  if (!el) return;
  const title = document.getElementById('track-invite-title');
  if (title) title.textContent = stop.nome || 'Fermata';
  el.hidden = false;
  lastInviteStopId = stop.id;
}

function hideTrackInvite() {
  const el = document.getElementById('track-invite');
  if (el) el.hidden = true;
}

function checkTrackInviteFromPosition() {
  const near = getNearestStopMeters();
  updateSearchCmd(near);
  if (!near || near.distanceM > NEAR_STOP_INVITE_M) {
    hideTrackInvite();
    return;
  }
  showTrackInvite(near.stop);
}

async function isNearBusOrStop() {
  if (!lastUserPos) return { ok: false, reason: 'Attiva la posizione GPS per tracciare.' };
  const nearStop = getNearestStopMeters();
  if (nearStop && nearStop.distanceM <= NEAR_STOP_INVITE_M) {
    return { ok: true, label: nearStop.stop?.nome || 'fermata' };
  }
  if (nearStop && nearStop.distanceM <= NEAR_TRACK_M) {
    return { ok: true, label: nearStop.stop?.nome || 'fermata' };
  }
  try {
    const { fetchPosizioniBus } = await import('./supabase.js');
    const { POSITION_MAX_AGE_SEC, LINEA: L } = await import('./config.js');
    const positions = await fetchPosizioniBus(L, POSITION_MAX_AGE_SEC);
    const { haversineKm } = requireStopsHaversine();
    for (const p of positions || []) {
      const dM = Math.round(haversineKm(lastUserPos.lat, lastUserPos.lng, p.lat, p.lng) * 1000);
      if (dM <= NEAR_TRACK_M) return { ok: true, label: 'bus in zona' };
    }
  } catch (_) {}
  return { ok: false, reason: 'Avvicinati a una fermata (entro 10 m) o a un bus per tracciare.' };
}

async function tryStartTrackingFromInvite() {
  const errEl = document.getElementById('track-near-error');
  if (!currentUser) {
    openMenu();
    document.getElementById('account-card')?.scrollIntoView({ behavior: 'smooth' });
    return;
  }
  const near = await isNearBusOrStop();
  if (!near.ok) {
    if (errEl) {
      errEl.textContent = near.reason || 'Troppo lontano.';
      errEl.classList.remove('hidden');
    }
    openMenu();
    return;
  }
  try { await startTracking(ANON_ID); } catch (e) { console.warn(e); }
  hideTrackInvite();
  document.getElementById('track-idle')?.classList.add('hidden');
  document.getElementById('track-active')?.classList.remove('hidden');
  updateSearchCmd(null);
}

function initTrackingUI() {
  const idle = document.getElementById('track-idle');
  const active = document.getElementById('track-active');
  const timerEl = document.getElementById('track-timer');
  const errEl = document.getElementById('track-near-error');

  document.getElementById('btn-invite-track')?.addEventListener('click', () => {
    tryStartTrackingFromInvite();
  });
  document.getElementById('btn-invite-dismiss')?.addEventListener('click', () => {
    inviteDismissedStopId = lastInviteStopId;
    hideTrackInvite();
  });
  document.getElementById('search-cmd')?.addEventListener('click', () => {
    tryStartTrackingFromInvite();
  });

  document.getElementById('btn-start-track')?.addEventListener('click', async () => {
    if (!currentUser) { updateTrackGate(); return; }
    errEl?.classList.add('hidden');
    const near = await isNearBusOrStop();
    if (!near.ok) {
      if (errEl) {
        errEl.textContent = near.reason || 'Troppo lontano da bus o fermata.';
        errEl.classList.remove('hidden');
      }
      return;
    }
    try { await startTracking(ANON_ID); } catch (e) { console.warn(e); }
    idle?.classList.add('hidden');
    active?.classList.remove('hidden');
    hideTrackInvite();
    updateSearchCmd(null);
  });
  document.getElementById('btn-stop-track')?.addEventListener('click', async () => {
    try { await stopTracking(ANON_ID); } catch (_) {}
    active?.classList.add('hidden');
    idle?.classList.remove('hidden');
    if (timerEl) timerEl.textContent = '00:00';
  });

  document.getElementById('btn-cta-track')?.addEventListener('click', () => openMenu());

  onTracking('onTick', (sec) => {
    if (!timerEl) return;
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    timerEl.textContent = `${mm}:${ss}`;
  });
  onTracking('onStop', () => {
    active?.classList.add('hidden');
    idle?.classList.remove('hidden');
  });
}

function initSettings() {}

function initNav() {
  document.getElementById('btn-menu')?.addEventListener('click', openMenu);

  const bell = document.getElementById('btn-bell');
  const syncBell = () => {
    if (!bell) return;
    const on = isAlertsEnabled();
    bell.classList.toggle('active', on);
    bell.classList.toggle('is-on', on);
    bell.setAttribute('aria-pressed', on ? 'true' : 'false');
    bell.title = on ? 'Avvisi attivi – tocca per spegnere' : 'Attiva avvisi tempo bus';
  };
  syncBell();
  bell?.addEventListener('click', async () => {
    if (bell && !isAlertsEnabled()) {
      bell.classList.add('active', 'is-on');
    }
    const r = await toggleAlerts();
    syncBell();
    if (!r.ok && r.reason === 'DENIED') {
      alert('Notifiche bloccate dal browser. Abilitale nelle impostazioni del sito.');
    }
    if (r.enabled && lastUserPos) {
      try {
        const { getStops } = await import('./stops.js');
        const { fetchPosizioniBus } = await import('./supabase.js');
        const { POSITION_MAX_AGE_SEC, LINEA: L } = await import('./config.js');
        const buses = await fetchPosizioniBus(L, POSITION_MAX_AGE_SEC);
        const { evaluateBusAlert } = await import('./notifications.js');
        evaluateBusAlert({
          userLat: lastUserPos.lat,
          userLng: lastUserPos.lng,
          stops: getStops(),
          buses
        });
      } catch (_) {}
    }
  });

  document.getElementById('btn-menu-close')?.addEventListener('click', closeMenu);
  document.getElementById('menu-backdrop')?.addEventListener('click', closeMenu);

  document.getElementById('sheet-close')?.addEventListener('click', () => {
    document.getElementById('stop-sheet')?.classList.remove('open');
    if (sheetRefreshTimer) { clearInterval(sheetRefreshTimer); sheetRefreshTimer = null; }
  });
  document.getElementById('nav-exit')?.addEventListener('click', () => {
    try { stopNavigation(); } catch (_) {}
  });
  document.getElementById('btn-nav-start')?.addEventListener('click', async () => {
    const sheet = document.getElementById('stop-sheet');
    const id = sheet?.dataset?.stopId;
    const stop = id ? getStopById(id) : null;
    if (!stop) return;
    try {
      sheet?.classList.remove('open');
      await startNavigation(stop);
    } catch (e) { console.warn('nav', e); }
  });
  window.addEventListener('stop-selected', (e) => {
    const stop = e.detail;
    let dist = null;
    if (lastUserPos) dist = Math.round(haversineFromUser(stop) * 1000);
    openStopDetail(stop, dist);
  });
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  }
}

async function bootstrap() {
  try {
    const session = await getSession();
    currentUser = session?.user || null;
  } catch (_) { currentUser = null; }

  try { await loadStops(); } catch (e) { console.warn(e); }

  initMap('map');
  renderStops();
  startBusRefresh();

  startAlertWatch(async () => {
    if (!lastUserPos) return null;
    try {
      const { getStops } = await import('./stops.js');
      const { fetchPosizioniBus } = await import('./supabase.js');
      const { POSITION_MAX_AGE_SEC } = await import('./config.js');
      const buses = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC);
      return {
        userLat: lastUserPos.lat,
        userLng: lastUserPos.lng,
        stops: getStops(),
        buses
      };
    } catch (_) {
      return null;
    }
  });

  try { requestNotificationPermission(); } catch (_) {}

  const geoOpts = { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 };
  const statusEl = document.getElementById('bus-status');

  function onGeoSuccess(pos) {
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    if (lat == null || lng == null) return;
    lastUserPos = { lat, lng };
    try {
      showUserPosition(lat, lng, pos.coords.heading);
    } catch (e) {
      console.warn('[geo] marker', e);
    }
    try { checkTrackInviteFromPosition(); } catch (_) {}
  }

  function onGeoError(err) {
    console.warn('[geo]', err && err.code, err && err.message);
    if (!statusEl) return;
    if (statusEl.classList.contains('active')) return;
    if (err && err.code === 1) {
      statusEl.textContent = 'Posizione negata – abilita GPS';
      statusEl.className = 'bus-status empty';
    } else if (err && err.code === 2) {
      statusEl.textContent = 'Posizione non disponibile';
      statusEl.className = 'bus-status empty';
    } else if (err && err.code === 3) {
      statusEl.textContent = 'GPS lento – riprovo…';
      statusEl.className = 'bus-status empty';
    }
  }

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(onGeoSuccess, onGeoError, geoOpts);
    navigator.geolocation.watchPosition(onGeoSuccess, onGeoError, geoOpts);
  } else if (statusEl) {
    statusEl.textContent = 'GPS non supportato su questo dispositivo';
    statusEl.className = 'bus-status empty';
  }

  refreshAccountUI();
  updateTrackGate();

  screens.map?.classList.add('active');
  if (localStorage.getItem(STORAGE_KEYS.CONSENSO)) {
    screens.consent?.classList.remove('active');
  } else if (screens.consent) {
    screens.consent.classList.add('active');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initAuthUI();
  initConsent();
  initSearch();
  initTrackingUI();
  initSettings();
  initNav();
  initChatbot();
  registerSW();
  bootstrap();
});
