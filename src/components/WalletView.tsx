import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bike,
  Droplets,
  Fuel,
  Plus,
  Receipt,
  Target,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { TripReceipt, VehicleSettings, WalletTransaction, WalletTransactionType } from '../types';
import {
  formatDateGroup,
  formatRupiah,
  formatTimeShort,
  parseRupiahInput,
  uid,
} from '../lib/format';
import { getOilStatus } from '../lib/motor';

interface WalletViewProps {
  transactions: WalletTransaction[];
  dailyTarget: number;
  vehicleSettings: VehicleSettings;
  onOpenMotorSettings: () => void;
  onUpdateDailyTarget: (target: number) => void;
  onAddTransaction: (tx: WalletTransaction) => void;
  onDeleteTransaction: (id: string) => void;
}

const TYPE_META: Record<
  WalletTransactionType,
  { label: string; isIncome: boolean; badgeClass: string }
> = {
  ongkir: {
    label: 'Ongkir',
    isIncome: true,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  },
  tips: {
    label: 'Tips',
    isIncome: true,
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200/80',
  },
  bensin: {
    label: 'Bensin',
    isIncome: false,
    badgeClass: 'bg-red-50 text-red-800 border-red-200/80',
  },
  pengeluaran: {
    label: 'Keluar',
    isIncome: false,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200/80',
  },
};

export function WalletView({
  transactions,
  dailyTarget,
  vehicleSettings,
  onOpenMotorSettings,
  onUpdateDailyTarget,
  onAddTransaction,
  onDeleteTransaction,
}: WalletViewProps) {
  const oilStatus = getOilStatus(vehicleSettings);
  const [modalMode, setModalMode] = useState<'income' | 'expense' | null>(null);
  const [txType, setTxType] = useState<WalletTransactionType>('ongkir');
  const [titleInput, setTitleInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');

  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState(String(dailyTarget));
  const [selectedReceipt, setSelectedReceipt] = useState<TripReceipt | null>(null);

  const todayStr = new Date().toDateString();

  let totalIncome = 0;
  let totalExpense = 0;
  let todayNet = 0;
  let todayIncome = 0;
  let todayFuel = 0;

  transactions.forEach((tx) => {
    const isIncome = TYPE_META[tx.type].isIncome;
    if (isIncome) totalIncome += tx.amount;
    else totalExpense += tx.amount;

    if (new Date(tx.createdAt).toDateString() === todayStr) {
      if (isIncome) {
        todayIncome += tx.amount;
        todayNet += tx.amount;
      } else {
        todayNet -= tx.amount;
        if (tx.type === 'bensin') todayFuel += tx.amount;
      }
    }
  });

  const netBalance = totalIncome - totalExpense;
  const targetProgress =
    dailyTarget > 0 ? Math.min(100, Math.max(0, Math.round((todayNet / dailyTarget) * 100))) : 0;

  const openModal = (mode: 'income' | 'expense') => {
    setModalMode(mode);
    if (mode === 'income') {
      setTxType('ongkir');
      setTitleInput('Ongkir Orderan');
    } else {
      setTxType('bensin');
      setTitleInput('Isi Bensin');
    }
    setAmountInput('');
    setNoteInput('');
  };

  const handleSaveTx = () => {
    const amount = parseRupiahInput(amountInput);
    if (amount <= 0) return;
    onAddTransaction({
      id: uid('tx'),
      type: txType,
      title: titleInput.trim() || TYPE_META[txType].label,
      amount,
      note: noteInput.trim() || undefined,
      createdAt: Date.now(),
    });
    setModalMode(null);
  };

  const grouped = transactions.reduce<Array<{ dateLabel: string; items: WalletTransaction[] }>>(
    (acc, tx) => {
      const label = formatDateGroup(tx.createdAt);
      const existing = acc.find((g) => g.dateLabel === label);
      if (existing) existing.items.push(tx);
      else acc.push({ dateLabel: label, items: [tx] });
      return acc;
    },
    []
  );

  return (
    <div className="flex h-full flex-col bg-[#f6f7f9] animate-fade-slide">
      {/* Header */}
      <header className="flex items-center justify-between bg-white/90 backdrop-blur-md border-b border-slate-200/70 px-4 py-3 pt-safe">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-xs">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900">Dompet Ojol</h1>
            <p className="text-[11px] font-medium text-slate-500">Ongkir masuk & potongan bensin</p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pt-3.5 pb-28 space-y-4 no-scrollbar">
        {/* Main Balance Card */}
        <div className="card-minimal rounded-3xl p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Saldo Bersih
              </p>
              <p
                className={`mt-1 text-3xl font-black tracking-tight tabular-nums ${
                  netBalance < 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {formatRupiah(netBalance)}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-3 py-2 text-right border border-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Hari Ini
              </p>
              <p
                className={`text-sm font-extrabold tabular-nums ${
                  todayNet < 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatRupiah(todayNet)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/60 p-3.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                <ArrowDownLeft className="h-3.5 w-3.5" />
                Pemasukan
              </div>
              <p className="mt-1 text-base font-black text-emerald-950 tabular-nums">
                {formatRupiah(totalIncome)}
              </p>
              <p className="text-[11px] font-medium text-emerald-700 tabular-nums mt-0.5">
                Hari ini {formatRupiah(todayIncome)}
              </p>
            </div>

            <div className="rounded-2xl bg-red-50/80 border border-red-200/60 p-3.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-red-800">
                <ArrowUpRight className="h-3.5 w-3.5" />
                Bensin & Keluar
              </div>
              <p className="mt-1 text-base font-black text-red-950 tabular-nums">
                {formatRupiah(totalExpense)}
              </p>
              <p className="text-[11px] font-medium text-red-700 tabular-nums mt-0.5">
                Bensin {formatRupiah(todayFuel)}
              </p>
            </div>
          </div>

          {/* Target Progress */}
          <div className="border-t border-slate-100 pt-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                <Target className="h-3.5 w-3.5 text-blue-600" />
                Target Harian: <b className="text-slate-900 tabular-nums">{formatRupiah(dailyTarget)}</b>
              </span>
              <button
                type="button"
                onClick={() => {
                  setTargetDraft(String(dailyTarget));
                  setEditingTarget((v) => !v);
                }}
                className="font-bold text-blue-600"
              >
                {editingTarget ? 'Batal' : 'Ubah'}
              </button>
            </div>

            {editingTarget ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={targetDraft}
                  onChange={(e) => setTargetDraft(e.target.value.replace(/[^\d]/g, ''))}
                  className="flex-1 rounded-2xl border border-slate-200 px-3.5 py-2 text-sm font-bold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateDailyTarget(parseRupiahInput(targetDraft));
                    setEditingTarget(false);
                  }}
                  className="pressable rounded-2xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
                >
                  Simpan
                </button>
              </div>
            ) : (
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500 ease-out"
                  style={{ width: `${targetProgress}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => openModal('income')}
            className="pressable flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-xs font-extrabold text-white shadow-xs"
          >
            <Plus className="h-4 w-4" />
            Catat Ongkir
          </button>
          <button
            type="button"
            onClick={() => openModal('expense')}
            className="pressable flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white py-3.5 text-xs font-extrabold text-red-700 shadow-2xs"
          >
            <Fuel className="h-4 w-4" />
            Beli Bensin / Keluar
          </button>
        </div>

        {/* Motor, Jarak Hari Ini & Pengingat Oli */}
        <div className="card-minimal rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-800">
                <Bike className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900 truncate">
                  {vehicleSettings.motorName}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {vehicleSettings.kmPerLiter} km/L • {formatRupiah(vehicleSettings.fuelPricePerLiter)}/L
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenMotorSettings}
              className="pressable shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              Atur Motor
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
            <div className="rounded-2xl bg-slate-50 px-3 py-2.5 border border-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Jarak Hari Ini
              </p>
              <p className="mt-0.5 text-sm font-black text-slate-900">
                {vehicleSettings.todayDistanceKm.toFixed(1)} km
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-3 py-2.5 border border-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Odometer Oli
              </p>
              <p className="mt-0.5 text-sm font-black text-slate-900">
                {Math.round(vehicleSettings.kmSinceOilChange)} / {vehicleSettings.oilIntervalKm} km
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="flex items-center gap-1 text-slate-600">
                <Droplets
                  className={`h-3.5 w-3.5 ${
                    oilStatus.status === 'overdue'
                      ? 'text-red-600'
                      : oilStatus.status === 'soon'
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                  }`}
                />
                {oilStatus.status === 'overdue'
                  ? 'Waktunya ganti oli motor!'
                  : oilStatus.status === 'soon'
                    ? `Segera ganti oli (sisa ${Math.round(oilStatus.remainingKm)} km)`
                    : `Sisa ${Math.round(oilStatus.remainingKm)} km ke ganti oli`}
              </span>
              <span className="tabular-nums text-slate-500">{oilStatus.percent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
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
        </div>

        {/* History */}
        <div className="space-y-3">
          <h2 className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Riwayat Transaksi
          </h2>

          {grouped.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white/80 p-7 text-center text-xs text-slate-500">
              Belum ada catatan. Selesaikan orderan dari menu Rute atau catat ongkir & bensin di atas.
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.dateLabel} className="space-y-2">
                <p className="text-xs font-bold text-slate-500 px-1">{group.dateLabel}</p>
                <div className="card-minimal divide-y divide-slate-100 rounded-3xl overflow-hidden">
                  {group.items.map((tx) => {
                    const meta = TYPE_META[tx.type];
                    return (
                      <div key={tx.id} className="flex items-center justify-between gap-3 p-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                              {formatTimeShort(tx.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-slate-900 truncate">
                            {tx.title}
                          </p>
                          {tx.note && (
                            <p className="text-xs text-slate-500 truncate mt-0.5">{tx.note}</p>
                          )}
                          {tx.tripSummary && (
                            <button
                              type="button"
                              onClick={() => setSelectedReceipt(tx.tripSummary!)}
                              className="pressable mt-1.5 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700"
                            >
                              <Receipt className="h-3 w-3" /> Lihat Struk
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-sm font-extrabold tabular-nums ${
                              meta.isIncome ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {meta.isIncome ? '+' : '-'}
                            {formatRupiah(tx.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="pressable rounded-full p-1.5 text-slate-400 hover:text-red-600"
                            aria-label="Hapus transaksi"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add Income / Expense Sheet */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-t-3xl bg-white p-5 pb-safe shadow-2xl space-y-4 animate-sheet-up">
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {modalMode === 'income' ? 'Catat Pemasukan' : 'Catat Pengeluaran'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="pressable rounded-full bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
              {(modalMode === 'income' ? (['ongkir', 'tips'] as const) : (['bensin', 'pengeluaran'] as const)).map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTxType(t);
                      setTitleInput(
                        t === 'ongkir'
                          ? 'Ongkir Orderan'
                          : t === 'tips'
                            ? 'Tips Pelanggan'
                            : t === 'bensin'
                              ? 'Isi Bensin'
                              : 'Pengeluaran Lain'
                      );
                    }}
                    className={`pressable rounded-xl py-2 text-xs font-extrabold transition ${
                      txType === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {TYPE_META[t].label}
                  </button>
                )
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">Nominal (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="0"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xl font-black tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              {modalMode === 'expense' && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {[10000, 15000, 20000, 30000, 50000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmountInput(String(val))}
                      className="pressable rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 tabular-nums"
                    >
                      {formatRupiah(val)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Keterangan</label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Contoh: Pertalite 2 liter"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveTx}
              disabled={parseRupiahInput(amountInput) <= 0}
              className="pressable w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-extrabold text-white disabled:opacity-40"
            >
              Simpan Catatan
            </button>
          </div>
        </div>
      )}

      {/* Trip Receipt Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl space-y-3.5 max-h-[85vh] overflow-y-auto animate-modal-pop">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Rincian Struk Orderan</h3>
                <p className="text-xs text-slate-500">
                  {selectedReceipt.customerName ?? 'Pelanggan'} •{' '}
                  {selectedReceipt.totalDistanceKm.toFixed(1)} km
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="pressable rounded-full bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {selectedReceipt.pickupBreakdown.map((item, i) => (
                <div key={item.stopId} className="flex justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-800">
                      {i + 1}. {item.name}
                    </p>
                    {item.orderItems && <p className="text-slate-500">{item.orderItems}</p>}
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums shrink-0">
                    {formatRupiah(item.orderTotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-slate-200 pt-3 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal Pesanan</span>
                <span className="font-semibold">{formatRupiah(selectedReceipt.subtotalOrders)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Ongkir</span>
                <span className="font-bold text-emerald-700">
                  {formatRupiah(selectedReceipt.ongkir)}
                </span>
              </div>
              {selectedReceipt.otherFees.map((fee) => (
                <div key={fee.id} className="flex justify-between">
                  <span className="text-slate-500">{fee.label}</span>
                  <span className="font-semibold">{formatRupiah(fee.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-black text-slate-900">
                <span>Total Tagihan</span>
                <span>{formatRupiah(selectedReceipt.grandTotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>
                  Bayar ({selectedReceipt.paymentMethod === 'exact' ? 'Uang Pas' : 'Tunai'})
                </span>
                <span>{formatRupiah(selectedReceipt.customerPaid)}</span>
              </div>
              {selectedReceipt.changeAmount > 0 && (
                <div className="flex justify-between font-bold text-blue-700">
                  <span>Kembalian</span>
                  <span>{formatRupiah(selectedReceipt.changeAmount)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
