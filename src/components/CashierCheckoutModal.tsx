import { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Fuel, Plus, Receipt, Trash2, X } from 'lucide-react';
import type { OtherFee, PickupBreakdownItem, RouteStop, TripReceipt, VehicleSettings } from '../types';
import { formatRupiah, parseRupiahInput, uid } from '../lib/format';
import { estimateTripFuel } from '../lib/motor';

interface CashierCheckoutModalProps {
  open: boolean;
  pickups: RouteStop[];
  customerStop: RouteStop | null;
  hasHomeStop: boolean;
  totalDistanceKm: number;
  vehicleSettings: VehicleSettings;
  onUpdatePickupTotal: (stopId: string, newTotal: number) => void;
  onClose: () => void;
  onComplete: (receipt: TripReceipt) => void;
}

export function CashierCheckoutModal({
  open,
  pickups,
  customerStop,
  hasHomeStop,
  totalDistanceKm,
  vehicleSettings,
  onUpdatePickupTotal,
  onClose,
  onComplete,
}: CashierCheckoutModalProps) {
  const [ongkirInput, setOngkirInput] = useState('');
  const [otherFees, setOtherFees] = useState<OtherFee[]>([]);
  const [newFeeLabel, setNewFeeLabel] = useState('');
  const [newFeeAmount, setNewFeeAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'exact' | 'change'>('exact');
  const [customerPaidInput, setCustomerPaidInput] = useState('');

  useEffect(() => {
    if (!open) return;
    setOngkirInput('');
    setOtherFees([]);
    setNewFeeLabel('');
    setNewFeeAmount('');
    setPaymentMethod('exact');
    setCustomerPaidInput('');
  }, [open]);

  if (!open) return null;

  const subtotalOrders = pickups.reduce((sum, p) => sum + (p.orderTotal || 0), 0);
  const ongkir = parseRupiahInput(ongkirInput);
  const totalOtherFees = otherFees.reduce((sum, f) => sum + f.amount, 0);
  const grandTotal = subtotalOrders + ongkir + totalOtherFees;

  const customerPaid =
    paymentMethod === 'exact' ? grandTotal : parseRupiahInput(customerPaidInput);
  const changeAmount = customerPaid - grandTotal;
  const isInsufficient = paymentMethod === 'change' && customerPaid > 0 && changeAmount < 0;
  const fuelEst = estimateTripFuel(totalDistanceKm * 1000, vehicleSettings);

  const handleAddFee = () => {
    const amount = parseRupiahInput(newFeeAmount);
    if (amount <= 0) return;
    setOtherFees((prev) => [
      ...prev,
      {
        id: uid('fee'),
        label: newFeeLabel.trim() || 'Biaya Lain',
        amount,
      },
    ]);
    setNewFeeLabel('');
    setNewFeeAmount('');
  };

  const handleFinish = () => {
    const breakdown: PickupBreakdownItem[] = pickups.map((p) => ({
      stopId: p.id,
      name: p.name,
      orderItems: p.orderItems,
      orderTotal: p.orderTotal || 0,
    }));

    const receipt: TripReceipt = {
      id: uid('trip'),
      createdAt: Date.now(),
      pickupBreakdown: breakdown,
      subtotalOrders,
      ongkir,
      otherFees,
      totalOtherFees,
      grandTotal,
      paymentMethod,
      customerPaid: paymentMethod === 'exact' ? grandTotal : customerPaid,
      changeAmount: paymentMethod === 'exact' ? 0 : Math.max(0, changeAmount),
      totalDistanceKm,
      customerName: customerStop?.name,
    };

    onComplete(receipt);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#f6f7f9] animate-sheet-up">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200/70 bg-white/95 backdrop-blur-md px-4 py-3 pt-safe">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
            <Receipt className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900">
              Kasir Pelanggan
            </h2>
            <p className="text-xs text-slate-500">
              {customerStop?.name ?? 'Titik Serah Pelanggan'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700"
          aria-label="Tutup kasir"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 no-scrollbar">
        {/* 1. Breakdown per Lokasi */}
        <div className="card-minimal rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Rincian Pesanan per Lokasi
            </h3>
            <span className="text-xs font-extrabold text-slate-900 tabular-nums">
              {formatRupiah(subtotalOrders)}
            </span>
          </div>

          {pickups.length === 0 ? (
            <p className="text-xs text-slate-500">Tidak ada belanja (hanya antar).</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pickups.map((stop, idx) => (
                <div key={stop.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        {idx + 1}. {stop.name}
                      </p>
                      {stop.orderItems && (
                        <p className="text-xs text-slate-500 mt-0.5">{stop.orderItems}</p>
                      )}
                    </div>
                    <div className="w-32 shrink-0">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={stop.orderTotal > 0 ? String(stop.orderTotal) : ''}
                        onChange={(e) =>
                          onUpdatePickupTotal(stop.id, parseRupiahInput(e.target.value))
                        }
                        placeholder="0"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-right text-sm font-bold tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Ongkir & Biaya Lainnya */}
        <div className="card-minimal rounded-3xl p-4 space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Ongkir yang Ditetapkan (Rp)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={ongkirInput}
              onChange={(e) => setOngkirInput(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="Contoh: 15000"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-lg font-black tabular-nums text-slate-900 transition focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {[10000, 15000, 20000, 25000, 30000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setOngkirInput(String(val))}
                  className="pressable rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 tabular-nums"
                >
                  {formatRupiah(val)}
                </button>
              ))}
            </div>
            {totalDistanceKm > 0 && (
              <p className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600 tabular-nums">
                <Fuel className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                Modal bensin rute ({totalDistanceKm.toFixed(1)} km): ~
                <b className="text-slate-900">{formatRupiah(fuelEst.estimatedCost)}</b> (
                {fuelEst.litersUsed.toFixed(2)} L)
              </p>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Biaya Lainnya (Parkir, Bungkus, dll)
            </label>

            {otherFees.map((fee) => (
              <div
                key={fee.id}
                className="flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2 text-xs animate-fade-slide"
              >
                <span className="font-bold text-slate-800">{fee.label}</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatRupiah(fee.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOtherFees((prev) => prev.filter((item) => item.id !== fee.id))
                    }
                    className="pressable text-red-500 p-1"
                    aria-label="Hapus biaya"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className="flex gap-2">
              <input
                type="text"
                value={newFeeLabel}
                onChange={(e) => setNewFeeLabel(e.target.value)}
                placeholder="Mis: Parkir"
                className="flex-1 rounded-2xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                inputMode="numeric"
                value={newFeeAmount}
                onChange={(e) => setNewFeeAmount(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="Nominal"
                className="w-28 rounded-2xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs font-bold tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddFee}
                className="pressable flex items-center justify-center rounded-2xl bg-slate-900 px-3.5 py-2 text-white"
                aria-label="Tambah biaya"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 3. Receipt Grand Total */}
        <div className="rounded-3xl bg-slate-900 p-5 text-white shadow-md space-y-2.5">
          <div className="flex justify-between text-xs text-slate-300 tabular-nums">
            <span>Total Semua Pesanan</span>
            <span className="font-semibold text-white">{formatRupiah(subtotalOrders)}</span>
          </div>
          <div className="flex justify-between text-xs text-slate-300 tabular-nums">
            <span>Ongkir</span>
            <span className="font-semibold text-emerald-400">{formatRupiah(ongkir)}</span>
          </div>
          {totalOtherFees > 0 && (
            <div className="flex justify-between text-xs text-slate-300 tabular-nums">
              <span>Biaya Lainnya</span>
              <span className="font-semibold text-white">{formatRupiah(totalOtherFees)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-dashed border-slate-700 pt-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Total Keseluruhan
            </span>
            <span className="text-2xl font-black tracking-tight text-white tabular-nums">
              {formatRupiah(grandTotal)}
            </span>
          </div>
        </div>

        {/* 4. Uang Pas / Kembalian */}
        <div className="card-minimal rounded-3xl p-4 space-y-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Pembayaran Pelanggan
          </p>

          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setPaymentMethod('exact')}
              className={`pressable flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
                paymentMethod === 'exact'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              Uang Pas
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('change')}
              className={`pressable flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
                paymentMethod === 'change'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Banknote className="h-4 w-4" />
              Kembalian
            </button>
          </div>

          {paymentMethod === 'change' && (
            <div className="space-y-3 pt-1 animate-fade-slide">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Uang dari Pelanggan (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={customerPaidInput}
                  onChange={(e) => setCustomerPaidInput(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="Ketik nominal uang pelanggan"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-lg font-black tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {[50000, 100000, 150000, 200000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCustomerPaidInput(String(val))}
                      className="pressable rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 tabular-nums"
                    >
                      {formatRupiah(val)}
                    </button>
                  ))}
                </div>
              </div>

              {customerPaid > 0 && (
                <div
                  className={`rounded-2xl border p-4 animate-modal-pop ${
                    isInsufficient
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  }`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider">
                    {isInsufficient ? 'Uang Pelanggan Kurang' : 'Kembalian untuk Pelanggan'}
                  </p>
                  <p className="mt-0.5 text-2xl font-black tabular-nums">
                    {formatRupiah(Math.abs(changeAmount))}
                  </p>
                  <p className="mt-1 text-xs opacity-75 tabular-nums">
                    {formatRupiah(customerPaid)} - {formatRupiah(grandTotal)}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Save Button */}
      <div className="border-t border-slate-200/70 bg-white/95 backdrop-blur-md p-4 pb-safe">
        <button
          type="button"
          disabled={isInsufficient}
          onClick={handleFinish}
          className="pressable w-full rounded-2xl bg-emerald-600 py-4 text-sm font-extrabold text-white shadow-sm disabled:opacity-40"
        >
          {hasHomeStop
            ? 'Simpan Ongkir ke Dompet & Lanjut Pulang'
            : 'Simpan Ongkir ke Dompet & Selesai'}
        </button>
      </div>
    </div>
  );
}
