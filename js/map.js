// ============================================================
// IschiaBus – Mappa Leaflet
// ============================================================

import { MAP_CENTER, MAP_ZOOM, LINEA, BUS_REFRESH_MS, POSITION_MAX_AGE_SEC } from './config.js';
import { fetchPosizioniBus } from './supabase.js';
import { getStops, nearestBus, estimateEtaMinutes, haversineKm } from './stops.js';

let map = null;
let stopLayer = null;
let busLayer = null;
let userMarker = null;
let stopMarkers = new Map();
let busMarkers = new Map();
let refreshTimer = null;
let selectedStopId = null;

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

export function initMap(containerId = 'map') {
  if (map) return map;

  map = L.map(containerId, {
    zoomControl: false,
    attributionControl: true
  }).setView(MAP_CENTER, MAP_ZOOM);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '\u00a9 OpenStreetMap'
  }).addTo(map);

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
  stops.forEach(stop => {
    const isSelected = selectedStopId === stop.id;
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
  });
}

export function selectStop(stopId) {
  selectedStopId = stopId;
  stopMarkers.forEach((marker, id) => {
    marker.setIcon(id === stopId ? STOP_ICON_SELECTED : STOP_ICON);
  });
  const stop = getStops().find(s => s.id === stopId);
  if (stop && map) {
    map.setView([stop.lat, stop.lng], 16, { animate: true });
    const m = stopMarkers.get(stopId);
    if (m) m.openPopup();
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
    const ageSec = Math.round((Date.now() - new Date(nearest.bus.updated_at).getTime()) / 1000);
    const ageStr = ageSec < 60 ? `${ageSec}s fa` : `${Math.floor(ageSec / 60)} min fa`;

    html += `<div class="popup-eta">Bus a <strong>${km} km</strong>`;
    if (eta != null) html += ` \u00b7 ~${eta} min`;
    html += `</div>`;
    html += `<div class="popup-meta">Ultimo GPS: ${ageStr}</div>`;
    if (ageSec > 60) {
      html += `<div class="popup-status warn">Dati non freschi</div>`;
    }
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
        m.bindPopup(`<strong>Bus ${LINEA}</strong><br>Velocit\u00e0: ${p.velocita || 0} km/h<br>Aggiornato ${ageSec}s fa`);
        m.addTo(busLayer);
        busMarkers.set(p.codice_anonimo, m);
      }
    });

    if (selectedStopId) {
      const stop = getStops().find(s => s.id === selectedStopId);
      const marker = stopMarkers.get(selectedStopId);
      if (stop && marker) {
        const nearest = nearestBus(stop, positions);
        marker.setPopupContent(buildStopPopup(stop, nearest));
      }
    }

    updateBusStatusBadge(positions.length);
  } catch (e) {
    console.warn('[map] refreshBuses:', e.message);
    updateBusStatusBadge(-1);
  }
}

function updateBusStatusBadge(count) {
  const el = document.getElementById('bus-status');
  if (!el) return;
  if (count < 0) {
    el.textContent = 'Errore connessione';
    el.className = 'bus-status error';
  } else if (count === 0) {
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
  if (map) map.setView(MAP_CENTER, MAP_ZOOM, { animate: true });
}

export function getMap() {
  return map;
}
