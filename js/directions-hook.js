// Collega ricerca / posti a directions-ui (Come arrivo stile Maps)
function openDir(query) {
  if (!query) return;
  if (window.__ischiaDirections?.showDirectionsToQuery) {
    window.__ischiaDirections.showDirectionsToQuery(query);
  }
}

window.addEventListener('tourist-take-me', (e) => {
  openDir(e.detail?.query);
});

// Intercetta click su risultati ricerca quando è un POI già gestito
document.addEventListener(
  'click',
  (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    if (t.matches?.('[data-poi]')) {
      // tabs già chiama runTakeMe; qui backup
    }
  },
  true
);

// Patch runTakeMe globale se tabs lo espone dopo
const tryPatch = () => {
  // override CTA turista
  const cta = document.getElementById('btn-cta-track');
  if (cta && !cta.dataset.dirHook) {
    cta.dataset.dirHook = '1';
    cta.addEventListener(
      'click',
      (e) => {
        const q = document.getElementById('search-input')?.value?.trim();
        if (q && document.body.classList.contains('mode-turista')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          openDir(q);
        }
      },
      true
    );
  }
  const input = document.getElementById('search-input');
  if (input && !input.dataset.dirHook) {
    input.dataset.dirHook = '1';
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const q = input.value.trim();
        if (q) {
          e.preventDefault();
          openDir(q);
        }
      }
    });
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(tryPatch, 900));
} else {
  setTimeout(tryPatch, 900);
}
