// Stato sistema – aggiorna pannello quando si apre il menu
import { LINEA, LINEE_PREVISTE, LEGAL, POSITION_MAX_AGE_SEC } from './config.js';
import { fetchPosizioniBus } from './supabase.js';

export async function refreshSystemStatus() {
  const line = document.getElementById('system-status-line');
  const detail = document.getElementById('system-status-detail');
  if (!line) return;
  try {
    const positions = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC);
    const n = positions?.length || 0;
    const now = new Date();
    const ts = now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    line.textContent = n === 0
      ? `Nessun bus live · aggiornato ${ts}`
      : `${n} bus attivi sulla ${LINEA} · ${ts}`;
    if (detail) {
      const prev = (LINEE_PREVISTE || []).join(', ') || '—';
      detail.textContent = `${LEGAL?.nonUfficiale || 'Progetto indipendente'} · In arrivo: ${prev}`;
    }
  } catch (_) {
    line.textContent = 'Stato non disponibile (rete o database)';
  }
}

export function wireSystemStatus() {
  const btn = document.getElementById('btn-menu');
  if (btn) {
    btn.addEventListener('click', () => {
      setTimeout(() => refreshSystemStatus(), 50);
    });
  }
  setTimeout(() => refreshSystemStatus(), 2000);
  setInterval(() => {
    const drawer = document.getElementById('menu-drawer');
    if (drawer?.classList.contains('open')) refreshSystemStatus();
  }, 5000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => wireSystemStatus());
} else {
  wireSystemStatus();
}
