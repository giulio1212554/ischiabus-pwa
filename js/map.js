// SkyBus – Mappa minimal + percorso a piedi in-app
import { MAP_CENTER, MAP_ZOOM, LINEA, BUS_REFRESH_MS, POSITION_MAX_AGE_SEC } from './config.js';
import { fetchPosizioniBus } from './supabase.js';
import { getStops, nearestBus, estimateEtaMinutes, haversineKm } from './stops.js';

let map = null;
let stopLayer = null;
let busLayer = null;
let userMarker = null;
let routeLayer = null;
let stopMarkers = new Map();
let busMarkers = new Map();
let refreshTimer = null;
let selectedStopId = null;
let userLat = null;
let userLng = null;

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
const USER_ICON = L.divIcon({
  className: '',
  html: '<div class="marker-user"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8]
});

export function initMap(containerId = 'map') {
  if (map) return map;

  map = L.map(containerId, {
    zoomControl: false,
    attributionControl: true
  }).setView(MAP_CENTER, MAP_ZOOM);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    attribution: '&copy; OSM &copy; CARTO'
  }).addTo(map);

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  stopLayer = L.layerGroup().addTo(map);
  busLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);

  return map;
}

export function renderStops(stops) {
  if (!map || !stopLayer) return;
  stopLayer.clearLayers();
  stopMarkers.clear();
  const bounds = [];
  const list = stops || getStops();
  for (const s of list) {
    if (s.lat == null || s.lng == null) continue;
    const m = L.marker([s.lat, s.lng], {
      icon: selectedStopId === s.id ? STOP_ICON_SELECTED : STOP_ICON
    });
    m.on('click', () => {
      document.dispatchEvent(new CustomEvent('stop-selected', { detail: s }));
    });
    m.addTo(stopLayer);
    stopMarkers.set(s.id, m);
    bounds.push([s.lat, s.lng]);
  }
  if (bounds.length > 2) {
    try { map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 }); } catch (_) {}
  }
}

export function selectStop(stopId) {
  selectedStopId = stopId;
  for (const [id, m] of stopMarkers) {
    m.setIcon(id === stopId ? STOP_ICON_SELECTED : STOP_ICON);
  }
  const m = stopMarkers.get(stopId);
  if (m) map.panTo(m.getLatLng());
}

export function setUserPosition(lat, lng) {
  userLat = lat;
  userLng = lng;
  if (!map) return;
  if (!userMarker) {
    userMarker = L.marker([lat, lng], { icon: USER_ICON }).addTo(map);
  } else {
    userMarker.setLatLng([lat, lng]);
  }
}

export function getUserPosition() {
  return userLat != null ? { lat: userLat, lng: userLng } : null;
}

export function clearRoute() {
  if (routeLayer) routeLayer.clearLayers();
}

export async function showRouteToStop(stop) {
  if (!map || !stop || userLat == null) return null;
  clearRoute();

  const url = `https://router.project-osrm.org/route/v1/foot/${userLng},${userLat};${stop.lng},${stop.lat}?overview=full&geometries=geojson&steps=true`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (data.code !== 'Ok' || !data.routes?.length) {
      const line = L.polyline([[userLat, userLng], [stop.lat, stop.lng]], {
        color: '#0a7ea4', weight: 5, opacity: 0.85, dashArray: '8 6'
      }).addTo(routeLayer);
      map.fitBounds(line.getBounds(), { padding: [50, 50] });
      const distM = Math.round(haversineKm(userLat, userLng, stop.lat, stop.lng) * 1000);
      return {
        distanceM: distM,
        durationMin: Math.max(1, Math.round(distM / 80)),
        steps: ['Cammina verso la fermata (percorso approssimato)']
      };
    }
    const route = data.routes[0];
    const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
    const line = L.polyline(coords, {
      color: '#0a7ea4', weight: 5, opacity: 0.9
    }).addTo(routeLayer);
    map.fitBounds(line.getBounds(), { padding: [50, 50] });

    const steps = [];
    for (const leg of route.legs || []) {
      for (const step of leg.steps || []) {
        const name = step.maneuver?.modifier
          ? `${step.maneuver.type || ''} ${step.maneuver.modifier}`.trim()
          : (step.maneuver?.type || '');
        const road = step.name || '';
        const dist = step.distance != null ? Math.round(step.distance) + ' m' : '';
        const txt = [name, road, dist].filter(Boolean).join(' · ');
        if (txt) steps.push(txt);
      }
    }
    return {
      distanceM: Math.round(route.distance),
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      steps: steps.slice(0, 12)
    };
  } catch (e) {
    console.warn('[map] OSRM error', e);
    const distM = Math.round(haversineKm(userLat, userLng, stop.lat, stop.lng) * 1000);
    L.polyline([[userLat, userLng], [stop.lat, stop.lng]], {
      color: '#0a7ea4', weight: 5, opacity: 0.85, dashArray: '8 6'
    }).addTo(routeLayer);
    return {
      distanceM: distM,
      durationMin: Math.max(1, Math.round(distM / 80)),
      steps: ['Cammina verso la fermata']
    };
  }
}

export async function refreshBuses() {
  if (!busLayer) return;
  try {
    const buses = await fetchPosizioniBus(LINEA, POSITION_MAX_AGE_SEC);
    busLayer.clearLayers();
    busMarkers.clear();
    for (const b of buses || []) {
      if (b.lat == null || b.lng == null) continue;
      const m = L.marker([b.lat, b.lng], { icon: BUS_ICON }).addTo(busLayer);
      busMarkers.set(b.codice_anonimo || b.id, m);
    }
    const el = document.getElementById('bus-status');
    if (el) {
      if ((buses || []).length === 0) {
        el.textContent = 'Nessun bus tracciato ora';
        el.classList.add('empty');
      } else {
        el.textContent = `${buses.length} bus in linea`;
        el.classList.remove('empty');
      }
    }
  } catch (e) {
    console.warn('[map] buses', e);
  }
}

export function startBusRefresh() {
  refreshBuses();
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(refreshBuses, BUS_REFRESH_MS);
}

export function getMap() { return map; }
