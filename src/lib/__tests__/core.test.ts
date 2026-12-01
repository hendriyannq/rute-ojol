import { describe, expect, it } from 'vitest';
import { formatDistance, formatDuration, formatRupiah, parseRupiahInput } from '../format';
import {
  angleDiffDegrees,
  buildIndonesianQueryVariants,
  distanceToPolylineMeters,
  extractGoogleMapsShortUrl,
  extractGooglePlaceTitle,
  haversineMeters,
  parseCoordsFromInput,
  smoothAngle,
} from '../geo';
import { formatOsrmInstruction, solveOptimalPickupOrder } from '../routing';
import { createDefaultVehicleSettings, estimateTripFuel, getOilStatus } from '../motor';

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

describe('geo parsing, shortlink detection, and Indonesian address cleaning', () => {
  it('parses raw coordinates and Google Maps URLs including !3d!4d', () => {
    expect(parseCoordsFromInput('-6.2088, 106.8456')).toEqual({ lat: -6.2088, lng: 106.8456 });
    expect(
      parseCoordsFromInput('https://www.google.com/maps/@-6.175392,106.827153,17z')
    ).toEqual({ lat: -6.175392, lng: 106.827153 });
    expect(
      parseCoordsFromInput(
        'https://www.google.com/maps/place/Jl.+Setara+2+49-35,+Tanjung,+Kec.+Lamongan,+Kabupaten+Lamongan,+Jawa+Timur+62218/data=!4m6!3m5!1s0x2e77f0d43aefe061:0xc19c7b25fecb594c!7e2!8m2!3d-7.120048!4d112.3852852'
      )
    ).toEqual({ lat: -7.120048, lng: 112.3852852 });
    expect(extractGooglePlaceTitle(
      'https://www.google.com/maps/place/Jl.+Setara+2+49-35,+Tanjung,+Kec.+Lamongan/data=!3d-7.12!4d112.38'
    )).toBe('Jl. Setara 2 49-35, Tanjung, Kec. Lamongan');
    expect(
      extractGoogleMapsShortUrl('Nih lokasinya https://maps.app.goo.gl/x7N3eFC6FGoqysNs8 kak')
    ).toBe('https://maps.app.goo.gl/x7N3eFC6FGoqysNs8');
  });

  it('builds clean Indonesian address query variants for verbose Google Maps strings', () => {
    const variants = buildIndonesianQueryVariants(
      'Jl. Setara 2 49-35, Tanjung, Kec. Lamongan, Kabupaten Lamongan, Jawa Timur 62218'
    );
    expect(variants).toContain('Jl. Setara 2, Tanjung, Lamongan, Jawa Timur');
    expect(variants).toContain('Jl. Setara 2, Tanjung, Lamongan');
    expect(variants).toContain('Tanjung, Lamongan');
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

  it('smoothly interpolates compass angles across 359/0 degree wrap', () => {
    expect(angleDiffDegrees(350, 10)).toBe(20);
    const smoothed = smoothAngle(350, 10, 0.5);
    expect(smoothed).toBeCloseTo(0, 5);
    const backward = smoothAngle(10, 350, 0.5);
    expect(backward).toBeCloseTo(0, 5);
  });
});

describe('route optimizer (TSP with fixed start and customer end)', () => {
  it('orders pickups along shortest path from start to customer', () => {
    const pts = [
      { lat: -6.2, lng: 106.8 }, // 0: start
      { lat: -6.2, lng: 106.84 }, // 1: B
      { lat: -6.2, lng: 106.86 }, // 2: C
      { lat: -6.2, lng: 106.81 }, // 3: A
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

describe('motor fuel estimator and oil reminder', () => {
  it('estimates liters and fuel cost from trip distance and motor efficiency', () => {
    const settings = {
      ...createDefaultVehicleSettings(),
      kmPerLiter: 50,
      fuelPricePerLiter: 10000,
    };
    const est = estimateTripFuel(15000, settings); // 15 km
    expect(est.distanceKm).toBe(15);
    expect(est.litersUsed).toBeCloseTo(0.3, 5);
    expect(est.estimatedCost).toBe(3000);
  });

  it('computes oil change reminder statuses accurately', () => {
    const base = createDefaultVehicleSettings();
    expect(getOilStatus({ ...base, oilIntervalKm: 2000, kmSinceOilChange: 500 }).status).toBe('ok');
    expect(getOilStatus({ ...base, oilIntervalKm: 2000, kmSinceOilChange: 1750 }).status).toBe('soon');
    expect(getOilStatus({ ...base, oilIntervalKm: 2000, kmSinceOilChange: 2100 }).status).toBe('overdue');
  });
});
