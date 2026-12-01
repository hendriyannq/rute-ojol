import type { LatLng, SearchPlaceResult } from '../types';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeBearing(from: LatLng, to: LatLng): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

/**
 * Shortest distance (in meters) from a point to a polyline of [lng, lat] pairs.
 * Used to detect off-route deviation during live navigation.
 */
export function distanceToPolylineMeters(
  point: LatLng,
  polyline: [number, number][]
): number {
  if (polyline.length === 0) return Infinity;
  if (polyline.length === 1) {
    return haversineMeters(point, { lat: polyline[0][1], lng: polyline[0][0] });
  }

  let minDist = Infinity;
  // Equirectangular local projection around point for fast segment distance
  const cosLat = Math.cos(toRad(point.lat));
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * cosLat;

  for (let i = 0; i < polyline.length - 1; i++) {
    const ax = (polyline[i][0] - point.lng) * metersPerDegLng;
    const ay = (polyline[i][1] - point.lat) * metersPerDegLat;
    const bx = (polyline[i + 1][0] - point.lng) * metersPerDegLng;
    const by = (polyline[i + 1][1] - point.lat) * metersPerDegLat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let dist: number;
    if (lenSq === 0) {
      dist = Math.hypot(ax, ay);
    } else {
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
      const projX = ax + t * dx;
      const projY = ay + t * dy;
      dist = Math.hypot(projX, projY);
    }
    if (dist < minDist) minDist = dist;
  }

  return minDist;
}

/**
 * Parse coordinates or Google Maps share URLs pasted by the driver from WhatsApp.
 */
export function parseCoordsFromInput(input: string): LatLng | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Pattern 1: raw "lat, lng" or "lat lng"
  const rawMatch = trimmed.match(/^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/);
  if (rawMatch) {
    const lat = Number.parseFloat(rawMatch[1]);
    const lng = Number.parseFloat(rawMatch[2]);
    if (isValidCoords(lat, lng)) return { lat, lng };
  }

  // Pattern 2: Google Maps URL @lat,lng or !3dlat!4dlng or q=lat,lng or ll=lat,lng
  const patterns = [
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|destination|center)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /geo:(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
  ];

  for (const regex of patterns) {
    const m = trimmed.match(regex);
    if (m) {
      const lat = Number.parseFloat(m[1]);
      const lng = Number.parseFloat(m[2]);
      if (isValidCoords(lat, lng)) return { lat, lng };
    }
  }

  return null;
}

export function isValidCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

interface PhotonFeature {
  properties?: {
    osm_id?: number;
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    city?: string;
    state?: string;
    country?: string;
  };
  geometry?: {
    coordinates?: [number, number];
  };
}

export async function searchPlaces(
  query: string,
  bias?: LatLng,
  signal?: AbortSignal
): Promise<SearchPlaceResult[]> {
  const directCoords = parseCoordsFromInput(query);
  if (directCoords) {
    return [
      {
        id: `coords_${directCoords.lat}_${directCoords.lng}`,
        name: `Titik Koordinat (${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)})`,
        address: `${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)}`,
        coords: directCoords,
        source: 'parsed',
      },
    ];
  }

  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // Primary: Photon (fast, OSM-based, great autocomplete)
  try {
    const params = new URLSearchParams({
      q: trimmed,
      limit: '6',
    });
    if (bias) {
      params.set('lat', bias.lat.toString());
      params.set('lon', bias.lng.toString());
    }
    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
    });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const features = data.features ?? [];
      if (features.length > 0) {
        return features
          .filter((f) => f.geometry?.coordinates && f.geometry.coordinates.length >= 2)
          .map((f, idx) => {
            const props = f.properties ?? {};
            const [lng, lat] = f.geometry!.coordinates!;
            const streetLine = [props.street, props.housenumber].filter(Boolean).join(' ');
            const name = props.name || streetLine || props.district || 'Lokasi';
            const addressParts = [
              streetLine && streetLine !== name ? streetLine : '',
              props.district,
              props.city,
              props.state,
            ].filter(Boolean);
            return {
              id: `photon_${props.osm_id ?? idx}_${lat.toFixed(5)}`,
              name,
              address: addressParts.join(', ') || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
              coords: { lat, lng },
              source: 'photon' as const,
            };
          });
      }
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
  }

  // Fallback: Nominatim
  try {
    const params = new URLSearchParams({
      q: trimmed,
      format: 'jsonv2',
      limit: '6',
      countrycodes: 'id',
      addressdetails: '1',
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      signal,
    });
    if (res.ok) {
      const items = (await res.json()) as Array<{
        place_id: number;
        display_name: string;
        name?: string;
        lat: string;
        lon: string;
      }>;
      return items.map((item) => {
        const lat = Number.parseFloat(item.lat);
        const lng = Number.parseFloat(item.lon);
        const parts = item.display_name.split(',').map((s) => s.trim());
        return {
          id: `nom_${item.place_id}`,
          name: item.name || parts[0] || 'Lokasi',
          address: parts.slice(0, 3).join(', '),
          coords: { lat, lng },
          source: 'nominatim' as const,
        };
      });
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
  }

  return [];
}

export async function reverseGeocode(coords: LatLng): Promise<{ name: string; address: string }> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lng}`
    );
    if (res.ok) {
      const data = (await res.json()) as {
        name?: string;
        display_name?: string;
        address?: {
          road?: string;
          suburb?: string;
          village?: string;
          city?: string;
          town?: string;
        };
      };
      const road = data.address?.road;
      const area = data.address?.suburb || data.address?.village || data.address?.city || data.address?.town;
      const name = data.name || road || area || 'Titik Peta';
      const address =
        [road, area].filter(Boolean).join(', ') ||
        data.display_name?.split(',').slice(0, 3).join(', ') ||
        `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
      return { name, address };
    }
  } catch {
    // Ignore reverse geocode errors and return raw coords
  }
  return {
    name: 'Titik Peta',
    address: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
  };
}
