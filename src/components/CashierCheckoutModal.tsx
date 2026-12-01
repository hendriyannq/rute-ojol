import { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Plus, Receipt, Trash2, X } from 'lucide-react';
import type { OtherFee, PickupBreakdownItem, RouteStop, TripReceipt } from '../types';
import { formatRupiah, parseRupiahInput, uid } from '../lib/format';

interface CashierCheckoutModalProps {
  open: boolean;
  pickups: RouteStop[];
  customerStop: RouteStop | null;
  hasHomeStop: boolean;
  totalDistanceKm: number;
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
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-50">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 pt-safe">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Kasir & Totalan Pelanggan</h2>
            <p className="text-xs text-slate-500">
              {customerStop?.name ?? 'Titik Serah Pelanggan'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700"
          aria-label="Tutup kasir"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* 1. Breakdown per Lokasi */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Rincian Pesanan per Lokasi
            </h3>
            <span className="text-xs font-bold text-slate-900 tabular-nums">
              {formatRupiah(subtotalOrders)}
            </span>
          </div>

          {pickups.length === 0 ? (
            <p className="text-xs text-slate-500">Tidak ada pesanan belanja (hanya antar).</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pickups.map((stop, idx) => (
                <div key={stop.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        {idx + 1}. {stop.name}
                      </p>
                      {stop.orderItems && (
                        <p className="text-xs text-slate-600">{stop.orderItems}</p>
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
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-right text-sm font-bold tabular-nums text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Ongkir & Biaya Lainnya */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3.5">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Ongkir yang Ditetapkan (Rp)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={ongkirInput}
              onChange={(e) => setOngkirInput(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="Contoh: 15000"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-base font-extrabold tabular-nums text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[10000, 15000, 20000, 25000, 30000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setOngkirInput(String(val))}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 active:bg-slate-200 tabular-nums"
                >
                  {formatRupiah(val)}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
              Biaya Lainnya (Parkir, Bungkus, dll)
            </label>

            {otherFees.map((fee) => (
              <div
                key={fee.id}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="font-semibold text-slate-800">{fee.label}</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatRupiah(fee.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOtherFees((prev) => prev.filter((item) => item.id !== fee.id))
                    }
                    className="text-red-600 p-0.5"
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
                placeholder="Nama (mis: Parkir)"
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                inputMode="numeric"
                value={newFeeAmount}
                onChange={(e) => setNewFeeAmount(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="Nominal"
                className="w-28 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-bold tabular-nums text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddFee}
                className="flex items-center justify-center rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white active:bg-slate-800"
                aria-label="Tambah biaya"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 3. Grand Total Card */}
        <div className="rounded-xl border-2 border-slate-900 bg-white p-4 space-y-2">
          <div className="flex justify-between text-xs text-slate-600 tabular-nums">
            <span>Total Semua Pesanan</span>
            <span className="font-semibold text-slate-900">{formatRupiah(subtotalOrders)}</span>
          </div>
          <div className="flex justify-between text-xs text-slate-600 tabular-nums">
            <span>Ongkir</span>
            <span className="font-semibold text-slate-900">{formatRupiah(ongkir)}</span>
          </div>
          {totalOtherFees > 0 && (
            <div className="flex justify-between text-xs text-slate-600 tabular-nums">
              <span>Biaya Lainnya</span>
              <span className="font-semibold text-slate-900">{formatRupiah(totalOtherFees)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5">
            <span className="text-sm font-extrabold uppercase text-slate-900">
              Total Keseluruhan
            </span>
            <span className="text-2xl font-black text-slate-900 tabular-nums">
              {formatRupiah(grandTotal)}
            </span>
          </div>
        </div>

        {/* 4. Uang Pas atau Kembalian */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Pembayaran Pelanggan
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentMethod('exact')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 text-sm font-bold transition ${
                paymentMethod === 'exact'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              Uang Pas
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('change')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 text-sm font-bold transition ${
                paymentMethod === 'change'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              <Banknote className="h-4 w-4" />
              Kembalian
            </button>
          </div>

          {paymentMethod === 'change' && (
            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Uang dari Pelanggan (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={customerPaidInput}
                  onChange={(e) => setCustomerPaidInput(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="Ketik nominal uang pelanggan"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-lg font-extrabold tabular-nums text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[50000, 100000, 150000, 200000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCustomerPaidInput(String(val))}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 active:bg-slate-200 tabular-nums"
                    >
                      {formatRupiah(val)}
                    </button>
                  ))}
                </div>
              </div>

              {customerPaid > 0 && (
                <div
                  className={`rounded-xl border p-3.5 ${
                    isInsufficient
                      ? 'border-red-300 bg-red-50 text-red-900'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  }`}
                >
                  <p className="text-xs font-bold uppercase tracking-wide">
                    {isInsufficient ? 'Uang Pelanggan Kurang' : 'Kembalian yang Harus Diberikan'}
                  </p>
                  <p className="mt-0.5 text-2xl font-black tabular-nums">
                    {formatRupiah(Math.abs(changeAmount))}
                  </p>
                  <p className="mt-1 text-xs opacity-80 tabular-nums">
                    {formatRupiah(customerPaid)} - {formatRupiah(grandTotal)}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Save Button */}
      <div className="border-t border-slate-200 bg-white p-4 pb-safe">
        <button
          type="button"
          disabled={isInsufficient}
          onClick={handleFinish}
          className="w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm disabled:opacity-40 active:bg-emerald-700"
        >
          {hasHomeStop
            ? 'Simpan Ongkir ke Dompet & Lanjut Pulang'
            : 'Simpan Ongkir ke Dompet & Selesai'}
        </button>
      </div>
    </div>
  );
}
