// ============================================================
// IschiaBus – Mappa minimal + navigazione piedi / piedi+bus
// + snap GPS bus sulla linea 198
// ============================================================

import { MAP_CENTER, MAP_ZOOM, LINEA, BUS_REFRESH_MS, POSITION_MAX_AGE_SEC } from './config.js';
import { fetchPosizioniBus } from './supabase.js';
import { getStops, nearestBus, estimateEtaMinutes, haversineKm } from './stops.js';
import { buildRoutePolyline, snapToRoute } from './route-snap.js';

let map = null;
let stopLayer = null;
let busLayer = null;
let routeLayer = null;
let lineLayer = null;
let routePolyline = [];
let userMarker = null;
let stopMarkers = new Map();
let busMarkers = new Map();
let refreshTimer = null;
let selectedStopId = null;

let navActive = false;
let navTarget = null;
let navRouteCoords = [];
let navWatchId = null;
let navHeading = 0;
let lastNavPos = null;
let hasCenteredOnUser = false;

const STOP_ICON = L.divIcon({
  className: '',
  html: '<div class="marker-stop"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7]
});
const STOP_ICON_SELECTED = L.divIcon({
  className: '',
  html: '<div class="marker-stop selected"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9]
});
const BUS_ICON = L.divIcon({
  className: '',
  html: '<div class="marker-bus"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11]
});

function userNavIcon(headingDeg) {
  const rot = headingDeg || 0;
  return L.divIcon({
    className: '',
    html: `<div class="marker-nav" style="transform:rotate(${rot}deg)"><div class="marker-nav-arrow"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  });
}

export function initMap(containerId = 'map') {
  if (map) return map;

  map = L.map(containerId, {
    zoomControl: false,
    attributionControl: true
  }).setView(MAP_CENTER, MAP_ZOOM);

  L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, attribution: 'Esri, HERE, Garmin' }
  ).addTo(map);

  L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, opacity: 0.85 }
  ).addTo(map);

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  stopLayer = L.layerGroup().addTo(map);
  busLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  lineLayer = L.layerGroup().addTo(map);

  return map;
}

export function renderStops() {
  if (!map || !stopLayer) return;
  stopLayer.clearLayers();
  stopMarkers.clear();

  getStops().forEach(stop => {
    if (stop.lat == null || stop.lng == null) return;
    const marker = L.marker([stop.lat, stop.lng], {
      icon: selectedStopId === stop.id ? STOP_ICON_SELECTED : STOP_ICON
    });
    marker.on('click', () => {
      window.dispatchEvent(new CustomEvent('stop-selected', { detail: stop }));
    });
    marker.addTo(stopLayer);
    stopMarkers.set(stop.id, marker);
  });
}

/** Disegna la linea 198 (fermate in ordine) e tiene la polilinea per lo snap */
export function drawRouteLine() {
  routePolyline = buildRoutePolyline(getStops());
  if (!map || !lineLayer) return;
  lineLayer.clearLayers();
  if (routePolyline.length < 2) return;
  const coords = routePolyline.map(p => [p.lat, p.lng]);
  L.polyline(coords, {
    color: '#3D6B1E',
    weight: 3,
    opacity: 0.35,
    lineJoin: 'round',
    interactive: false
  }).addTo(lineLayer);
}

export function getRoutePolyline() {
  if (!routePolyline.length) routePolyline = buildRoutePolyline(getStops());
  return routePolyline;
}

export function selectStop(stopId) {
  selectedStopId = stopId;
  stopMarkers.forEach((marker, id) => {
    marker.setIcon(id === stopId ? STOP_ICON_SELECTED : STOP_ICON);
  });
  const stop = getStops().find(s => s.id === stopId || String(s.id) === String(stopId));
  if (stop && map) {
    map.setView([stop.lat, stop.lng], 16, { animate: true });
  }
}

function buildStopPopup(stop, nearest) {
  let html = `<div class="popup-stop"><strong>${stop.nome || 'Fermata'}</strong>`;
  if (nearest) {
    const km = nearest.distanceKm.toFixed(1);
    const eta = estimateEtaMinutes(nearest.distanceKm);
    html += `<div class="popup-eta">Bus a <strong>${km} km</strong>`;
    if (eta != null) html += ` · ~${eta} min`;
    html += `</div>`;
  }
  html += `</div>`;
  return html;
}

export async function refreshBuses() {
  if (!map || !busLayer) return;
  try {
    const positions = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC);
    const activeIds = new Set(positions.map(p => p.codice_anonimo));

    busMarkers.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        busLayer.removeLayer(marker);
        busMarkers.delete(id);
      }
    });

    if (!routePolyline.length) routePolyline = buildRoutePolyline(getStops());

    // Snap: GPS grezzo → punto sulla linea 198 (non mostriamo il grezzo)
    const displayPositions = positions.map(p => {
      if (p.lat == null || p.lng == null) return p;
      const s = snapToRoute(p.lat, p.lng, routePolyline, { maxSnapM: 250 });
      return {
        ...p,
        lat: s.lat,
        lng: s.lng,
        _snapped: s.snapped,
        _raw: s.raw,
        _offRouteM: s.distanceM
      };
    });

    displayPositions.forEach(p => {
      if (p.lat == null || p.lng == null) return;
      if (busMarkers.has(p.codice_anonimo)) {
        busMarkers.get(p.codice_anonimo).setLatLng([p.lat, p.lng]);
      } else {
        const marker = L.marker([p.lat, p.lng], { icon: BUS_ICON, zIndexOffset: 1000 });
        marker.bindPopup(`<strong>Bus ${LINEA}</strong>`);
        marker.addTo(busLayer);
        busMarkers.set(p.codice_anonimo, marker);
      }
    });

    // nearestBus e popup usano posizioni già snappate
    positions.length = 0;
    displayPositions.forEach(p => positions.push(p));

    if (selectedStopId) {
      const stop = getStops().find(s => s.id === selectedStopId);
      const marker = stopMarkers.get(selectedStopId);
      if (stop && marker) {
        marker.setPopupContent(buildStopPopup(stop, nearestBus(stop, positions)));
      }
    }

    const status = document.getElementById('bus-status');
    if (status && !navActive) {
      if (positions.length === 0) {
        status.textContent = 'Nessun bus in tracciamento';
        status.className = 'bus-status empty';
      } else {
        status.textContent = `${positions.length} bus attivi`;
        status.className = 'bus-status active';
      }
    }
  } catch (e) {
    console.warn('[map] refreshBuses', e);
  }
}

export function startBusRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  try { drawRouteLine(); } catch (_) {}
  refreshBuses();
  refreshTimer = setInterval(refreshBuses, BUS_REFRESH_MS);
}

export function showUserPosition(lat, lng, heading) {
  if (!map) return;
  if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) return;
  if (heading != null && !Number.isNaN(heading)) navHeading = heading;

  const icon = navActive
    ? userNavIcon(navHeading)
    : L.divIcon({
        className: '',
        html: '<div class="marker-user"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });

  if (userMarker) {
    userMarker.setLatLng([lat, lng]);
    if (navActive) userMarker.setIcon(icon);
  } else {
    userMarker = L.marker([lat, lng], {
      icon,
      zIndexOffset: 2000,
      interactive: false
    }).addTo(map);
  }

  if (!hasCenteredOnUser && !navActive) {
    hasCenteredOnUser = true;
    try {
      map.setView([lat, lng], Math.max(map.getZoom(), 15), { animate: true });
    } catch (_) {}
  }

  lastNavPos = { lat, lng };
}

export function resetUserCenterFlag() {
  hasCenteredOnUser = false;
}

export function clearRoute() {
  if (routeLayer) routeLayer.clearLayers();
}

export async function showRouteToStop(fromLat, fromLng, toLat, toLng, stopId, style) {
  if (!map) return null;
  if (!style?.keep) clearRoute();

  const url =
    `https://router.project-osrm.org/route/v1/foot/${fromLng},${fromLat};${toLng},${toLat}` +
    `?overview=full&geometries=geojson&steps=true`;

  const color = style?.color || '#0B5C8C';
  const dash = style?.dashArray || null;

  try {
    const res = await fetch(url);
    const data = await res.json();
    if (data.code === 'Ok' && data.routes?.length) {
      const route = data.routes[0];
      const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
      navRouteCoords = (navRouteCoords || []).concat(coords);
      const opts = { color, weight: style?.weight || 5, opacity: 0.9, lineJoin: 'round' };
      if (dash) opts.dashArray = dash;
      L.polyline(coords, opts).addTo(routeLayer);
      return {
        distanceM: route.distance,
        durationS: route.duration,
        coords
      };
    }
  } catch (e) {
    console.warn('[route]', e);
  }

  const coords = [[fromLat, fromLng], [toLat, toLng]];
  navRouteCoords = (navRouteCoords || []).concat(coords);
  const opts = { color, weight: 4 };
  if (dash) opts.dashArray = dash;
  else opts.dashArray = '6 8';
  L.polyline(coords, opts).addTo(routeLayer);
  const dKm = haversineKm(fromLat, fromLng, toLat, toLng);
  return { distanceM: dKm * 1000, durationS: (dKm * 1000) / 1.3, coords };
}

function planBoardStop(fromLat, fromLng, destStop) {
  const stops = getStops() || [];
  if (!stops.length || !destStop) return null;

  let nearest = null;
  let minM = Infinity;
  for (const s of stops) {
    if (s.lat == null || s.lng == null) continue;
    const dM = haversineKm(fromLat, fromLng, s.lat, s.lng) * 1000;
    if (dM < minM) {
      minM = dM;
      nearest = s;
    }
  }
  if (!nearest) return null;

  const same =
    nearest.id === destStop.id ||
    String(nearest.id) === String(destStop.id) ||
    (nearest.nome && destStop.nome && nearest.nome === destStop.nome);

  const destWalkM = haversineKm(fromLat, fromLng, destStop.lat, destStop.lng) * 1000;

  if (same || destWalkM < 350) {
    return { mode: 'walk', board: null, dest: destStop, walkToDestM: destWalkM, walkToBoardM: minM };
  }

  if (minM < destWalkM * 0.55 && minM < 600 && destWalkM > 450) {
    return {
      mode: 'bus',
      board: nearest,
      dest: destStop,
      walkToBoardM: minM,
      walkToDestM: destWalkM
    };
  }

  return { mode: 'walk', board: null, dest: destStop, walkToDestM: destWalkM, walkToBoardM: minM };
}

function setNavPanel({ modeLabel, distText, etaText, stepsHtml }) {
  const overlay = document.getElementById('nav-overlay');
  if (overlay) {
    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');
  }
  const modeEl = document.getElementById('nav-mode');
  const distEl = document.getElementById('nav-dist');
  const etaEl = document.getElementById('nav-eta');
  const stepsEl = document.getElementById('nav-steps');
  if (modeEl) modeEl.textContent = modeLabel || 'Indicazioni';
  if (distEl) distEl.textContent = distText || '—';
  if (etaEl) etaEl.textContent = etaText || '';
  if (stepsEl) stepsEl.innerHTML = stepsHtml || '';
}

export async function startNavigation(stop) {
  if (!stop || stop.lat == null) return;
  navActive = true;
  navTarget = stop;
  navRouteCoords = [];
  clearRoute();

  let fromLat = lastNavPos?.lat;
  let fromLng = lastNavPos?.lng;

  if (fromLat == null && navigator.geolocation) {
    try {
      const pos = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000
        });
      });
      fromLat = pos.coords.latitude;
      fromLng = pos.coords.longitude;
      showUserPosition(fromLat, fromLng);
    } catch (_) {}
  }

  if (fromLat == null) {
    alert('Attiva la posizione per le indicazioni.');
    navActive = false;
    return;
  }

  const plan = planBoardStop(fromLat, fromLng, stop);
  const distEl = document.getElementById('nav-dist');

  if (plan.mode === 'bus' && plan.board) {
    const leg1 = await showRouteToStop(
      fromLat, fromLng, plan.board.lat, plan.board.lng, plan.board.id,
      { color: '#0B5C8C', weight: 5 }
    );
    const busCoords = [[plan.board.lat, plan.board.lng], [stop.lat, stop.lng]];
    L.polyline(busCoords, {
      color: '#3D6B1E',
      weight: 6,
      opacity: 0.85,
      dashArray: '10 10'
    }).addTo(routeLayer);
    try {
      const all = (leg1?.coords || []).concat(busCoords);
      map.fitBounds(L.latLngBounds(all), { padding: [50, 50] });
    } catch (_) {}

    const walkM = Math.round(leg1?.distanceM ?? plan.walkToBoardM);
    const walkMin = Math.max(1, Math.round((leg1?.durationS || walkM / 1.3) / 60));
    const busKm = haversineKm(plan.board.lat, plan.board.lng, stop.lat, stop.lng);
    const busMin = Math.max(3, Math.round((busKm / 18) * 60));
    const totalMin = walkMin + busMin;

    setNavPanel({
      modeLabel: 'A piedi + Bus 198',
      distText: walkM >= 1000 ? `${(walkM / 1000).toFixed(1)} km a piedi` : `${walkM} m a piedi`,
      etaText: `~${totalMin} min totali (piedi ~${walkMin} + bus ~${busMin})`,
      stepsHtml:
        `<div class="step"><span class="badge">1</span><span>Cammina fino a <strong>${plan.board.nome || 'fermata'}</strong> (~${walkMin} min)</span></div>` +
        `<div class="step"><span class="badge bus">198</span><span>Sali sul <strong>bus 198</strong> verso <strong>${stop.nome || 'destinazione'}</strong> (~${busMin} min stimati)</span></div>` +
        `<div class="step"><span class="badge">3</span><span>Scendi a <strong>${stop.nome || 'fermata'}</strong></span></div>`
    });
  } else {
    const info = await showRouteToStop(fromLat, fromLng, stop.lat, stop.lng, stop.id, { color: '#0B5C8C' });
    try {
      if (info?.coords?.length) map.fitBounds(L.latLngBounds(info.coords), { padding: [60, 60] });
    } catch (_) {}
    const m = Math.round(info?.distanceM || plan.walkToDestM || 0);
    const min = Math.max(1, Math.round((info?.durationS || m / 1.3) / 60));
    setNavPanel({
      modeLabel: 'Solo a piedi',
      distText: m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`,
      etaText: `~${min} min a piedi`,
      stepsHtml:
        `<div class="step"><span class="badge">1</span><span>Raggiungi <strong>${stop.nome || 'la fermata'}</strong> a piedi</span></div>`
    });
  }

  if (navWatchId != null) {
    try { navigator.geolocation.clearWatch(navWatchId); } catch (_) {}
  }
  navWatchId = navigator.geolocation.watchPosition(
    (p) => {
      const lat = p.coords.latitude;
      const lng = p.coords.longitude;
      const heading = p.coords.heading;
      if (heading != null && heading >= 0) navHeading = heading;
      showUserPosition(lat, lng, navHeading);
      centerThirdPerson(lat, lng, navHeading);
      if (navTarget && distEl) {
        const dM = Math.round(haversineKm(lat, lng, navTarget.lat, navTarget.lng) * 1000);
        distEl.textContent = dM >= 1000 ? `${(dM / 1000).toFixed(1)} km` : `${dM} m`;
      }
    },
    () => {},
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
  );
}

function centerThirdPerson(lat, lng, heading) {
  if (!map || !navActive) return;
  const h = ((heading || 0) * Math.PI) / 180;
  const offset = 0.00018;
  const cLat = lat + Math.cos(h) * offset;
  const cLng = lng + Math.sin(h) * offset;
  try {
    map.setView([cLat, cLng], Math.max(map.getZoom(), 17), { animate: true });
  } catch (_) {}
}

export function stopNavigation() {
  navActive = false;
  navTarget = null;
  navRouteCoords = [];
  clearRoute();
  if (navWatchId != null) {
    try { navigator.geolocation.clearWatch(navWatchId); } catch (_) {}
    navWatchId = null;
  }
  const overlay = document.getElementById('nav-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    overlay.setAttribute('aria-hidden', 'true');
  }
  if (userMarker) {
    userMarker.setIcon(L.divIcon({
      className: '',
      html: '<div class="marker-user"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    }));
  }
}

export function getMap() {
  return map;
}
