// ============================================================
// UI TURISTA – ricerca luoghi (mappa) + supporto i18n
// Azioni Ticket/Last/Ferry sono nella scheda Posti (tabs-ui)
// ============================================================

import { getUserType } from './auth.js';
import { initLang, setLang, getLang, t } from './i18n.js';
import { searchPlaces, planJourney, lastBusToward } from './tourist.js';

function isTourist() {
  return getUserType(null) === 'turista' || document.body.classList.contains('mode-turista');
}

function ensureStyles() {
  if (document.getElementById('tourist-style')) return;
  const s = document.createElement('style');
  s.id = 'tourist-style';
  s.textContent =
    'body.mode-turista .cta-follow .btn{font-size:14px}' +
    'body.mode-turista #search-input{font-size:16px}' +
    '#search-results button{display:block;width:100%;text-align:left;padding:10px 12px;border:0;border-bottom:1px solid #eef2eb;background:#fff;font-size:14px;font-weight:600;color:#12303f;cursor:pointer}' +
    '#search-results button:active{background:#eef5e8}';
  document.head.appendChild(s);
}

function applyChrome() {
  const input = document.getElementById('search-input');
  if (input && isTourist()) input.placeholder = t('searchPh');
  const cta = document.getElementById('btn-cta-track');
  if (cta && isTourist()) cta.textContent = t('takeMe');
}

function runTakeMe(query) {
  if (!query) return;
  const fromLat = window.__ischiaUserLat ?? 40.74;
  const fromLng = window.__ischiaUserLng ?? 13.94;
  const plan = planJourney(fromLat, fromLng, query);
  const placesBtn = document.querySelector('#tab-bar [data-tab="places"]');
  if (placesBtn) placesBtn.click();
  setTimeout(() => {
    const box = document.getElementById('places-result');
    if (!box) return;
    if (!plan) {
      box.innerHTML = `<strong>${t('noRoute')}</strong>`;
      box.classList.add('open');
      return;
    }
    const walk1 = plan.walkToM < 1000 ? `${plan.walkToM} m` : `${(plan.walkToM / 1000).toFixed(1)} km`;
    const walk2 = plan.walkFromM < 1000 ? `${plan.walkFromM} m` : `${(plan.walkFromM / 1000).toFixed(1)} km`;
    const eta =
      plan.nextInMin != null ? ` · ${plan.linea} ~${plan.nextInMin} min` : plan.nextDeparture ? ` · ${plan.nextDeparture}` : '';
    let html =
      `<strong>${t('takeMe')}: ${esc(plan.destLabel)}</strong>` +
      `1. ${t('walk')} ${walk1} → <b>${esc(plan.boardStop.nome)}</b><br>` +
      `2. ${t('bus')} ${plan.linea}${eta}<br>` +
      `3. ${t('getOff', { n: plan.stopsCount })} → <b>${esc(plan.alightStop.nome)}</b><br>` +
      `4. ${t('walk')} ${walk2}`;
    const last = lastBusToward(query);
    if (last) {
      html += `<br><br><b>${t('lastBus')}</b>: ${t('lastBusTo', { place: last.place, time: last.time })}`;
    }
    box.innerHTML = html;
    box.classList.add('open');
  }, 200);
  try {
    if (plan) import('./map.js').then((m) => m.selectStop?.(plan.alightStop.id));
  } catch {}
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function wireSearch() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  if (!input || input.dataset.touristBound === '1') return;
  input.dataset.touristBound = '1';

  input.addEventListener('input', () => {
    const q = input.value.trim();
    if (q.length < 2 || !results) return;
    const hits = searchPlaces(q).filter((h) => h.type === 'poi').slice(0, 6);
    if (!hits.length) return;
    results.innerHTML = '';
    hits.forEach((h) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = h.label;
      b.addEventListener('click', () => {
        input.value = h.label;
        results.classList.remove('open');
        runTakeMe(h.label);
      });
      results.appendChild(b);
    });
    results.classList.add('open');
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runTakeMe(input.value.trim());
    }
  });

  document.getElementById('btn-cta-track')?.addEventListener('click', (e) => {
    if (!isTourist()) return;
    const q = input?.value?.trim();
    if (q) {
      e.preventDefault();
      e.stopPropagation();
      runTakeMe(q);
    }
  });
}

function boot() {
  initLang();
  ensureStyles();
  applyChrome();
  wireSearch();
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
  const obs = new MutationObserver(applyChrome);
  obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 600));
} else {
  setTimeout(boot, 600);
}
