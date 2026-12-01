import { describe, expect, it } from 'vitest';
import { formatDistance, formatDuration, formatRupiah, parseRupiahInput } from '../format';
import { distanceToPolylineMeters, haversineMeters, parseCoordsFromInput } from '../geo';
import { formatOsrmInstruction, solveOptimalPickupOrder } from '../routing';

describe('format helpers', () => {
  it('formats and parses Indonesian Rupiah cleanly', () => {
    expect(formatRupiah(15000)).toBe('Rp 15.000');
    expect(formatRupiah(-5000)).toBe('-Rp 5.000');
    expect(parseRupiahInput('Rp 125.000')).toBe(125000);
    expect(parseRupiahInput('')).toBe(0);
  });

  it('formats distance and duration for drivers', () => {
    expect(formatDistance(453)).toBe('450 m');
    expect(formatDistance(2350)).toBe('2.35 km');
    expect(formatDistance(14820)).toBe('14.8 km');
    expect(formatDuration(45)).toBe('1 mnt');
    expect(formatDuration(4500)).toBe('1 jam 15 mnt');
  });
});

describe('geo parsing and off-route distance', () => {
  it('parses raw coordinates and Google Maps URLs', () => {
    expect(parseCoordsFromInput('-6.2088, 106.8456')).toEqual({ lat: -6.2088, lng: 106.8456 });
    expect(
      parseCoordsFromInput('https://www.google.com/maps/@-6.175392,106.827153,17z')
    ).toEqual({ lat: -6.175392, lng: 106.827153 });
    expect(
      parseCoordsFromInput('https://maps.google.com/?q=-7.257472,112.752090')
    ).toEqual({ lat: -7.257472, lng: 112.75209 });
    expect(parseCoordsFromInput('Warung Bakso')).toBeNull();
  });

  it('computes short distance to route segment accurately', () => {
    const line: [number, number][] = [
      [106.8, -6.2],
      [106.81, -6.2],
    ];
    const onRoute = { lat: -6.2, lng: 106.805 };
    const offRoute = { lat: -6.202, lng: 106.805 };
    expect(distanceToPolylineMeters(onRoute, line)).toBeLessThan(2);
    expect(distanceToPolylineMeters(offRoute, line)).toBeGreaterThan(200);
  });
});

describe('route optimizer (TSP with fixed start and customer end)', () => {
  it('orders pickups along shortest path from start to customer', () => {
    // Line along equator-like coordinates: Start(0) -> A(1) -> B(2) -> C(3) -> Customer(4)
    // Given in scrambled order: B, C, A
    const pts = [
      { lat: -6.2, lng: 106.8 }, // 0: start
      { lat: -6.2, lng: 106.84 }, // 1: B (middle-far)
      { lat: -6.2, lng: 106.86 }, // 2: C (closest to customer)
      { lat: -6.2, lng: 106.81 }, // 3: A (closest to start)
      { lat: -6.2, lng: 106.88 }, // 4: customer anchor
    ];
    const matrix = pts.map((a) => pts.map((b) => haversineMeters(a, b)));
    const order = solveOptimalPickupOrder(matrix, 3, true);
    expect(order).toEqual([3, 1, 2]);
  });

  it('formats OSRM turns into natural Indonesian instructions', () => {
    expect(formatOsrmInstruction('turn', 'right', 'Jl. Sudirman')).toBe(
      'Belok kanan ke Jl. Sudirman'
    );
    expect(formatOsrmInstruction('arrive', undefined, '', 'Warung Bakso')).toBe(
      'Tiba di Warung Bakso'
    );
  });
});
