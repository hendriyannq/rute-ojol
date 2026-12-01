import { useEffect, useState } from 'react';
import { Bike, Check, Droplets, Fuel, RotateCcw, Wrench, X } from 'lucide-react';
import type { VehicleSettings } from '../types';
import { FUEL_PRICE_PRESETS, getOilStatus, MOTOR_PRESETS } from '../lib/motor';
import { formatRupiah, parseRupiahInput } from '../lib/format';

interface MotorSettingsModalProps {
  open: boolean;
  settings: VehicleSettings;
  onSave: (next: VehicleSettings) => void;
  onLogOilExpense?: (amount: number) => void;
  onClose: () => void;
}

export function MotorSettingsModal({
  open,
  settings,
  onSave,
  onLogOilExpense,
  onClose,
}: MotorSettingsModalProps) {
  const [presetId, setPresetId] = useState(settings.motorPresetId);
  const [motorName, setMotorName] = useState(settings.motorName);
  const [kmPerLiterInput, setKmPerLiterInput] = useState(String(settings.kmPerLiter));
  const [fuelPriceInput, setFuelPriceInput] = useState(String(settings.fuelPricePerLiter));
  const [oilIntervalInput, setOilIntervalInput] = useState(String(settings.oilIntervalKm));
  const [kmSinceOilInput, setKmSinceOilInput] = useState(String(settings.kmSinceOilChange));

  const [resetOilModal, setResetOilModal] = useState(false);
  const [oilCostInput, setOilCostInput] = useState('45000');

  useEffect(() => {
    if (!open) return;
    setPresetId(settings.motorPresetId);
    setMotorName(settings.motorName);
    setKmPerLiterInput(String(settings.kmPerLiter));
    setFuelPriceInput(String(settings.fuelPricePerLiter));
    setOilIntervalInput(String(settings.oilIntervalKm));
    setKmSinceOilInput(String(Math.round(settings.kmSinceOilChange)));
    setResetOilModal(false);
  }, [open, settings]);

  if (!open) return null;

  const parsedKmPerLiter = Math.max(5, Number.parseFloat(kmPerLiterInput) || 45);
  const parsedFuelPrice = parseRupiahInput(fuelPriceInput);
  const parsedOilInterval = Math.max(500, parseRupiahInput(oilIntervalInput) || 2000);
  const parsedKmSinceOil = Math.max(0, Number.parseFloat(kmSinceOilInput) || 0);

  const previewSettings: VehicleSettings = {
    ...settings,
    motorPresetId: presetId,
    motorName: motorName.trim() || 'Motor Saya',
    kmPerLiter: parsedKmPerLiter,
    fuelPricePerLiter: parsedFuelPrice,
    oilIntervalKm: parsedOilInterval,
    kmSinceOilChange: parsedKmSinceOil,
  };

  const oilStatus = getOilStatus(previewSettings);

  const handleSelectPreset = (id: string) => {
    if (id === 'custom') {
      setPresetId('custom');
      setMotorName('Motor Custom');
      return;
    }
    const found = MOTOR_PRESETS.find((m) => m.id === id);
    if (found) {
      setPresetId(found.id);
      setMotorName(found.name);
      setKmPerLiterInput(String(found.kmPerLiter));
    }
  };

  const handleSave = () => {
    onSave(previewSettings);
    onClose();
  };

  const handleConfirmResetOil = (logExpense: boolean) => {
    setKmSinceOilInput('0');
    const updated: VehicleSettings = {
      ...previewSettings,
      kmSinceOilChange: 0,
    };
    onSave(updated);
    if (logExpense && onLogOilExpense) {
      const cost = parseRupiahInput(oilCostInput);
      if (cost > 0) onLogOilExpense(cost);
    }
    setResetOilModal(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#f6f7f9] animate-sheet-up">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200/70 bg-white/95 backdrop-blur-md px-4 py-3 pt-safe">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <Bike className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900">
              Motor, Bensin & Oli
            </h2>
            <p className="text-xs text-slate-500">Hitung otomatis konsumsi & jadwal servis</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700"
          aria-label="Tutup pengaturan"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 no-scrollbar">
        {/* 1. Motor Type Selector */}
        <div className="card-minimal rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tipe Motor Kamu
            </p>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 tabular-nums">
              {parsedKmPerLiter} km / liter
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {MOTOR_PRESETS.map((motor) => {
              const selected = presetId === motor.id;
              return (
                <button
                  key={motor.id}
                  type="button"
                  onClick={() => handleSelectPreset(motor.id)}
                  className={`pressable flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition ${
                    selected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50/70 text-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">{motor.name}</p>
                    <p
                      className={`text-[11px] ${
                        selected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {motor.category} • Rata-rata {motor.kmPerLiter} km/L
                    </p>
                  </div>
                  {selected && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => handleSelectPreset('custom')}
              className={`pressable flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition ${
                presetId === 'custom'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              <div>
                <p className="text-xs font-extrabold">Tipe Motor Lainnya (Atur Manual)</p>
                <p
                  className={`text-[11px] ${
                    presetId === 'custom' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  Isi sendiri nama motor & konsumsi km/liter
                </p>
              </div>
              {presetId === 'custom' && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Nama Motor
              </label>
              <input
                type="text"
                value={motorName}
                onChange={(e) => setMotorName(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Konsumsi (km / Liter)
              </label>
              <input
                type="number"
                inputMode="decimal"
                value={kmPerLiterInput}
                onChange={(e) => setKmPerLiterInput(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-extrabold tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 2. Fuel Price Setting */}
        <div className="card-minimal rounded-3xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Fuel className="h-4 w-4 text-emerald-600" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Harga Bensin per Liter
            </p>
          </div>

          <input
            type="text"
            inputMode="numeric"
            value={fuelPriceInput}
            onChange={(e) => setFuelPriceInput(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="10000"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-lg font-black tabular-nums text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap gap-1.5">
            {FUEL_PRICE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setFuelPriceInput(String(p.price))}
                className={`pressable rounded-full border px-3 py-1.5 text-xs font-bold tabular-nums ${
                  parsedFuelPrice === p.price
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {p.label} {formatRupiah(p.price)}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Oil Change Reminder & Odometer */}
        <div className="card-minimal rounded-3xl p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Droplets className="h-4 w-4 text-amber-600" />
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pengingat Ganti Oli
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                oilStatus.status === 'overdue'
                  ? 'bg-red-100 text-red-700'
                  : oilStatus.status === 'soon'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {oilStatus.status === 'overdue'
                ? 'Waktunya Ganti Oli!'
                : oilStatus.status === 'soon'
                  ? 'Sebentar Lagi'
                  : 'Oli Masih Aman'}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold tabular-nums">
              <span className="text-slate-600">
                Terpakai {Math.round(parsedKmSinceOil)} / {parsedOilInterval} km
              </span>
              <span className="text-slate-900">Sisa {Math.round(oilStatus.remainingKm)} km</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  oilStatus.status === 'overdue'
                    ? 'bg-red-500'
                    : oilStatus.status === 'soon'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${oilStatus.percent}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Km Sejak Ganti Oli
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={kmSinceOilInput}
                onChange={(e) => setKmSinceOilInput(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-extrabold tabular-nums text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Batas Ganti Oli (km)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={oilIntervalInput}
                onChange={(e) => setOilIntervalInput(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-extrabold tabular-nums text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[1500, 2000, 2500, 3000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setOilIntervalInput(String(val))}
                className="pressable rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 tabular-nums"
              >
                Tiap {val.toLocaleString('id-ID')} km
              </button>
            ))}
          </div>

          {!resetOilModal ? (
            <button
              type="button"
              onClick={() => setResetOilModal(true)}
              className="pressable flex w-full items-center justify-center gap-1.5 rounded-2xl border border-amber-200 bg-amber-50 py-2.5 text-xs font-extrabold text-amber-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Sudah Ganti Oli (Reset ke 0 km)
            </button>
          ) : (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 space-y-2.5 animate-fade-slide">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                <Wrench className="h-3.5 w-3.5" />
                Catat biaya ganti oli ke Dompet?
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={oilCostInput}
                onChange={(e) => setOilCostInput(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="Biaya ganti oli (misal 45000)"
                className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-bold tabular-nums text-slate-900"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmResetOil(false)}
                  className="pressable rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700"
                >
                  Reset Saja
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmResetOil(true)}
                  className="pressable rounded-xl bg-amber-600 py-2 text-xs font-bold text-white"
                >
                  Reset & Catat Biaya
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Save */}
      <div className="border-t border-slate-200/70 bg-white/95 backdrop-blur-md p-4 pb-safe">
        <button
          type="button"
          onClick={handleSave}
          className="pressable w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-extrabold text-white shadow-sm"
        >
          Simpan Pengaturan Motor
        </button>
      </div>
    </div>
  );
}
