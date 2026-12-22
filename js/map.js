// ============================================================
// IschiaBus – Mappa minimal bianca + navigazione stile Maps
// ============================================================

import { MAP_CENTER, MAP_ZOOM, LINEA, BUS_REFRESH_MS, POSITION_MAX_AGE_SEC } from './config.js';
import { fetchPosizioniBus } from './supabase.js';
import { getStops, nearestBus, estimateEtaMinutes, haversineKm } from './stops.js';

let map = null;
let stopLayer = null;
let busLayer = null;
let routeLayer = null;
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

    positions.forEach(p => {
      if (p.lat == null || p.lng == null) return;
      if (busMarkers.has(p.codice_anonimo)) {
        busMarkers.get(p.codice_anonimo).setLatLng([p.lat, p.lng]);
      } else {
        const m = L.marker([p.lat, p.lng], { icon: BUS_ICON, zIndexOffset: 1000 });
        m.bindPopup(`<strong>Bus ${LINEA}</strong>`);
        m.addTo(busLayer);
        busMarkers.set(p.codice_anonimo, m);
      }
    });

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

  // Prima posizione: centra la mappa sull'utente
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

export async function showRouteToStop(fromLat, fromLng, toLat, toLng, stopId) {
  if (!map) return null;
  clearRoute();

  const url =
    `https://router.project-osrm.org/route/v1/foot/${fromLng},${fromLat};${toLng},${toLat}` +
    `?overview=full&geometries=geojson&steps=true`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    if (data.code === 'Ok' && data.routes?.length) {
      const route = data.routes[0];
      const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
      navRouteCoords = coords;
      L.polyline(coords, {
        color: '#0B5C8C',
        weight: 5,
        opacity: 0.9,
        lineJoin: 'round'
      }).addTo(routeLayer);
      try {
        map.fitBounds(L.latLngBounds(coords), { padding: [60, 60] });
      } catch (_) {}
      return {
        distanceM: route.distance,
        durationS: route.duration,
        coords
      };
    }
  } catch (e) {
    console.warn('[route]', e);
  }

  // Fallback linea retta
  const coords = [[fromLat, fromLng], [toLat, toLng]];
  navRouteCoords = coords;
  L.polyline(coords, { color: '#0B5C8C', weight: 4, dashArray: '6 8' }).addTo(routeLayer);
  const dKm = haversineKm(fromLat, fromLng, toLat, toLng);
  return { distanceM: dKm * 1000, durationS: (dKm * 1000) / 1.3, coords };
}

export async function startNavigation(stop) {
  if (!stop || stop.lat == null) return;
  navActive = true;
  navTarget = stop;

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

  const info = await showRouteToStop(fromLat, fromLng, stop.lat, stop.lng, stop.id);
  const overlay = document.getElementById('nav-overlay');
  if (overlay) overlay.classList.add('active');

  const distEl = document.getElementById('nav-dist');
  const etaEl = document.getElementById('nav-eta');
  if (info && distEl) {
    const m = Math.round(info.distanceM);
    distEl.textContent = m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`;
  }
  if (info && etaEl) {
    const min = Math.max(1, Math.round((info.durationS || 0) / 60));
    etaEl.textContent = `~${min} min a piedi`;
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
      // aggiorna distanza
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
  // leggero offset in avanti rispetto alla direzione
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
  if (overlay) overlay.classList.remove('active');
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
