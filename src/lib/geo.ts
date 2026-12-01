import { Capacitor, CapacitorHttp } from '@capacitor/core';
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

export function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function angleDiffDegrees(a: number, b: number): number {
  const diff = ((b - a + 540) % 360) - 180;
  return Math.abs(diff);
}

/**
 * Interpolate smoothly across the 0/360 degree wrap boundary.
 */
export function smoothAngle(current: number | null, target: number, factor = 0.45): number {
  const cleanTarget = normalizeAngle(target);
  if (current === null || Number.isNaN(current)) return cleanTarget;
  const cleanCurrent = normalizeAngle(current);
  const delta = ((cleanTarget - cleanCurrent + 540) % 360) - 180;
  return normalizeAngle(cleanCurrent + delta * factor);
}

export function distanceToPolylineMeters(
  point: LatLng,
  polyline: [number, number][]
): number {
  if (polyline.length === 0) return Infinity;
  if (polyline.length === 1) {
    return haversineMeters(point, { lat: polyline[0][1], lng: polyline[0][0] });
  }

  let minDist = Infinity;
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

/**
 * Extract coordinates from raw "lat, lng" or full Google Maps URLs.
 */
export function parseCoordsFromInput(input: string): LatLng | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const rawMatch = trimmed.match(/^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/);
  if (rawMatch) {
    const lat = Number.parseFloat(rawMatch[1]);
    const lng = Number.parseFloat(rawMatch[2]);
    if (isValidCoords(lat, lng)) return { lat, lng };
  }

  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|destination|center|sll)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /\/maps\/search\/(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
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

export function extractGooglePlaceTitle(url: string): string | null {
  try {
    const placeMatch = url.match(/\/maps\/place\/([^/@?]+)/);
    if (placeMatch?.[1]) {
      return decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
    }
    const parsed = new URL(url);
    const qParam = parsed.searchParams.get('q') || parsed.searchParams.get('query');
    if (qParam && !parseCoordsFromInput(qParam)) {
      return qParam.trim();
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}

export function extractGoogleMapsShortUrl(input: string): string | null {
  const match = input.match(
    /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\/[^\s]+/i
  );
  return match ? match[0] : null;
}

function extractCoordsFromGoogleHtml(html: string): LatLng | null {
  if (!html) return null;
  const patterns = [
    /!3d(-?\d{1,2}\.\d{4,})!4d(-?\d{1,3}\.\d{4,})/,
    /@(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})/,
    /center=(-?\d{1,2}\.\d{4,})%2C(-?\d{1,3}\.\d{4,})/i,
    /ll=(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})/,
  ];
  for (const regex of patterns) {
    const m = html.match(regex);
    if (m) {
      const lat = Number.parseFloat(m[1]);
      const lng = Number.parseFloat(m[2]);
      // Sanity check for valid non-zero coords
      if (isValidCoords(lat, lng) && (Math.abs(lat) > 0.01 || Math.abs(lng) > 0.01)) {
        return { lat, lng };
      }
    }
  }
  return null;
}

/**
 * Expand Google Maps shortlinks (maps.app.goo.gl / goo.gl/maps) using native CapacitorHttp
 * on Android (bypasses CORS) or fetch fallback on web.
 */
export async function resolveGoogleMapsUrl(
  rawUrl: string,
  bias?: LatLng
): Promise<SearchPlaceResult | null> {
  const directCoords = parseCoordsFromInput(rawUrl);
  const directTitle = extractGooglePlaceTitle(rawUrl);
  if (directCoords) {
    const label = directTitle || 'Titik Google Maps';
    const shortName = label.split(',')[0]?.trim() || label;
    return {
      id: `gmaps_${directCoords.lat}_${directCoords.lng}`,
      name: shortName,
      address: directTitle || `${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)}`,
      coords: directCoords,
      source: 'gmaps',
    };
  }

  let finalUrl = rawUrl;
  let bodyText = '';

  if (Capacitor.isNativePlatform()) {
    try {
      const res = await CapacitorHttp.get({
        url: rawUrl,
        responseType: 'text',
        connectTimeout: 8000,
        readTimeout: 8000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
        },
      });
      if (res.url) finalUrl = res.url;
      if (typeof res.data === 'string') bodyText = res.data;
    } catch {
      // Fall through to web methods if native call fails
    }
  } else {
    try {
      const res = await fetch(rawUrl, { redirect: 'follow' });
      if (res.url) finalUrl = res.url;
      bodyText = await res.text();
    } catch {
      // Browser CORS often blocks maps.app.goo.gl; try public unshorten JSON API as web preview helper
      try {
        const res = await fetch(
          `https://unshorten.me/json/${encodeURIComponent(rawUrl)}`
        );
        if (res.ok) {
          const data = (await res.json()) as { resolved_url?: string; success?: boolean };
          if (data.resolved_url) finalUrl = data.resolved_url;
        }
      } catch {
        // Ignore
      }
    }
  }

  const resolvedCoords =
    parseCoordsFromInput(finalUrl) ?? extractCoordsFromGoogleHtml(bodyText);
  const resolvedTitle = extractGooglePlaceTitle(finalUrl);

  if (resolvedCoords) {
    const fullAddress =
      resolvedTitle || `${resolvedCoords.lat.toFixed(5)}, ${resolvedCoords.lng.toFixed(5)}`;
    const shortName = fullAddress.split(',')[0]?.trim() || fullAddress;
    return {
      id: `gmaps_${resolvedCoords.lat}_${resolvedCoords.lng}`,
      name: shortName,
      address: fullAddress,
      coords: resolvedCoords,
      source: 'gmaps',
    };
  }

  // If link expanded to a place/search query without embedded coords, geocode the title
  if (resolvedTitle) {
    const geocoded = await searchOsmOnly(resolvedTitle, bias);
    if (geocoded.length > 0) return geocoded[0];
  }

  return null;
}

/**
 * Clean verbose Indonesian Google Maps addresses so OSM (Photon/Nominatim) can match them.
 * Example:
 * "Jl. Setara 2 49-35, Tanjung, Kec. Lamongan, Kabupaten Lamongan, Jawa Timur 62218"
 * -> ["Jl. Setara 2, Tanjung, Lamongan, Jawa Timur", "Jl. Setara 2, Tanjung, Lamongan", "Tanjung, Lamongan"]
 */
export function buildIndonesianQueryVariants(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const variants: string[] = [trimmed];

  const rawCleaned = trimmed
    // Remove 5-digit Indonesian postal code
    .replace(/\b\d{5}\b/g, ' ')
    // Remove house number ranges or No. XX, Blok, RT/RW
    .replace(/\b(?:no\.?|nomor|blok|kav\.?)\s*[a-z0-9/-]+/gi, ' ')
    .replace(/\b(?:rt|rw)\.?\s*\d+(?:\s*\/\s*(?:rw)?\.?\s*\d+)?/gi, ' ')
    .replace(/\b\d{1,4}\s*[-/]\s*\d{1,4}[a-z]?\b/gi, ' ')
    // Remove Indonesian administrative prefixes (note: optional dot is followed by whitespace, not \b)
    .replace(/\b(?:kecamatan|kec\.?|kelurahan|kel\.?|desa|kabupaten|kab\.?|provinsi|prov\.?)\s+/gi, '')
    .replace(/\s*,\s*/g, ', ')
    .replace(/,\s*,+/g, ',')
    .replace(/\s{2,}/g, ' ')
    .replace(/^,\s*|\s*,$/g, '')
    .trim();

  // Deduplicate adjacent identical segments (e.g. "Kec. Lamongan, Kabupaten Lamongan" -> "Lamongan")
  const parts: string[] = [];
  for (const seg of rawCleaned.split(',').map((p) => p.trim()).filter(Boolean)) {
    const prev = parts[parts.length - 1];
    if (!prev || prev.toLowerCase() !== seg.toLowerCase()) {
      parts.push(seg);
    }
  }

  const cleaned = parts.join(', ');

  if (cleaned && !variants.includes(cleaned)) {
    variants.push(cleaned);
  }

  // Also expand "Jl." -> "Jalan"
  const jalanExpanded = cleaned.replace(/\bJl\.?\s+/gi, 'Jalan ');
  if (jalanExpanded && !variants.includes(jalanExpanded)) {
    variants.push(jalanExpanded);
  }

  // Street + Kelurahan/Kecamatan + Kabupaten (skipping Province)
  if (parts.length >= 4) {
    const withoutProvince = parts.slice(0, -1).join(', ');
    if (!variants.includes(withoutProvince)) variants.push(withoutProvince);
  }

  // First part + second-to-last part (e.g. "Jl. Setara 2, Lamongan")
  if (parts.length >= 3) {
    const streetAndCity = `${parts[0]}, ${parts[parts.length - 2]}`;
    if (!variants.includes(streetAndCity)) variants.push(streetAndCity);
  }

  // Area-level fallback (drop first hyper-specific street/warung segment)
  if (parts.length >= 2) {
    const areaFallback = parts.slice(1, Math.min(parts.length, 3)).join(', ');
    if (areaFallback && !variants.includes(areaFallback)) {
      variants.push(areaFallback);
    }
  }

  return variants;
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
  };
  geometry?: {
    coordinates?: [number, number];
  };
}

async function queryPhoton(
  q: string,
  bias?: LatLng,
  signal?: AbortSignal
): Promise<SearchPlaceResult[]> {
  try {
    const params = new URLSearchParams({ q, limit: '6' });
    if (bias) {
      params.set('lat', bias.lat.toString());
      params.set('lon', bias.lng.toString());
    }
    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const features = data.features ?? [];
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
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    return [];
  }
}

async function queryNominatim(
  q: string,
  signal?: AbortSignal
): Promise<SearchPlaceResult[]> {
  try {
    const params = new URLSearchParams({
      q,
      format: 'jsonv2',
      limit: '6',
      countrycodes: 'id',
      addressdetails: '1',
    });
    const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;

    let items: Array<{
      place_id: number;
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
    }> = [];

    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({
        url,
        headers: { 'User-Agent': 'RuteOjolApp/1.0' },
        connectTimeout: 6000,
        readTimeout: 6000,
      });
      if (res.status >= 200 && res.status < 300 && Array.isArray(res.data)) {
        items = res.data;
      }
    } else {
      const res = await fetch(url, { signal });
      if (res.ok) items = await res.json();
    }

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
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    return [];
  }
}

async function searchOsmOnly(
  query: string,
  bias?: LatLng,
  signal?: AbortSignal
): Promise<SearchPlaceResult[]> {
  const variants = buildIndonesianQueryVariants(query);

  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i];
    const photonResults = await queryPhoton(variant, bias, signal);
    if (photonResults.length > 0) {
      // Mark area-level fallback (last variant when query had commas) clearly
      const isAreaFallback = i === variants.length - 1 && variants.length > 2 && query.includes(',');
      if (isAreaFallback) {
        return photonResults.map((r) => ({
          ...r,
          isApproxArea: true,
        }));
      }
      return photonResults;
    }

    // Try Nominatim on primary & first cleaned variant
    if (i <= 1 || i === variants.length - 1) {
      const nomResults = await queryNominatim(variant, signal);
      if (nomResults.length > 0) {
        const isAreaFallback = i === variants.length - 1 && variants.length > 2 && query.includes(',');
        return nomResults.map((r) => ({
          ...r,
          isApproxArea: isAreaFallback,
        }));
      }
    }
  }

  return [];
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

  const gmapsUrl = extractGoogleMapsShortUrl(query);
  if (gmapsUrl) {
    const resolved = await resolveGoogleMapsUrl(gmapsUrl, bias);
    return resolved ? [resolved] : [];
  }

  if (query.includes('google.com/maps') || query.includes('maps.google.')) {
    const resolved = await resolveGoogleMapsUrl(query.trim(), bias);
    return resolved ? [resolved] : [];
  }

  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  return searchOsmOnly(trimmed, bias, signal);
}

export async function reverseGeocode(coords: LatLng): Promise<{ name: string; address: string }> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lng}`;
    let data: {
      name?: string;
      display_name?: string;
      address?: {
        road?: string;
        suburb?: string;
        village?: string;
        city?: string;
        town?: string;
      };
    } | null = null;

    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({
        url,
        headers: { 'User-Agent': 'RuteOjolApp/1.0' },
      });
      if (res.status >= 200 && res.status < 300) data = res.data;
    } else {
      const res = await fetch(url);
      if (res.ok) data = await res.json();
    }

    if (data) {
      const road = data.address?.road;
      const area =
        data.address?.suburb || data.address?.village || data.address?.city || data.address?.town;
      const name = data.name || road || area || 'Titik Peta';
      const address =
        [road, area].filter(Boolean).join(', ') ||
        data.display_name?.split(',').slice(0, 3).join(', ') ||
        `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
      return { name, address };
    }
  } catch {
    // Ignore reverse geocode errors
  }
  return {
    name: 'Titik Peta',
    address: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
  };
}
