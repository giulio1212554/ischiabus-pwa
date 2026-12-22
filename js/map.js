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
    const marker = L.marker([stop.lat, stop.lng], {
      icon: selectedStopId === stop.id ? STOP_ICON_SELECTED : STOP_ICON
    });
    marker.bindPopup(buildStopPopup(stop, null));
    marker.on('click', () => {
      selectStop(stop.id);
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
  const stop = getStops().find(s => s.id === stopId);
  if (stop && map && !navActive) {
    map.setView([stop.lat, stop.lng], 16, { animate: true });
  }
}

function buildStopPopup(stop, nearest) {
  let html = `<div class="popup-stop"><strong>${stop.nome || 'Fermata'}</strong>`;
  html += `<div class="popup-meta">Linea ${LINEA}</div>`;
  if (!nearest) {
    html += `<div class="popup-status muted">Nessun bus tracciato al momento</div>`;
  } else {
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
  if (heading != null && !Number.isNaN(heading)) navHeading = heading;

  if (userMarker) {
    userMarker.setLatLng([lat, lng]);
    if (navActive) userMarker.setIcon(userNavIcon(navHeading));
  } else {
    userMarker = L.marker([lat, lng], {
      icon: navActive ? userNavIcon(navHeading) : L.divIcon({
        className: '',
        html: '<div class="marker-user"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      }),
      zIndexOffset: 2000
    }).addTo(map);
  }
  lastNavPos = { lat, lng };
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
        color: '#ffffff', weight: 10, opacity: 0.9, lineCap: 'round', lineJoin: 'round'
      }).addTo(routeLayer);

      L.polyline(coords, {
        color: '#1a73e8', weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round'
      }).addTo(routeLayer);

      showUserPosition(fromLat, fromLng);
      if (stopId != null) selectStop(stopId);

      const bounds = L.latLngBounds(coords);
      map.fitBounds(bounds.pad(0.15), { animate: true, maxZoom: 17 });

      return {
        distanceM: Math.round(route.distance),
        durationMin: Math.max(1, Math.round(route.duration / 60)),
        steps: (route.legs || []).flatMap(leg =>
          (leg.steps || []).map(s => {
            const dist = s.distance != null ? Math.round(s.distance) + ' m' : '';
            const road = s.name || '';
            const man = s.maneuver?.type || '';
            return [man, road, dist].filter(Boolean).join(' · ');
          })
        ).slice(0, 15)
      };
    }
  } catch (e) {
    console.warn('[map] OSRM', e);
  }

  const line = L.polyline([[fromLat, fromLng], [toLat, toLng]], {
    color: '#1a73e8', weight: 5, dashArray: '8 6'
  }).addTo(routeLayer);
  map.fitBounds(line.getBounds().pad(0.2));
  const distM = Math.round(haversineKm(fromLat, fromLng, toLat, toLng) * 1000);
  return {
    distanceM: distM,
    durationMin: Math.max(1, Math.round(distM / 80)),
    steps: ['Cammina verso la fermata']
  };
}

export async function startNavigation(stop) {
  if (!map || !stop) return null;
  navTarget = stop;
  navActive = true;

  document.getElementById('stop-sheet')?.classList.remove('open');

  let overlay = document.getElementById('nav-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'nav-overlay';
    overlay.innerHTML = `
      <div class="nav-top">
        <div class="nav-dist" id="nav-dist">—</div>
        <div class="nav-eta" id="nav-eta">Verso fermata</div>
      </div>
      <button type="button" id="nav-exit" class="nav-exit">Esci</button>
    `;
    document.getElementById('screen-map')?.appendChild(overlay);
    document.getElementById('nav-exit')?.addEventListener('click', stopNavigation);
  }
  overlay.classList.add('active');

  const pos = await new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      p => resolve(p),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  const fromLat = pos?.coords?.latitude ?? MAP_CENTER[0];
  const fromLng = pos?.coords?.longitude ?? MAP_CENTER[1];

  const info = await showRouteToStop(fromLat, fromLng, stop.lat, stop.lng, stop.id);
  updateNavHud(info?.distanceM, info?.durationMin, stop.nome);

  map.setZoom(17, { animate: false });
  centerThirdPerson(fromLat, fromLng, navHeading);

  if (navWatchId != null) navigator.geolocation.clearWatch(navWatchId);
  navWatchId = navigator.geolocation.watchPosition(
    (p) => {
      if (!navActive) return;
      const lat = p.coords.latitude;
      const lng = p.coords.longitude;
      const heading = p.coords.heading;
      if (heading != null && heading >= 0) navHeading = heading;

      showUserPosition(lat, lng, navHeading);
      centerThirdPerson(lat, lng, navHeading);

      if (navTarget) {
        const dKm = haversineKm(lat, lng, navTarget.lat, navTarget.lng);
        const dM = Math.round(dKm * 1000);
        const min = Math.max(1, Math.round(dM / 80));
        updateNavHud(dM, min, navTarget.nome);
        if (dM < 25) updateNavHud(dM, 0, 'Sei arrivato');
      }
    },
    () => {},
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
  );

  return info;
}

function centerThirdPerson(lat, lng, heading) {
  if (!map) return;
  const h = ((heading || 0) * Math.PI) / 180;
  const offset = 0.00018;
  const lat2 = lat + Math.cos(h) * offset;
  const lng2 = lng + Math.sin(h) * offset;
  map.panTo([lat2, lng2], { animate: true, duration: 0.4 });
}

function updateNavHud(distanceM, durationMin, label) {
  const dEl = document.getElementById('nav-dist');
  const eEl = document.getElementById('nav-eta');
  if (dEl) {
    if (distanceM == null) dEl.textContent = '—';
    else if (distanceM < 1000) dEl.textContent = `${distanceM} m`;
    else dEl.textContent = `${(distanceM / 1000).toFixed(1)} km`;
  }
  if (eEl) {
    if (label === 'Sei arrivato') eEl.textContent = 'Sei arrivato alla fermata';
    else if (durationMin != null) eEl.textContent = `~${durationMin} min · ${label || 'Fermata'}`;
    else eEl.textContent = label || 'Navigazione';
  }
  const status = document.getElementById('bus-status');
  if (status && navActive) {
    status.textContent = distanceM != null
      ? `Percorso · ${distanceM < 1000 ? distanceM + ' m' : (distanceM / 1000).toFixed(1) + ' km'}`
      : 'Navigazione';
    status.className = 'bus-status active';
  }
}

export function stopNavigation() {
  navActive = false;
  navTarget = null;
  if (navWatchId != null) {
    navigator.geolocation.clearWatch(navWatchId);
    navWatchId = null;
  }
  clearRoute();
  document.getElementById('nav-overlay')?.classList.remove('active');
  if (userMarker) {
    userMarker.setIcon(L.divIcon({
      className: '',
      html: '<div class="marker-user"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    }));
  }
}

export function isNavigating() {
  return navActive;
}

export function recenter() {
  if (map) map.setView(MAP_CENTER, MAP_ZOOM, { animate: true });
}

export function getMap() {
  return map;
}
