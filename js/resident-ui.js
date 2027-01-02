// ============================================================
// UI RESIDENTE – secca, preferite, esci ora, bus pieno
// ============================================================

import { getUserType } from './auth.js';
import { getStops, getStopById } from './stops.js';
import { LINEA } from './config.js';
import {
  getFavorites,
  setFavorite,
  loadFavoriteArrivals,
  getLeaveNow,
  setLeaveNow,
  computeLeaveNow,
  reportCrowding,
  recentCrowdForStop,
  getServiceAlerts,
  getMyLines,
  setMyLines,
  slotLabel
} from './resident.js';
import { showLocalNotification, isAlertsEnabled } from './notifications.js';

let leaveWatch = null;
let lastLeaveNotify = 0;

function isResident() {
  return getUserType(null) === 'residente' || document.body.classList.contains('mode-residente');
}

function ensurePanel() {
  let panel = document.getElementById('resident-panel');
  if (panel) return panel;
  panel = document.createElement('div');
  panel.id = 'resident-panel';
  panel.className = 'resident-panel';
  panel.hidden = true;
  const host = document.querySelector('.map-header') || document.getElementById('screen-map');
  if (host) host.appendChild(panel);
  else document.body.appendChild(panel);
  return panel;
}

function ensureStyles() {
  if (document.getElementById('resident-style')) return;
  const s = document.createElement('style');
  s.id = 'resident-style';
  s.textContent =
    'body.mode-residente .chat-fab{opacity:.35;transform:scale(.9)}' +
    'body.mode-residente .cta-follow{display:none}' +
    'body.mode-residente .sheet-block .sheet-label{font-size:11px}' +
    'body.mode-residente #sheet-nearby{display:none}' +
    'body.mode-residente .sheet-block:has(#sheet-nearby){display:none}' +
    '.resident-panel{margin:0 12px 8px;padding:10px 12px;border-radius:14px;background:#fff;border:1px solid #d7e0d2;box-shadow:0 4px 16px rgba(0,0,0,.06)}' +
    '.resident-panel[hidden]{display:none!important}' +
    '.resident-panel .rp-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #eef2eb}' +
    '.resident-panel .rp-row:last-child{border-bottom:0}' +
    '.resident-panel .rp-slot{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#3d6b1e;min-width:56px}' +
    '.resident-panel .rp-name{flex:1;font-size:14px;font-weight:600;color:#12303f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.resident-panel .rp-eta{font-size:16px;font-weight:800;color:#12303f;white-space:nowrap}' +
    '.resident-panel .rp-eta.soon{color:#c62828}' +
    '.resident-panel .rp-empty{font-size:13px;color:#5a6b60;padding:4px 0}' +
    '.resident-panel .rp-leave{margin-top:8px;padding-top:8px;border-top:1px solid #eef2eb;font-size:13px;font-weight:700;color:#e65100}' +
    '.resident-panel .rp-alert{margin-top:6px;font-size:12px;color:#b71c1c;font-weight:600}' +
    '.btn-crowd{margin-top:8px}' +
    '.resident-setup{padding:12px 0}' +
    '.resident-setup label.field{margin-bottom:8px}' +
    '.resident-setup select,.resident-setup input{width:100%;min-height:40px;border:1.5px solid #d7e0d2;border-radius:10px;padding:8px 10px;font-size:15px}';
  document.head.appendChild(s);
}

function etaText(info) {
  if (!info) return '—';
  if (info.liveEtaMin != null) return `${LINEA} tra ${info.liveEtaMin} min`;
  if (info.scheduledInMin != null && info.scheduledInMin >= 0) return `${LINEA} tra ${info.scheduledInMin} min`;
  if (info.scheduledNext) return info.scheduledNext;
  return '—';
}

async function renderPanel() {
  const panel = ensurePanel();
  if (!isResident()) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const { rows, buses } = await loadFavoriteArrivals();
  const leave = computeLeaveNow(buses);
  const alerts = getServiceAlerts().slice(0, 2);

  if (!rows.length) {
    panel.innerHTML =
      '<p class="rp-empty">Imposta Casa / Lavoro / Scuola nel menu</p>' +
      (leave.message ? `<div class="rp-leave">${leave.message}</div>` : '');
    return;
  }

  let html = rows
    .map((r) => {
      const eta = etaText(r.info);
      const soon =
        (r.info.liveEtaMin != null && r.info.liveEtaMin <= 8) ||
        (r.info.scheduledInMin != null && r.info.scheduledInMin <= 8);
      return (
        `<div class="rp-row" data-stop-id="${r.stop.id}">` +
        `<span class="rp-slot">${slotLabel(r.slot)}</span>` +
        `<span class="rp-name">${escape(r.stop.nome || 'Fermata')}</span>` +
        `<span class="rp-eta${soon ? ' soon' : ''}">${escape(eta)}</span></div>`
      );
    })
    .join('');

  if (leave.message) html += `<div class="rp-leave">${escape(leave.message)}</div>`;
  for (const a of alerts) {
    html += `<div class="rp-alert">${escape(a.type)} · ${escape(a.message)}</div>`;
  }
  panel.innerHTML = html;

  panel.querySelectorAll('.rp-row').forEach((row) => {
    row.style.cursor = 'pointer';
    row.addEventListener('click', () => {
      const id = row.getAttribute('data-stop-id');
      const stop = getStopById(id);
      if (stop) window.dispatchEvent(new CustomEvent('stop-selected', { detail: stop }));
      // tenta apertura sheet via select se esposto
      try {
        import('./map.js').then((m) => m.selectStop?.(stop.id));
      } catch {}
    });
  });
}

function escape(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectMenuSetup() {
  if (document.getElementById('resident-setup')) return;
  const drawer = document.getElementById('menu-drawer');
  if (!drawer) return;
  const sec = document.createElement('section');
  sec.className = 'drawer-section';
  sec.id = 'resident-setup';
  sec.innerHTML =
    '<h3>Residente</h3>' +
    '<p class="desc">Fermate preferite</p>' +
    '<label class="field"><span>Casa</span><select id="fav-casa"><option value="">—</option></select></label>' +
    '<label class="field"><span>Lavoro</span><select id="fav-lavoro"><option value="">—</option></select></label>' +
    '<label class="field"><span>Scuola</span><select id="fav-scuola"><option value="">—</option></select></label>' +
    '<p class="desc" style="margin-top:12px">Esci ora</p>' +
    '<label class="field"><span>Fermata</span><select id="leave-stop"><option value="">—</option></select></label>' +
    '<label class="field"><span>Minuti a piedi</span><input id="leave-walk" type="number" min="1" max="60" value="8" /></label>' +
    '<label class="field"><span>Attivo</span><select id="leave-enabled"><option value="0">No</option><option value="1">Sì</option></select></label>' +
    '<p class="desc" style="margin-top:12px">Le mie linee</p>' +
    '<label class="field"><span>Linee (es. 198)</span><input id="my-lines" type="text" placeholder="198" /></label>' +
    '<button type="button" id="btn-save-resident" class="btn btn-primary" style="margin-top:10px;width:100%">Salva</button>';
  const legal = drawer.querySelector('.drawer-section:last-of-type');
  if (legal) drawer.insertBefore(sec, legal);
  else drawer.appendChild(sec);

  fillStopSelects();
  document.getElementById('btn-save-resident')?.addEventListener('click', saveResidentSetup);
}

function fillStopSelects() {
  const stops = getStops() || [];
  const fav = getFavorites();
  const leave = getLeaveNow();
  const opts =
    '<option value="">—</option>' +
    stops
      .map((s) => `<option value="${s.id}">${escape(s.nome || 'Fermata')}</option>`)
      .join('');
  for (const id of ['fav-casa', 'fav-lavoro', 'fav-scuola', 'leave-stop']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.innerHTML = opts;
  }
  const map = { 'fav-casa': 'casa', 'fav-lavoro': 'lavoro', 'fav-scuola': 'scuola' };
  for (const [id, slot] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el && fav[slot]) el.value = String(fav[slot]);
  }
  const ls = document.getElementById('leave-stop');
  if (ls && leave?.stopId) ls.value = String(leave.stopId);
  const lw = document.getElementById('leave-walk');
  if (lw) lw.value = leave?.walkMin ?? 8;
  const le = document.getElementById('leave-enabled');
  if (le) le.value = leave?.enabled ? '1' : '0';
  const ml = document.getElementById('my-lines');
  if (ml) ml.value = getMyLines().join(', ');
}

function saveResidentSetup() {
  setFavorite('casa', document.getElementById('fav-casa')?.value || null);
  setFavorite('lavoro', document.getElementById('fav-lavoro')?.value || null);
  setFavorite('scuola', document.getElementById('fav-scuola')?.value || null);
  const stopId = document.getElementById('leave-stop')?.value || null;
  const walkMin = Number(document.getElementById('leave-walk')?.value) || 8;
  const enabled = document.getElementById('leave-enabled')?.value === '1';
  setLeaveNow(
    enabled && stopId
      ? { enabled: true, stopId, walkMin, arriveBy: '09:00' }
      : { enabled: false, stopId, walkMin, arriveBy: '09:00' }
  );
  const linesRaw = document.getElementById('my-lines')?.value || LINEA;
  setMyLines(
    linesRaw
      .split(/[,\s]+/)
      .map((x) => x.trim())
      .filter(Boolean)
  );
  renderPanel();
  const btn = document.getElementById('btn-save-resident');
  if (btn) {
    btn.textContent = 'Salvato';
    setTimeout(() => {
      btn.textContent = 'Salva';
    }, 1200);
  }
}

function injectCrowdButton() {
  const sheet = document.getElementById('stop-sheet');
  if (!sheet || document.getElementById('btn-crowd')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btn-crowd';
  btn.className = 'btn btn-ghost btn-crowd';
  btn.textContent = 'Bus pieno';
  btn.addEventListener('click', () => {
    const id = sheet.dataset.stopId;
    if (!id) return;
    reportCrowding(id, 'pieno');
    btn.textContent = 'Segnalato';
    setTimeout(() => {
      btn.textContent = 'Bus pieno';
    }, 2000);
  });
  const close = document.getElementById('sheet-close');
  if (close) sheet.insertBefore(btn, close);
  else sheet.appendChild(btn);
}

function showCrowdOnSheet() {
  const sheet = document.getElementById('stop-sheet');
  if (!sheet?.classList.contains('open')) return;
  const id = sheet.dataset.stopId;
  const reports = recentCrowdForStop(id);
  let el = document.getElementById('crowd-hint');
  if (!reports.length) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('p');
    el.id = 'crowd-hint';
    el.className = 'desc';
    el.style.cssText = 'color:#c62828;font-weight:700;margin:8px 0';
    document.getElementById('btn-crowd')?.before(el);
  }
  el.textContent = `Affollamento segnalato (${reports.length})`;
}

async function tickLeaveWatch() {
  if (!isResident()) return;
  try {
    const { fetchPosizioniBus } = await import('./supabase.js');
    const { POSITION_MAX_AGE_SEC } = await import('./config.js');
    const buses = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC);
    const leave = computeLeaveNow(buses || []);
    if (leave.shouldLeave && isAlertsEnabled()) {
      const now = Date.now();
      if (now - lastLeaveNotify > 120000) {
        lastLeaveNotify = now;
        showLocalNotification('Esci ora', leave.message || 'È ora di uscire per il bus', {
          tag: 'leave-now'
        });
      }
    }
  } catch {}
}

function bootResidentUI() {
  ensureStyles();
  injectMenuSetup();
  injectCrowdButton();

  const sync = () => {
    if (isResident()) {
      document.getElementById('resident-setup')?.classList.remove('hidden');
      renderPanel();
    } else {
      const p = document.getElementById('resident-panel');
      if (p) p.hidden = true;
      document.getElementById('resident-setup')?.classList.add('hidden');
    }
  };

  sync();
  setInterval(() => {
    if (isResident()) renderPanel();
    showCrowdOnSheet();
  }, 12000);
  setInterval(tickLeaveWatch, 20000);

  // quando cambiano le fermate caricate
  setTimeout(fillStopSelects, 2000);
  setTimeout(fillStopSelects, 5000);

  window.addEventListener('stop-selected', () => setTimeout(showCrowdOnSheet, 200));

  // riallinea su cambio classe body
  const obs = new MutationObserver(sync);
  obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(bootResidentUI, 700));
} else {
  setTimeout(bootResidentUI, 700);
}
