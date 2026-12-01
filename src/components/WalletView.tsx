import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Fuel,
  Plus,
  Receipt,
  Target,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { TripReceipt, WalletTransaction, WalletTransactionType } from '../types';
import {
  formatDateGroup,
  formatRupiah,
  formatTimeShort,
  parseRupiahInput,
  uid,
} from '../lib/format';

interface WalletViewProps {
  transactions: WalletTransaction[];
  dailyTarget: number;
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
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  tips: {
    label: 'Tips / Bonus',
    isIncome: true,
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  bensin: {
    label: 'Bensin',
    isIncome: false,
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
  },
  pengeluaran: {
    label: 'Pengeluaran',
    isIncome: false,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export function WalletView({
  transactions,
  dailyTarget,
  onUpdateDailyTarget,
  onAddTransaction,
  onDeleteTransaction,
}: WalletViewProps) {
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
  const targetProgress = dailyTarget > 0 ? Math.min(100, Math.max(0, Math.round((todayNet / dailyTarget) * 100))) : 0;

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

  // Group transactions by date string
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
    <div className="flex h-full flex-col bg-slate-50">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 pt-safe">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900">Dompet & Penghasilan</h1>
            <p className="text-[11px] text-slate-500">Catat ongkir & potongan bensin</p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-8">
        {/* Main Balance Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Total Saldo Bersih
              </p>
              <p
                className={`mt-1 text-3xl font-black tabular-nums ${
                  netBalance < 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {formatRupiah(netBalance)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold text-slate-500">Bersih Hari Ini</p>
              <p
                className={`text-base font-extrabold tabular-nums ${
                  todayNet < 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatRupiah(todayNet)}
              </p>
            </div>
          </div>

          {/* Income vs Expense Strip */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                <ArrowDownLeft className="h-3.5 w-3.5" />
                Total Pemasukan
              </div>
              <p className="mt-1 text-sm font-extrabold text-emerald-950 tabular-nums">
                {formatRupiah(totalIncome)}
              </p>
              <p className="text-[11px] text-emerald-700 tabular-nums">
                Hari ini: {formatRupiah(todayIncome)}
              </p>
            </div>

            <div className="rounded-xl bg-red-50 border border-red-200/80 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-red-800">
                <ArrowUpRight className="h-3.5 w-3.5" />
                Bensin & Keluar
              </div>
              <p className="mt-1 text-sm font-extrabold text-red-950 tabular-nums">
                {formatRupiah(totalExpense)}
              </p>
              <p className="text-[11px] text-red-700 tabular-nums">
                Bensin hari ini: {formatRupiah(todayFuel)}
              </p>
            </div>
          </div>

          {/* Daily Target Progress */}
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                <Target className="h-3.5 w-3.5 text-blue-600" />
                Target Harian: <b className="tabular-nums">{formatRupiah(dailyTarget)}</b>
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
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateDailyTarget(parseRupiahInput(targetDraft));
                    setEditingTarget(false);
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Simpan
                </button>
              </div>
            ) : (
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${targetProgress}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => openModal('income')}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-xs active:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Catat Ongkir
          </button>
          <button
            type="button"
            onClick={() => openModal('expense')}
            className="flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white py-3.5 text-sm font-bold text-red-700 shadow-xs active:bg-red-50"
          >
            <Fuel className="h-4 w-4" />
            Beli Bensin / Keluar
          </button>
        </div>

        {/* History List */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Riwayat Transaksi
          </h2>

          {grouped.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Belum ada catatan penghasilan atau bensin. Selesaikan orderan dari menu Rute atau klik tombol di atas.
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.dateLabel} className="space-y-2">
                <p className="text-xs font-bold text-slate-500 px-0.5">{group.dateLabel}</p>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {group.items.map((tx) => {
                    const meta = TYPE_META[tx.type];
                    return (
                      <div key={tx.id} className="flex items-center justify-between gap-3 p-3.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {formatTimeShort(tx.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-slate-900 truncate">
                            {tx.title}
                          </p>
                          {tx.note && (
                            <p className="text-xs text-slate-500 truncate">{tx.note}</p>
                          )}
                          {tx.tripSummary && (
                            <button
                              type="button"
                              onClick={() => setSelectedReceipt(tx.tripSummary!)}
                              className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-blue-600"
                            >
                              <Receipt className="h-3 w-3" /> Lihat Rincian Struk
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
                            className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 active:bg-slate-100"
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

      {/* Add Income / Expense Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50">
          <div className="w-full max-w-lg rounded-t-2xl bg-white p-4 pb-safe shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {modalMode === 'income' ? 'Catat Pemasukan' : 'Catat Pengeluaran'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-full border border-slate-200 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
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
                    className={`rounded-xl border py-2.5 text-xs font-bold ${
                      txType === t
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {TYPE_META[t].label}
                  </button>
                )
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Nominal (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="0"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-xl font-black tabular-nums text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              {modalMode === 'expense' && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[10000, 15000, 20000, 30000, 50000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmountInput(String(val))}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 tabular-nums"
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
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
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
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveTx}
              disabled={parseRupiahInput(amountInput) <= 0}
              className="w-full rounded-xl bg-slate-900 py-3.5 text-sm font-bold text-white disabled:opacity-40"
            >
              Simpan Catatan
            </button>
          </div>
        </div>
      )}

      {/* Trip Receipt Detail Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl space-y-3 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Rincian Struk Orderan</h3>
                <p className="text-xs text-slate-500">
                  {selectedReceipt.customerName ?? 'Pelanggan'} • {selectedReceipt.totalDistanceKm.toFixed(1)} km
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="rounded-full border border-slate-200 p-1.5 text-slate-600"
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

            <div className="border-t border-slate-200 pt-2.5 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal Pesanan</span>
                <span className="font-semibold">{formatRupiah(selectedReceipt.subtotalOrders)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Ongkir</span>
                <span className="font-bold text-emerald-700">{formatRupiah(selectedReceipt.ongkir)}</span>
              </div>
              {selectedReceipt.otherFees.map((fee) => (
                <div key={fee.id} className="flex justify-between">
                  <span className="text-slate-600">{fee.label}</span>
                  <span className="font-semibold">{formatRupiah(fee.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-black text-slate-900">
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
