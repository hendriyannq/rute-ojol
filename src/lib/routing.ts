import type { CalculatedRoute, LatLng, RouteLeg, RouteStop, TurnStep } from '../types';
import { haversineMeters } from './geo';

const OSRM_BASE = 'https://router.project-osrm.org';

/**
 * Solve shortest path visiting all pickups starting at index 0 (`start`)
 * and ending at `endIndex` (if provided, e.g. Customer House or Home).
 * Uses exact Held-Karp DP for <= 10 pickups and Nearest-Neighbor + 2-opt for larger sets.
 */
export function solveOptimalPickupOrder(
  matrix: number[][],
  pickupCount: number,
  hasEndAnchor: boolean
): number[] {
  if (pickupCount <= 1) {
    return pickupCount === 1 ? [1] : [];
  }

  const endIdx = hasEndAnchor ? pickupCount + 1 : -1;

  // Exact DP (Held-Karp) for <= 10 pickups: 2^10 * 10 = 10,240 states (<1ms)
  if (pickupCount <= 10) {
    const n = pickupCount;
    const size = 1 << n;
    const dp = new Float64Array(size * n).fill(Infinity);
    const parent = new Int16Array(size * n).fill(-1);

    for (let i = 0; i < n; i++) {
      dp[(1 << i) * n + i] = matrix[0][i + 1];
    }

    for (let mask = 1; mask < size; mask++) {
      for (let last = 0; last < n; last++) {
        if ((mask & (1 << last)) === 0) continue;
        const currCost = dp[mask * n + last];
        if (!Number.isFinite(currCost)) continue;

        for (let next = 0; next < n; next++) {
          if ((mask & (1 << next)) !== 0) continue;
          const nextMask = mask | (1 << next);
          const candidate = currCost + matrix[last + 1][next + 1];
          const idx = nextMask * n + next;
          if (candidate < dp[idx]) {
            dp[idx] = candidate;
            parent[idx] = last;
          }
        }
      }
    }

    const fullMask = size - 1;
    let bestCost = Infinity;
    let bestLast = 0;
    for (let last = 0; last < n; last++) {
      const tailCost = hasEndAnchor ? matrix[last + 1][endIdx] : 0;
      const total = dp[fullMask * n + last] + tailCost;
      if (total < bestCost) {
        bestCost = total;
        bestLast = last;
      }
    }

    const order: number[] = [];
    let mask = fullMask;
    let curr = bestLast;
    while (curr !== -1) {
      order.push(curr + 1);
      const prev = parent[mask * n + curr];
      mask = mask ^ (1 << curr);
      curr = prev;
    }
    order.reverse();
    return order;
  }

  // Heuristic Nearest Neighbor + 2-opt for > 10 pickups
  const unvisited = new Set<number>();
  for (let i = 1; i <= pickupCount; i++) unvisited.add(i);

  const route: number[] = [];
  let current = 0;
  while (unvisited.size > 0) {
    let bestNext = -1;
    let bestDist = Infinity;
    for (const candidate of unvisited) {
      const d = matrix[current][candidate];
      if (d < bestDist) {
        bestDist = d;
        bestNext = candidate;
      }
    }
    route.push(bestNext);
    unvisited.delete(bestNext);
    current = bestNext;
  }

  const routeCost = (ord: number[]): number => {
    let sum = matrix[0][ord[0]];
    for (let i = 0; i < ord.length - 1; i++) {
      sum += matrix[ord[i]][ord[i + 1]];
    }
    if (hasEndAnchor) {
      sum += matrix[ord[ord.length - 1]][endIdx];
    }
    return sum;
  };

  let improved = true;
  while (improved) {
    improved = false;
    let best = routeCost(route);
    for (let i = 0; i < route.length - 1; i++) {
      for (let j = i + 1; j < route.length; j++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, j + 1).reverse(),
          ...route.slice(j + 1),
        ];
        const cost = routeCost(candidate);
        if (cost + 1e-6 < best) {
          route.splice(0, route.length, ...candidate);
          best = cost;
          improved = true;
        }
      }
    }
  }

  return route;
}

function buildHaversineMatrix(points: LatLng[]): number[][] {
  return points.map((a) => points.map((b) => haversineMeters(a, b)));
}

async function fetchOsrmDistanceMatrix(points: LatLng[]): Promise<number[][] | null> {
  if (points.length < 2) return null;
  const coordsParam = points.map((p) => `${p.lng},${p.lat}`).join(';');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `${OSRM_BASE}/table/v1/driving/${coordsParam}?annotations=distance`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      code?: string;
      distances?: (number | null)[][];
    };
    if (data.code !== 'Ok' || !data.distances) return null;
    // Sanitize nulls with fallback haversine * 1.35
    return data.distances.map((row, i) =>
      row.map((val, j) => (val == null ? haversineMeters(points[i], points[j]) * 1.35 : val))
    );
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Given current driver location, pickup stops, optional customer stop, and optional home stop,
 * returns pickups ordered by shortest effective road route toward the customer (or home).
 */
export async function optimizeStopsOrder(
  startLocation: LatLng,
  pickups: RouteStop[],
  customerStop: RouteStop | null,
  homeStop: RouteStop | null
): Promise<RouteStop[]> {
  if (pickups.length <= 1) return pickups;

  const endAnchor = customerStop ?? homeStop;
  const points: LatLng[] = [
    startLocation,
    ...pickups.map((p) => p.coords),
    ...(endAnchor ? [endAnchor.coords] : []),
  ];

  const osrmMatrix = await fetchOsrmDistanceMatrix(points);
  const matrix = osrmMatrix ?? buildHaversineMatrix(points);

  const orderedIndices = solveOptimalPickupOrder(matrix, pickups.length, Boolean(endAnchor));
  return orderedIndices.map((idx) => pickups[idx - 1]);
}

const MODIFIER_ID: Record<string, string> = {
  left: 'Belok kiri',
  right: 'Belok kanan',
  'sharp left': 'Belok tajam ke kiri',
  'sharp right': 'Belok tajam ke kanan',
  'slight left': 'Ambil jalur kiri',
  'slight right': 'Ambil jalur kanan',
  straight: 'Jalan lurus',
  uturn: 'Putar balik',
};

export function formatOsrmInstruction(
  type: string,
  modifier: string | undefined,
  roadName: string,
  stopName?: string
): string {
  const roadSuffix = roadName ? ` ke ${roadName}` : '';

  switch (type) {
    case 'depart':
      return roadName ? `Mulai jalan menyusuri ${roadName}` : 'Mulai perjalanan mengikuti rute';
    case 'arrive':
      return stopName ? `Tiba di ${stopName}` : 'Anda telah tiba di tujuan';
    case 'roundabout':
    case 'rotary':
      return roadName
        ? `Masuk bundaran lalu keluar${roadSuffix}`
        : 'Masuk bundaran lalu ambil jalur keluar';
    case 'fork':
      return `${MODIFIER_ID[modifier ?? ''] ?? 'Ambil percabangan'}${roadSuffix}`;
    case 'merge':
      return `Bergabung ke jalur${roadSuffix}`;
    case 'end of road':
      return `${MODIFIER_ID[modifier ?? ''] ?? 'Di ujung jalan belok'}${roadSuffix}`;
    case 'continue':
    case 'new name':
      if (modifier && modifier !== 'straight') {
        return `${MODIFIER_ID[modifier] ?? 'Ikuti jalur'}${roadSuffix}`;
      }
      return roadName ? `Lurus terus di ${roadName}` : 'Lurus terus mengikuti jalan';
    case 'turn':
    default:
      return `${MODIFIER_ID[modifier ?? ''] ?? 'Ikuti jalur'}${roadSuffix}`;
  }
}

interface OsrmStep {
  distance: number;
  duration: number;
  name?: string;
  maneuver: {
    type: string;
    modifier?: string;
    location: [number, number];
  };
  geometry: {
    coordinates: [number, number][];
  };
}

interface OsrmLeg {
  distance: number;
  duration: number;
  steps: OsrmStep[];
}

export async function calculateFullRoute(
  startLocation: LatLng,
  orderedStops: RouteStop[]
): Promise<CalculatedRoute> {
  if (orderedStops.length === 0) {
    return {
      totalDistanceMeters: 0,
      totalDurationSeconds: 0,
      distanceToCustomerMeters: 0,
      distanceReturnHomeMeters: 0,
      geometry: [],
      legGeometries: [],
      legs: [],
      legSteps: [],
    };
  }

  const waypoints: LatLng[] = [startLocation, ...orderedStops.map((s) => s.coords)];
  const coordsParam = waypoints.map((p) => `${p.lng},${p.lat}`).join(';');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const url = `${OSRM_BASE}/route/v1/driving/${coordsParam}?steps=true&geometries=geojson&overview=full`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('OSRM failed');

    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
        legs: OsrmLeg[];
      }>;
    };

    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route) throw new Error('OSRM route unavailable');

    const legs: RouteLeg[] = [];
    const legGeometries: [number, number][][] = [];
    const legSteps: TurnStep[][] = [];

    route.legs.forEach((leg, i) => {
      const fromId = i === 0 ? 'start' : orderedStops[i - 1].id;
      const toStop = orderedStops[i];

      legs.push({
        fromStopId: fromId,
        toStopId: toStop.id,
        distanceMeters: leg.distance,
        durationSeconds: leg.duration,
      });

      const mergedCoords: [number, number][] = [];
      const steps: TurnStep[] = [];

      leg.steps.forEach((step, sIdx) => {
        const coords = step.geometry?.coordinates ?? [];
        coords.forEach((pt) => {
          const prev = mergedCoords[mergedCoords.length - 1];
          if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) {
            mergedCoords.push(pt);
          }
        });

        steps.push({
          id: `step_${i}_${sIdx}`,
          instruction: formatOsrmInstruction(
            step.maneuver.type,
            step.maneuver.modifier,
            step.name ?? '',
            step.maneuver.type === 'arrive' ? toStop.name : undefined
          ),
          roadName: step.name ?? '',
          distanceMeters: step.distance,
          durationSeconds: step.duration,
          maneuverType: step.maneuver.type,
          maneuverModifier: step.maneuver.modifier,
          location: {
            lat: step.maneuver.location[1],
            lng: step.maneuver.location[0],
          },
        });
      });

      legGeometries.push(mergedCoords);
      legSteps.push(steps);
    });

    const customerIdx = orderedStops.findIndex((s) => s.role === 'customer');
    const homeIdx = orderedStops.findIndex((s) => s.role === 'home');

    let distanceToCustomerMeters = route.distance;
    let distanceReturnHomeMeters = 0;

    if (customerIdx !== -1) {
      distanceToCustomerMeters = legs
        .slice(0, customerIdx + 1)
        .reduce((acc, l) => acc + l.distanceMeters, 0);
      if (homeIdx > customerIdx) {
        distanceReturnHomeMeters = legs
          .slice(customerIdx + 1)
          .reduce((acc, l) => acc + l.distanceMeters, 0);
      }
    } else if (homeIdx !== -1 && legs.length > 0) {
      distanceReturnHomeMeters = legs[homeIdx]?.distanceMeters ?? 0;
      distanceToCustomerMeters = route.distance - distanceReturnHomeMeters;
    }

    return {
      totalDistanceMeters: route.distance,
      totalDurationSeconds: route.duration,
      distanceToCustomerMeters,
      distanceReturnHomeMeters,
      geometry: route.geometry.coordinates,
      legGeometries,
      legs,
      legSteps,
      isEstimatedFallback: false,
    };
  } catch {
    // Offline/API fallback: straight-line segments multiplied by road winding factor (1.3x)
    const geometry: [number, number][] = waypoints.map((p) => [p.lng, p.lat]);
    const legs: RouteLeg[] = [];
    const legGeometries: [number, number][][] = [];
    const legSteps: TurnStep[][] = [];
    let totalDistance = 0;
    let totalDuration = 0;

    for (let i = 0; i < orderedStops.length; i++) {
      const from = waypoints[i];
      const to = orderedStops[i].coords;
      const dist = Math.round(haversineMeters(from, to) * 1.3);
      const dur = Math.round((dist / 1000 / 28) * 3600); // ~28 km/h average city motor speed
      totalDistance += dist;
      totalDuration += dur;

      legs.push({
        fromStopId: i === 0 ? 'start' : orderedStops[i - 1].id,
        toStopId: orderedStops[i].id,
        distanceMeters: dist,
        durationSeconds: dur,
      });

      legGeometries.push([
        [from.lng, from.lat],
        [to.lng, to.lat],
      ]);

      legSteps.push([
        {
          id: `fallback_${i}_0`,
          instruction: `Menuju ${orderedStops[i].name}`,
          roadName: orderedStops[i].address,
          distanceMeters: dist,
          durationSeconds: dur,
          maneuverType: 'depart',
          location: from,
        },
        {
          id: `fallback_${i}_1`,
          instruction: `Tiba di ${orderedStops[i].name}`,
          roadName: orderedStops[i].address,
          distanceMeters: 0,
          durationSeconds: 0,
          maneuverType: 'arrive',
          location: to,
        },
      ]);
    }

    const customerIdx = orderedStops.findIndex((s) => s.role === 'customer');
    const homeIdx = orderedStops.findIndex((s) => s.role === 'home');
    let distanceToCustomerMeters = totalDistance;
    let distanceReturnHomeMeters = 0;
    if (customerIdx !== -1) {
      distanceToCustomerMeters = legs
        .slice(0, customerIdx + 1)
        .reduce((acc, l) => acc + l.distanceMeters, 0);
      if (homeIdx > customerIdx) {
        distanceReturnHomeMeters = legs
          .slice(customerIdx + 1)
          .reduce((acc, l) => acc + l.distanceMeters, 0);
      }
    }

    return {
      totalDistanceMeters: totalDistance,
      totalDurationSeconds: totalDuration,
      distanceToCustomerMeters,
      distanceReturnHomeMeters,
      geometry,
      legGeometries,
      legs,
      legSteps,
      isEstimatedFallback: true,
    };
  } finally {
    clearTimeout(timeout);
  }
}
