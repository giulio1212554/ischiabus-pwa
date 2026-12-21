// ============================================================
// IschiaBus – Mappa Leaflet
// ============================================================

import { MAP_CENTER, MAP_ZOOM, LINEA, BUS_REFRESH_MS, POSITION_MAX_AGE_SEC } from './config.js';
import { fetchPosizioniBus } from './supabase.js';
import { getStops, nearestBus, estimateEtaMinutes } from './stops.js';

let map = null;
let stopLayer = null;
let busLayer = null;
let userMarker = null;
let stopMarkers = new Map();
let busMarkers = new Map();
let refreshTimer = null;
let selectedStopId = null;

const ISCHIA_BOUNDS = L.latLngBounds(
  [40.690, 13.850],
  [40.760, 13.960]
);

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

function sameId(a, b) {
  return a === b || String(a) === String(b) || Number(a) === Number(b);
}

export function getSelectedStopId() {
  return selectedStopId;
}

export function initMap(containerId = 'map') {
  if (map) return map;

  map = L.map(containerId, {
    zoomControl: false,
    attributionControl: false,
    maxBounds: ISCHIA_BOUNDS.pad(0.15),
    maxBoundsViscosity: 0.6,
    minZoom: 11
  }).setView(MAP_CENTER, 12);

  L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 16, attribution: '' }
  ).addTo(map);

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  stopLayer = L.layerGroup().addTo(map);
  busLayer = L.layerGroup().addTo(map);

  return map;
}

export function renderStops() {
  if (!map || !stopLayer) return;
  stopLayer.clearLayers();
  stopMarkers.clear();

  const stops = getStops();
  const latlngs = [];

  stops.forEach(stop => {
    if (stop.lat == null || stop.lng == null) return;
    const isSelected = sameId(selectedStopId, stop.id);
    const marker = L.marker([stop.lat, stop.lng], {
      icon: isSelected ? STOP_ICON_SELECTED : STOP_ICON
    });

    marker.bindPopup(buildStopPopup(stop, null));
    marker.on('click', () => {
      selectStop(stop.id);
      window.dispatchEvent(new CustomEvent('stop-selected', { detail: stop }));
    });

    marker.addTo(stopLayer);
    stopMarkers.set(stop.id, marker);
    latlngs.push([stop.lat, stop.lng]);
  });

  if (latlngs.length > 0) {
    map.fitBounds(L.latLngBounds(latlngs).pad(0.12));
  } else {
    map.fitBounds(ISCHIA_BOUNDS);
  }
}

export function selectStop(stopId) {
  selectedStopId = stopId;
  stopMarkers.forEach((marker, id) => {
    marker.setIcon(sameId(id, stopId) ? STOP_ICON_SELECTED : STOP_ICON);
  });
  const stop = getStops().find(s => sameId(s.id, stopId));
  if (stop && map) {
    map.setView([stop.lat, stop.lng], 15, { animate: true });
    const m = stopMarkers.get(stop.id);
    if (m) m.openPopup();
  }
}

function buildStopPopup(stop, nearest) {
  let html = `<div class="popup-stop"><strong>${stop.nome || 'Fermata'}</strong>`;
  html += `<div class="popup-meta">Linea ${LINEA}</div>`;

  if (!nearest) {
    html += `<div class="popup-status muted">Nessun bus tracciato al momento</div>`;
  } else {
    const m = Math.round(nearest.distanceKm * 1000);
    const distStr = m < 1000 ? `${m} m` : `${nearest.distanceKm.toFixed(1)} km`;
    const eta = estimateEtaMinutes(nearest.distanceKm, nearest.bus?.velocita);
    const ageSec = Math.round((Date.now() - new Date(nearest.bus.updated_at).getTime()) / 1000);
    const ageStr = ageSec < 60 ? `${ageSec}s fa` : `${Math.floor(ageSec / 60)} min fa`;

    html += `<div class="popup-eta">Bus a <strong>${distStr}</strong>`;
    if (eta != null) html += ` · ~${eta} min`;
    html += `</div>`;
    html += `<div class="popup-meta">Ultimo GPS: ${ageStr}</div>`;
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
        const ageSec = Math.round((Date.now() - new Date(p.updated_at).getTime()) / 1000);
        m.bindPopup(`<strong>Bus ${LINEA}</strong><br>Velocità: ${p.velocita || 0} km/h<br>Aggiornato ${ageSec}s fa`);
        m.addTo(busLayer);
        busMarkers.set(p.codice_anonimo, m);
      }
    });

    if (selectedStopId != null) {
      const stop = getStops().find(s => sameId(s.id, selectedStopId));
      const marker = stop ? stopMarkers.get(stop.id) : null;
      if (stop && marker) {
        const nearest = nearestBus(stop, positions);
        marker.setPopupContent(buildStopPopup(stop, nearest));
      }
    }

    updateBusStatusBadge(positions.length);
  } catch (e) {
    console.warn('[map] refreshBuses:', e.message);
    updateBusStatusBadge(0);
  }
}

function updateBusStatusBadge(count) {
  const el = document.getElementById('bus-status');
  if (!el) return;
  if (count <= 0) {
    el.textContent = 'Nessun bus tracciato';
    el.className = 'bus-status empty';
  } else {
    el.textContent = `${count} bus in movimento`;
    el.className = 'bus-status active';
  }
}

export function startBusRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshBuses();
  refreshTimer = setInterval(refreshBuses, BUS_REFRESH_MS);
}

export function showUserPosition(lat, lng) {
  if (!map) return;
  if (userMarker) {
    userMarker.setLatLng([lat, lng]);
  } else {
    const icon = L.divIcon({
      className: '',
      html: '<div class="marker-user"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });
    userMarker = L.marker([lat, lng], { icon, zIndexOffset: 500 }).addTo(map);
  }
}

export function recenter() {
  const stops = getStops();
  if (map && stops.length) {
    map.fitBounds(L.latLngBounds(stops.map(s => [s.lat, s.lng])).pad(0.12), { animate: true });
  } else if (map) {
    map.fitBounds(ISCHIA_BOUNDS, { animate: true });
  }
}

export function getMap() {
  return map;
}
