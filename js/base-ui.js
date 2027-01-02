// ============================================================
// UI BASE COMUNE – aggiorna sheet fermata con prossimo bus / ritardi
// ============================================================

import { LINEA, POSITION_MAX_AGE_SEC } from './config.js';
import { fetchPosizioniBus } from './supabase.js';
import { getStopById } from './stops.js';
import { getStopArrivalInfo, statusBadge, evaluateServiceAlert } from './base-comune.js';

let sheetTimer = null;
let lastAlertKey = '';

function ensureSheetLiveExtras() {
  const live = document.getElementById('sheet-live');
  if (!live) return null;
  let wrap = document.getElementById('sheet-arrival-block');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'sheet-arrival-block';
    wrap.className = 'sheet-arrival-block';
    live.parentNode?.insertBefore(wrap, live);
  }
  if (!document.getElementById('base-comune-style')) {
    const s = document.createElement('style');
    s.id = 'base-comune-style';
    s.textContent =
      '.sheet-arrival-block{margin:8px 0 4px;padding:12px 14px;border-radius:14px;background:#f3f7f0;border:1px solid #d7e0d2}' +
      '.sheet-arrival-block .arr-headline{font-size:17px;font-weight:700;color:#12303f;margin:0 0 4px}' +
      '.sheet-arrival-block .arr-detail{font-size:13px;color:#5a6b60;margin:0}' +
      '.sheet-arrival-block .arr-badge{display:inline-block;margin-top:8px;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}' +
      '.badge-live{background:#e3f2fd;color:#1565c0}' +
      '.badge-ok{background:#e8f5e9;color:#2e7d32}' +
      '.badge-delay{background:#fff3e0;color:#e65100}' +
      '.badge-skip{background:#fce4ec;color:#c62828}' +
      '.badge-muted{background:#eee;color:#616161}' +
      '.bus-status.base-ok{background:#e8f5e9;color:#1b5e20}' +
      '.bus-status.base-delay{background:#fff3e0;color:#e65100}' +
      '.bus-status.base-skip{background:#fce4ec;color:#b71c1c}';
    document.head.appendChild(s);
  }
  return wrap;
}

function renderArrival(info) {
  const wrap = ensureSheetLiveExtras();
  const live = document.getElementById('sheet-live');
  if (!wrap) return;
  const badge = statusBadge(info.status);
  wrap.innerHTML =
    `<p class="arr-headline">${escapeHtml(info.headline)}</p>` +
    `<p class="arr-detail">${escapeHtml(info.detail)}</p>` +
    `<span class="arr-badge ${badge.className}">${escapeHtml(badge.label)}</span>`;
  if (live) {
    live.textContent =
      info.liveEtaMin != null
        ? `Live · ~${info.liveEtaMin} min`
        : info.scheduledNext
          ? `Orario ${info.scheduledNext}`
          : '—';
  }
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function refreshSheetArrival() {
  const sheet = document.getElementById('stop-sheet');
  if (!sheet?.classList.contains('open')) return;
  const id = sheet.dataset.stopId;
  const stop = id ? getStopById(id) : null;
  if (!stop) return;
  try {
    const buses = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC);
    const info = getStopArrivalInfo(stop, buses || []);
    renderArrival(info);

    // Avviso ritardo / saltata (se campanella attiva)
    try {
      const { isAlertsEnabled, showLocalNotification } = await import('./notifications.js');
      if (isAlertsEnabled()) {
        const alert = evaluateServiceAlert({ stop, liveBuses: buses });
        if (alert && alert.tag !== lastAlertKey) {
          lastAlertKey = alert.tag;
          showLocalNotification(alert.title, alert.body, { tag: alert.tag });
        }
      }
    } catch (_) {}
  } catch (e) {
    console.warn('[base-ui]', e);
  }
}

function updateBusStatusBar() {
  const el = document.getElementById('bus-status');
  if (!el) return;
  fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC)
    .then((buses) => {
      const n = buses?.length || 0;
      el.classList.remove('empty', 'base-ok', 'base-delay', 'base-skip');
      if (n === 0) {
        el.textContent = `Nessun bus live · linea ${LINEA}`;
        el.classList.add('empty');
      } else {
        el.textContent = `${n} bus in tempo reale · linea ${LINEA}`;
        el.classList.add('base-ok');
      }
    })
    .catch(() => {});
}

function bootBaseUI() {
  // Quando si apre una fermata (evento app o polling sheet)
  window.addEventListener('stop-selected', () => {
    setTimeout(refreshSheetArrival, 100);
  });

  // Osserva apertura sheet
  const sheet = document.getElementById('stop-sheet');
  if (sheet) {
    const obs = new MutationObserver(() => {
      if (sheet.classList.contains('open')) {
        refreshSheetArrival();
        if (sheetTimer) clearInterval(sheetTimer);
        sheetTimer = setInterval(refreshSheetArrival, 5000);
      } else if (sheetTimer) {
        clearInterval(sheetTimer);
        sheetTimer = null;
      }
    });
    obs.observe(sheet, { attributes: true, attributeFilter: ['class'] });
  }

  updateBusStatusBar();
  setInterval(updateBusStatusBar, 8000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(bootBaseUI, 600));
} else {
  setTimeout(bootBaseUI, 600);
}
