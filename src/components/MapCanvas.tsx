import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import type { CalculatedRoute, LatLng, RouteStop } from '../types';

const PRIMARY_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

const FALLBACK_RASTER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    },
  },
  layers: [
    {
      id: 'osm-raster',
      type: 'raster',
      source: 'osm',
    },
  ],
};

interface MapCanvasProps {
  driverLocation: LatLng;
  driverHeading?: number | null;
  stops: RouteStop[];
  route: CalculatedRoute | null;
  activeLegIndex?: number;
  navMode?: boolean;
  followGps?: boolean;
  rotateWithHeading?: boolean;
  onUserPanMap?: () => void;
  pickMode?: boolean;
  pickedCoords?: LatLng | null;
  onMapPick?: (coords: LatLng) => void;
  className?: string;
}

function createStopMarkerEl(stop: RouteStop, index: number, isActive: boolean): HTMLDivElement {
  const el = document.createElement('div');
  el.style.display = 'flex';
  el.style.flexDirection = 'column';
  el.style.alignItems = 'center';
  el.style.pointerEvents = 'none';

  const badge = document.createElement('div');
  badge.style.display = 'flex';
  badge.style.alignItems = 'center';
  badge.style.justifyContent = 'center';
  badge.style.fontWeight = '700';
  badge.style.fontSize = '12px';
  badge.style.borderRadius = '9999px';
  badge.style.border = '2.5px solid #ffffff';
  badge.style.boxShadow = '0 3px 8px rgba(15,23,42,0.28)';

  if (stop.role === 'pickup') {
    badge.style.width = isActive ? '34px' : '28px';
    badge.style.height = isActive ? '34px' : '28px';
    badge.style.background = stop.completed ? '#94a3b8' : isActive ? '#2563eb' : '#0f172a';
    badge.style.color = '#ffffff';
    badge.textContent = stop.completed ? '✓' : String(index + 1);
  } else if (stop.role === 'customer') {
    badge.style.padding = '4px 10px';
    badge.style.background = stop.completed ? '#64748b' : '#d97706';
    badge.style.color = '#ffffff';
    badge.textContent = 'Pelanggan';
  } else {
    badge.style.padding = '4px 10px';
    badge.style.background = '#059669';
    badge.style.color = '#ffffff';
    badge.textContent = 'Pulang';
  }

  el.appendChild(badge);
  return el;
}

export function MapCanvas({
  driverLocation,
  driverHeading,
  stops,
  route,
  activeLegIndex = 0,
  navMode = false,
  followGps = false,
  rotateWithHeading = true,
  onUserPanMap,
  pickMode = false,
  pickedCoords = null,
  onMapPick,
  className = '',
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleLoadedRef = useRef(false);
  const fallbackAppliedRef = useRef(false);
  const driverMarkerRef = useRef<maplibregl.Marker | null>(null);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const stopMarkersRef = useRef<maplibregl.Marker[]>([]);
  const onMapPickRef = useRef(onMapPick);
  const onUserPanRef = useRef(onUserPanMap);
  const pickModeRef = useRef(pickMode);

  onMapPickRef.current = onMapPick;
  onUserPanRef.current = onUserPanMap;
  pickModeRef.current = pickMode;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      style: PRIMARY_STYLE_URL,
      center: [driverLocation.lng, driverLocation.lat],
      zoom: navMode ? 17 : 14,
      pitch: navMode ? 45 : 0,
      attributionControl: { compact: true },
    });

    mapRef.current = map;

    const ensureRouteLayers = () => {
      if (!map.getSource('upcoming-route')) {
        map.addSource('upcoming-route', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
        map.addLayer({
          id: 'upcoming-route-line',
          type: 'line',
          source: 'upcoming-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#64748b',
            'line-width': 5,
            'line-opacity': 0.65,
            'line-dasharray': [1.5, 1.5],
          },
        });
      }

      if (!map.getSource('active-route')) {
        map.addSource('active-route', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
        map.addLayer({
          id: 'active-route-casing',
          type: 'line',
          source: 'active-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#ffffff',
            'line-width': 10,
            'line-opacity': 0.95,
          },
        });
        map.addLayer({
          id: 'active-route-line',
          type: 'line',
          source: 'active-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#2563eb',
            'line-width': 6,
            'line-opacity': 1,
          },
        });
      }
    };

    map.on('style.load', () => {
      styleLoadedRef.current = true;
      ensureRouteLayers();
    });

    map.on('error', () => {
      if (!styleLoadedRef.current && !fallbackAppliedRef.current) {
        fallbackAppliedRef.current = true;
        map.setStyle(FALLBACK_RASTER_STYLE);
      }
    });

    map.on('dragstart', (e) => {
      if (e.originalEvent) {
        onUserPanRef.current?.();
      }
    });

    map.on('click', (e) => {
      if (pickModeRef.current && onMapPickRef.current) {
        onMapPickRef.current({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      }
    });

    // Driver directional marker (navigation chevron in navMode, pulse dot otherwise)
    const driverEl = document.createElement('div');
    if (navMode) {
      driverEl.style.width = '40px';
      driverEl.style.height = '40px';
      driverEl.style.borderRadius = '9999px';
      driverEl.style.background = '#ffffff';
      driverEl.style.boxShadow = '0 4px 14px rgba(15,23,42,0.28)';
      driverEl.style.border = '2px solid #e2e8f0';
      driverEl.style.display = 'flex';
      driverEl.style.alignItems = 'center';
      driverEl.style.justifyContent = 'center';
      driverEl.innerHTML =
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="#2563eb" xmlns="http://www.w3.org/2000/svg"><path d="M12 2L19.5 20.5L12 16.5L4.5 20.5L12 2Z"/></svg>';
    } else {
      driverEl.className = 'driver-pulse-ring';
      const dot = document.createElement('div');
      dot.className = 'driver-pulse-dot';
      driverEl.appendChild(dot);
    }

    driverMarkerRef.current = new maplibregl.Marker({
      element: driverEl,
      anchor: 'center',
      rotationAlignment: navMode ? 'map' : 'viewport',
      pitchAlignment: navMode ? 'map' : 'viewport',
    })
      .setLngLat([driverLocation.lng, driverLocation.lat])
      .addTo(map);

    return () => {
      stopMarkersRef.current.forEach((m) => m.remove());
      stopMarkersRef.current = [];
      driverMarkerRef.current?.remove();
      pickMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
      styleLoadedRef.current = false;
    };
    // Initialize map once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update driver marker & camera follow
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    driverMarkerRef.current?.setLngLat([driverLocation.lng, driverLocation.lat]);
    if (navMode && typeof driverHeading === 'number' && !Number.isNaN(driverHeading)) {
      driverMarkerRef.current?.setRotation(driverHeading);
    }

    if (navMode && followGps) {
      const targetBearing = rotateWithHeading
        ? typeof driverHeading === 'number' && !Number.isNaN(driverHeading)
          ? driverHeading
          : map.getBearing()
        : 0;

      map.easeTo({
        center: [driverLocation.lng, driverLocation.lat],
        zoom: 17.5,
        pitch: rotateWithHeading ? 52 : 25,
        bearing: targetBearing,
        padding: { top: 120, bottom: 230, left: 0, right: 0 },
        duration: 360,
      });
    }
  }, [driverLocation.lat, driverLocation.lng, driverHeading, navMode, followGps, rotateWithHeading]);

  // Update stop markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];

    let pickupCounter = 0;
    stops.forEach((stop, idx) => {
      const displayIdx = stop.role === 'pickup' ? pickupCounter++ : idx;
      const el = createStopMarkerEl(stop, displayIdx, navMode && idx === activeLegIndex);
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([stop.coords.lng, stop.coords.lat])
        .addTo(map);
      stopMarkersRef.current.push(marker);
    });
  }, [stops, navMode, activeLegIndex]);

  // Update pick marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pickMode && pickedCoords) {
      if (!pickMarkerRef.current) {
        pickMarkerRef.current = new maplibregl.Marker({ color: '#dc2626' })
          .setLngLat([pickedCoords.lng, pickedCoords.lat])
          .addTo(map);
      } else {
        pickMarkerRef.current.setLngLat([pickedCoords.lng, pickedCoords.lat]);
      }
    } else {
      pickMarkerRef.current?.remove();
      pickMarkerRef.current = null;
    }
  }, [pickMode, pickedCoords]);

  // Update route polylines and fit bounds in planner mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyData = () => {
      const activeSource = map.getSource('active-route') as maplibregl.GeoJSONSource | undefined;
      const upcomingSource = map.getSource('upcoming-route') as maplibregl.GeoJSONSource | undefined;
      if (!activeSource || !upcomingSource) return;

      if (!route || route.legGeometries.length === 0) {
        activeSource.setData({ type: 'FeatureCollection', features: [] });
        upcomingSource.setData({ type: 'FeatureCollection', features: [] });
        return;
      }

      if (navMode) {
        const activeCoords = route.legGeometries[activeLegIndex] ?? [];
        const upcomingCoords = route.legGeometries
          .slice(activeLegIndex + 1)
          .map((coords) => ({
            type: 'Feature' as const,
            properties: {},
            geometry: { type: 'LineString' as const, coordinates: coords },
          }));

        activeSource.setData({
          type: 'FeatureCollection',
          features:
            activeCoords.length >= 2
              ? [
                  {
                    type: 'Feature',
                    properties: {},
                    geometry: { type: 'LineString', coordinates: activeCoords },
                  },
                ]
              : [],
        });

        upcomingSource.setData({
          type: 'FeatureCollection',
          features: upcomingCoords,
        });
      } else {
        upcomingSource.setData({ type: 'FeatureCollection', features: [] });
        activeSource.setData({
          type: 'FeatureCollection',
          features:
            route.geometry.length >= 2
              ? [
                  {
                    type: 'Feature',
                    properties: {},
                    geometry: { type: 'LineString', coordinates: route.geometry },
                  },
                ]
              : [],
        });
      }
    };

    if (styleLoadedRef.current) {
      applyData();
    } else {
      map.once('style.load', applyData);
    }

    if (!navMode && !pickMode && stops.length > 0) {
      const bounds = new maplibregl.LngLatBounds(
        [driverLocation.lng, driverLocation.lat],
        [driverLocation.lng, driverLocation.lat]
      );
      stops.forEach((s) => bounds.extend([s.coords.lng, s.coords.lat]));
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 500 });
    }
  }, [route, navMode, activeLegIndex, pickMode, stops, driverLocation.lat, driverLocation.lng]);

  // Reset tilt and padding when exiting navMode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!navMode) {
      map.easeTo({
        pitch: 0,
        bearing: 0,
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        duration: 400,
      });
    }
  }, [navMode]);

  return (
    <div className={`relative w-full h-full overflow-hidden bg-slate-200 ${className}`}>
      <div ref={containerRef} className="w-full h-full" />
      {pickMode && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-10 rounded-full bg-slate-900/90 px-4 py-1.5 text-xs font-semibold text-white shadow-md">
          Ketuk peta untuk menentukan titik lokasi
        </div>
      )}
    </div>
  );
}
