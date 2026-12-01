import type { MotorPreset, VehicleSettings } from '../types';

export const MOTOR_PRESETS: MotorPreset[] = [
  { id: 'beat', name: 'Honda BeAT / BeAT Street', kmPerLiter: 60, category: 'Matic 110cc' },
  { id: 'scoopy', name: 'Honda Scoopy / Genio', kmPerLiter: 59, category: 'Matic 110cc' },
  { id: 'supra_revo', name: 'Honda Supra X / Revo', kmPerLiter: 58, category: 'Bebek 110-125cc' },
  { id: 'vario_125', name: 'Honda Vario 125', kmPerLiter: 51, category: 'Matic 125cc' },
  { id: 'mio_gear', name: 'Yamaha Mio M3 / Gear / Fazzio', kmPerLiter: 50, category: 'Matic 125cc' },
  { id: 'vario_160', name: 'Honda Vario 160 / PCX / ADV', kmPerLiter: 45, category: 'Matic 160cc' },
  { id: 'nmax_aerox', name: 'Yamaha NMAX / Aerox / Lexi', kmPerLiter: 40, category: 'Matic 155cc' },
  { id: 'sport_150', name: 'Motor Sport 150cc (CB150R / Vixion)', kmPerLiter: 40, category: 'Sport' },
];

export const FUEL_PRICE_PRESETS = [
  { label: 'Pertalite', price: 10000 },
  { label: 'Pertamax', price: 12100 },
  { label: 'Shell / BP', price: 12500 },
];

export function createDefaultVehicleSettings(): VehicleSettings {
  return {
    motorPresetId: 'beat',
    motorName: 'Honda BeAT / BeAT Street',
    kmPerLiter: 60,
    fuelPricePerLiter: 10000,
    oilIntervalKm: 2000,
    kmSinceOilChange: 0,
    todayDistanceKm: 0,
    todayDistanceDate: new Date().toDateString(),
  };
}

export interface FuelEstimate {
  distanceKm: number;
  litersUsed: number;
  estimatedCost: number;
}

export function estimateTripFuel(
  distanceMeters: number,
  settings: VehicleSettings
): FuelEstimate {
  const distanceKm = Math.max(0, distanceMeters / 1000);
  const safeKmPerLiter = settings.kmPerLiter > 0 ? settings.kmPerLiter : 45;
  const litersUsed = distanceKm / safeKmPerLiter;
  const estimatedCost = Math.round((litersUsed * Math.max(0, settings.fuelPricePerLiter)) / 100) * 100;
  return {
    distanceKm,
    litersUsed,
    estimatedCost,
  };
}

export interface OilStatus {
  percent: number;
  remainingKm: number;
  status: 'ok' | 'soon' | 'overdue';
}

export function getOilStatus(settings: VehicleSettings): OilStatus {
  const interval = settings.oilIntervalKm > 0 ? settings.oilIntervalKm : 2000;
  const used = Math.max(0, settings.kmSinceOilChange);
  const remainingKm = Math.max(0, interval - used);
  const percent = Math.min(100, Math.round((used / interval) * 100));

  let status: OilStatus['status'] = 'ok';
  if (used >= interval) status = 'overdue';
  else if (used >= interval * 0.85) status = 'soon';

  return { percent, remainingKm, status };
}
