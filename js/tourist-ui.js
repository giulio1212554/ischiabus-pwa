// ============================================================
// UI TURISTA – ricerca luoghi, portami a, biglietto, ultimo bus
// ============================================================

import { getUserType } from './auth.js';
import { initLang, setLang, getLang, t, availableLangs } from './i18n.js';
import {
  searchPlaces,
  planJourney,
  lastBusToward,
  ticketInfo,
  ferryConnectionHint,
  findPoi
} from './tourist.js';

function isTourist() {
  return getUserType(null) === 'turista' || document.body.classList.contains('mode-turista');
}

function ensureStyles() {
  if (document.getElementById('tourist-style')) return;
  const s = document.createElement('style');
  s.id = 'tourist-style';
  s.textContent =
    '.tourist-bar{margin:0 12px 8px;padding:10px 12px;border-radius:14px;background:#fff;border:1px solid #c5d4e8;box-shadow:0 4px 16px rgba(0,0,0,.06)}' +
    '.tourist-bar[hidden]{display:none!important}' +
    '.tourist-bar .tb-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}' +
    '.tourist-bar button.tb-btn{border:1px solid #c5d4e8;background:#f0f5fb;border-radius:10px;padding:8px 10px;font-size:12px;font-weight:700;color:#1a3a5c;cursor:pointer}' +
    '.tourist-card{margin-top:8px;padding:10px;border-radius:12px;background:#f5f8fc;font-size:13px;line-height:1.45;color:#12303f}' +
    '.tourist-card strong{display:block;margin-bottom:4px}' +
    '.lang-row{display:flex;gap:6px;margin-top:8px}' +
    '.lang-row button{flex:1;min-height:34px;border-radius:8px;border:1px solid #d7e0d2;background:#fff;font-size:12px;font-weight:700;cursor:pointer}' +
    '.lang-row button.active{background:#1a3a5c;color:#fff;border-color:#1a3a5c}' +
    'body.mode-turista .cta-follow .btn{font-size:14px}' +
    'body.mode-turista #search-input{font-size:16px}';
  document.head.appendChild(s);
}

function ensureBar() {
  let bar = document.getElementById('tourist-bar');
  if (bar) return bar;
  bar = document.createElement('div');
  bar.id = 'tourist-bar';
  bar.className = 'tourist-bar';
  bar.hidden = true;
  const host = document.querySelector('.map-header') || document.getElementById('screen-map');
  if (host) host.appendChild(bar);
  else document.body.appendChild(bar);
  return bar;
}

function renderBarShell() {
  const bar = ensureBar();
  if (!isTourist()) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  bar.innerHTML =
    `<div class="lang-row" id="lang-row"></div>` +
    `<div class="tb-actions">` +
    `<button type="button" class="tb-btn" data-act="ticket">${t('ticket')}</button>` +
    `<button type="button" class="tb-btn" data-act="last">${t('lastBus')}</button>` +
    `<button type="button" class="tb-btn" data-act="ferry">${t('ferry')}</button>` +
    `</div>` +
    `<div id="tourist-card" class="tourist-card" hidden></div>`;

  const row = document.getElementById('lang-row');
  for (const L of availableLangs()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = L.label;
    if (L.code === getLang()) b.classList.add('active');
    b.addEventListener('click', () => {
      setLang(L.code);
      applyTouristChrome();
      renderBarShell();
    });
    row.appendChild(b);
  }

  bar.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => onTouristAction(btn.getAttribute('data-act')));
  });
}

function showCard(html) {
  const card = document.getElementById('tourist-card');
  if (!card) return;
  card.hidden = false;
  card.innerHTML = html;
}

function onTouristAction(act) {
  if (act === 'ticket') {
    const info = ticketInfo();
    showCard(
      `<strong>${t('ticket')}</strong>${t('ticketBody')}<br><br>${t('ticketWhere')}<br>` +
        `<a href="${info.eavUrl}" target="_blank" rel="noopener">EAV</a>`
    );
    return;
  }
  if (act === 'last') {
    const q = document.getElementById('search-input')?.value?.trim() || 'Forio';
    const last = lastBusToward(q);
    if (!last) {
      showCard(t('noLast'));
      return;
    }
    showCard(
      `<strong>${t('lastBus')}</strong>` +
        t('lastBusTo', { place: last.place, time: last.time })
    );
    return;
  }
  if (act === 'ferry') {
    const hint = ferryConnectionHint();
    const last = hint?.lastToPort;
    let html = `<strong>${t('ferry')}</strong>${t('ferryHint')}`;
    if (last) {
      html += `<br><br>${t('lastBusTo', { place: last.place, time: last.time })}`;
    }
    if (hint?.plan) {
      html += `<br>${t('boardAt')}: <b>${hint.plan.boardStop.nome}</b> → ${t('alightAt')}: <b>${hint.plan.alightStop.nome}</b>`;
    }
    showCard(html);
  }
}

function applyTouristChrome() {
  const input = document.getElementById('search-input');
  if (input && isTourist()) {
    input.placeholder = t('searchPh');
  }
  const cta = document.getElementById('btn-cta-track');
  if (cta && isTourist()) cta.textContent = t('takeMe');
}

function wireSearch() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  if (!input || !results || input.dataset.touristBound === '1') return;
  input.dataset.touristBound = '1';

  input.addEventListener('input', () => {
    if (!isTourist()) return;
    const q = input.value.trim();
    if (q.length < 2) return;
    const hits = searchPlaces(q);
    if (!hits.length) return;
    // arricchisce risultati esistenti: se app ha già listato fermate, aggiungiamo POI in cima
    const box = results;
    const frag = document.createDocumentFragment();
    hits
      .filter((h) => h.type === 'poi')
      .slice(0, 5)
      .forEach((h) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = h.label;
        b.addEventListener('click', () => {
          input.value = h.label;
          box.classList.remove('open');
          runTakeMe(h.label);
        });
        frag.appendChild(b);
      });
    if (frag.childNodes.length) {
      box.innerHTML = '';
      box.appendChild(frag);
      box.classList.add('open');
    }
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && isTourist()) {
      e.preventDefault();
      runTakeMe(input.value.trim());
    }
  });

  document.getElementById('btn-cta-track')?.addEventListener('click', () => {
    if (!isTourist()) return;
    const q = input?.value?.trim();
    if (q) runTakeMe(q);
  });
}

function runTakeMe(query) {
  if (!query) return;
  const fromLat = window.__ischiaUserLat ?? 40.74;
  const fromLng = window.__ischiaUserLng ?? 13.94;
  const plan = planJourney(fromLat, fromLng, query);
  if (!plan) {
    showCard(t('noRoute'));
    return;
  }
  const walk1 = plan.walkToM < 1000 ? `${plan.walkToM} m` : `${(plan.walkToM / 1000).toFixed(1)} km`;
  const walk2 = plan.walkFromM < 1000 ? `${plan.walkFromM} m` : `${(plan.walkFromM / 1000).toFixed(1)} km`;
  const eta =
    plan.nextInMin != null ? ` · ${plan.linea} ~${plan.nextInMin} min` : plan.nextDeparture ? ` · ${plan.nextDeparture}` : '';

  showCard(
    `<strong>${t('takeMe')}: ${escape(plan.destLabel)}</strong>` +
      `1. ${t('walk')} ${walk1} → <b>${escape(plan.boardStop.nome)}</b><br>` +
      `2. ${t('bus')} ${plan.linea}${eta}<br>` +
      `3. ${t('getOff', { n: plan.stopsCount })} → <b>${escape(plan.alightStop.nome)}</b><br>` +
      `4. ${t('walk')} ${walk2}`
  );

  const last = lastBusToward(query);
  if (last) {
    const card = document.getElementById('tourist-card');
    if (card) {
      card.innerHTML += `<br><br><b>${t('lastBus')}</b>: ${t('lastBusTo', {
        place: last.place,
        time: last.time
      })}`;
    }
  }

  try {
    import('./map.js').then((m) => m.selectStop?.(plan.alightStop.id));
  } catch {}
}

function escape(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function trackUserPos() {
  // se app espone lastUserPos via evento geo
  window.addEventListener('user-position', (e) => {
    if (e.detail?.lat != null) {
      window.__ischiaUserLat = e.detail.lat;
      window.__ischiaUserLng = e.detail.lng;
    }
  });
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

function bootTourist() {
  initLang();
  ensureStyles();
  trackUserPos();

  const sync = () => {
    if (isTourist()) {
      applyTouristChrome();
      renderBarShell();
    } else {
      const bar = document.getElementById('tourist-bar');
      if (bar) bar.hidden = true;
    }
  };
  sync();
  wireSearch();

  const obs = new MutationObserver(sync);
  obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(bootTourist, 750));
} else {
  setTimeout(bootTourist, 750);
}
