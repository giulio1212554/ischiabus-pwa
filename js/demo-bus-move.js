// ============================================================
// DEMO ONLY – click sul pallino bus → animazione lungo la 198
//
// Per disattivare: elimina questo file e la riga script in index.html
// Nessuna modifica a tracking / supabase / logica live.
// ============================================================

import { getMap } from './map.js';
import { getStops } from './stops.js';
import { buildRoutePolyline } from './route-snap.js';

const DEMO_DURATION_MS = 28000;
const DEMO_STEP_MS = 80;
const BOUND = new WeakSet();
let animating = false;

function collectBusMarkers(map) {
  const out = [];
  if (!map) return out;
  map.eachLayer((layer) => {
    if (typeof layer.eachLayer === 'function') {
      layer.eachLayer((inner) => {
        if (inner instanceof L.Marker) {
          const el = inner.getElement?.();
          if (el && el.querySelector?.('.marker-bus')) out.push(inner);
        }
      });
    } else if (layer instanceof L.Marker) {
      const el = layer.getElement?.();
      if (el && el.querySelector?.('.marker-bus')) out.push(layer);
    }
  });
  return out;
}

function routeCoords() {
  const poly = buildRoutePolyline(getStops() || []);
  if (poly.length >= 2) return poly.map((p) => [p.lat, p.lng]);
  return null;
}

/** Interpola lungo la polilinea (indice progressivo 0…1) */
function pointAlong(coords, t) {
  if (!coords?.length) return null;
  if (t <= 0) return coords[0];
  if (t >= 1) return coords[coords.length - 1];

  let total = 0;
  const seg = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    seg.push(d);
    total += d;
  }
  if (total < 1e-12) return coords[0];

  let target = t * total;
  for (let i = 0; i < seg.length; i++) {
    if (target <= seg[i] || i === seg.length - 1) {
      const f = seg[i] < 1e-12 ? 0 : target / seg[i];
      const a = coords[i];
      const b = coords[i + 1];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    target -= seg[i];
  }
  return coords[coords.length - 1];
}

function animateMarker(marker, coords) {
  if (animating || !marker || !coords?.length) return;
  animating = true;
  const start = performance.now();
  const origin = marker.getLatLng();

  function frame(now) {
    const u = Math.min(1, (now - start) / DEMO_DURATION_MS);
    const pt = pointAlong(coords, u);
    if (pt) marker.setLatLng(pt);
    if (u < 1) {
      requestAnimationFrame(frame);
    } else {
      animating = false;
      // resta a fine percorso (demo); il prossimo refresh live sovrascrive se c'è tracking reale
    }
  }
  requestAnimationFrame(frame);
}

function bindMarkers() {
  const map = getMap();
  if (!map) return;
  const coords = routeCoords();
  if (!coords) return;

  for (const marker of collectBusMarkers(map)) {
    if (BOUND.has(marker)) continue;
    BOUND.add(marker);
    marker.on('click', (e) => {
      if (e?.originalEvent) L.DomEvent.stopPropagation(e.originalEvent);
      animateMarker(marker, coords);
    });
  }
}

/** Se non c'è nessun bus live, mette un pallino demo cliccabile */
function ensureDemoBus() {
  const map = getMap();
  if (!map) return;
  if (collectBusMarkers(map).length > 0) return;
  if (window.__ischiaDemoBus) return;

  const coords = routeCoords();
  if (!coords?.length) return;

  const icon = L.divIcon({
    className: '',
    html: '<div class="marker-bus" title="Demo"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
  const start = coords[Math.floor(coords.length * 0.15)] || coords[0];
  const marker = L.marker(start, { icon, zIndexOffset: 1500 });
  marker.bindPopup('<strong>Bus 198</strong><br><span style="font-size:12px">Demo: tocca per animare</span>');
  marker.addTo(map);
  window.__ischiaDemoBus = marker;
  BOUND.add(marker);
  marker.on('click', (e) => {
    if (e?.originalEvent) L.DomEvent.stopPropagation(e.originalEvent);
    animateMarker(marker, coords);
  });
}

function tick() {
  try {
    ensureDemoBus();
    bindMarkers();
  } catch (e) {
    console.warn('[demo-bus-move]', e);
  }
}

function start() {
  tick();
  setInterval(tick, 1500);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(start, 1200));
} else {
  setTimeout(start, 1200);
}

console.info('[IschiaBus] demo-bus-move attivo — elimina js/demo-bus-move.js per disattivare');
