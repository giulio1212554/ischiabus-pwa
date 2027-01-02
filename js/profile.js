// ============================================================
// IschiaBus – Profilo residente / turista (UI + comportamento)
// ============================================================

/**
 * Applica modalità in base al profilo.
 * - residente: tracciamento e navetta quotidiana in primo piano
 * - turista: scoperta isolana, POI, tono accoglienza
 */
export function applyUserMode(userType) {
  const root = document.documentElement;
  const body = document.body;
  root.classList.remove('mode-residente', 'mode-turista');
  body.classList.remove('mode-residente', 'mode-turista');

  if (userType === 'residente' || userType === 'turista') {
    root.classList.add('mode-' + userType);
    body.classList.add('mode-' + userType);
  }

  const loc = document.querySelector('.loc-label');
  const title = document.querySelector('.header-text h1');
  const search = document.getElementById('search-input');
  const cta = document.getElementById('btn-cta-track');
  const trackHint = document.querySelector('#track-idle .hint');
  const infoBox = document.querySelector('.drawer-section .info-box');
  const badge = document.getElementById('profile-badge');

  if (userType === 'residente') {
    if (loc) loc.textContent = 'Ischia · Residenti';
    if (title) title.textContent = 'Dove vai oggi?';
    if (search && search.placeholder === 'Cerca fermata...' || search?.dataset.defaultPh) {
      search.placeholder = 'Fermata, lavoro, casa…';
    }
    if (cta) cta.textContent = 'Segui il bus in tempo reale';
    if (trackHint) trackHint.textContent = 'Traccia la 198 se sei a bordo o alla fermata: aiuti chi prende lo stesso autobus ogni giorno.';
    if (infoBox) infoBox.textContent = 'Profilo residente: tracciamento e avvisi pensati per gli spostamenti quotidiani. Posizione anonima, max 2 ore.';
    if (badge) {
      badge.hidden = false;
      badge.textContent = 'Residente';
      badge.dataset.type = 'residente';
    }
  } else if (userType === 'turista') {
    if (loc) loc.textContent = 'Benvenuto a Ischia';
    if (title) title.textContent = 'Cosa vuoi vedere?';
    if (search) search.placeholder = 'Spiaggia, porto, paese…';
    if (cta) cta.textContent = 'Vedi dove è il bus ora';
    if (trackHint) trackHint.textContent = 'Se sali sul 198 puoi tracciare e aiutare altri viaggiatori. Serve solo mentre sei a bordo.';
    if (infoBox) infoBox.textContent = 'Profilo turista: mappe, fermate e consigli per spostarti sull’isola. Posizione anonima solo se tracci.';
    if (badge) {
      badge.hidden = false;
      badge.textContent = 'Turista';
      badge.dataset.type = 'turista';
    }
  } else {
    if (loc) loc.textContent = "Isola d'Ischia";
    if (title) title.textContent = 'Dove vai oggi?';
    if (search) search.placeholder = 'Cerca fermata...';
    if (cta) cta.textContent = 'Segui il bus in tempo reale';
    if (badge) badge.hidden = true;
  }

  // Messaggio chatbot se presente
  const chatSub = document.querySelector('.chat-sub');
  if (chatSub) {
    chatSub.textContent = userType === 'turista'
      ? 'Guida mobilità · ideale per visitatori'
      : userType === 'residente'
        ? 'Linea 198 · spostamenti quotidiani'
        : 'Linea 198 · agente mobilità Ischia';
  }
}

export function showProfilePicker(force = false) {
  const modal = document.getElementById('profile-modal');
  if (!modal) return;
  if (!force && modal.dataset.done === '1') return;
  modal.hidden = false;
  modal.setAttribute('aria-hidden', 'false');
}

export function hideProfilePicker() {
  const modal = document.getElementById('profile-modal');
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
  modal.dataset.done = '1';
}
