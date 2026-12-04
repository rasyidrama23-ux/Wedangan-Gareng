import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  PlusCircle,
  Search,
  X,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { CashFlowType } from '../types/pos';
import { formatDateTime, formatRupiah } from '../utils/format';

const MANUAL_IN_CATEGORIES = ['Tambah Modal Laci', 'Setoran Pemilik', 'Pemasukan Lainnya'];
const MANUAL_OUT_CATEGORIES = [
  'Parkir & Keamanan',
  'Kebersihan Warung',
  'Plastik, Tisu & Sedotan',
  'Listrik / Air',
  'Operasional Lainnya',
];

const DENOMINATIONS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500];

export const CashFlowView: React.FC = () => {
  const {
    state,
    cashSummary,
    addManualCashFlow,
    updateOpeningCash,
    closeShift,
  } = usePos();

  const [typeFilter, setTypeFilter] = useState<'all' | CashFlowType>('all');
  const [search, setSearch] = useState('');

  // Manual Cash Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualType, setManualType] = useState<CashFlowType>('out');
  const [manualCategory, setManualCategory] = useState(MANUAL_OUT_CATEGORIES[0]);
  const [manualDesc, setManualDesc] = useState('');
  const [manualAmount, setManualAmount] = useState('');

  // Edit Opening Cash Modal
  const [showOpeningModal, setShowOpeningModal] = useState(false);
  const [openingInput, setOpeningInput] = useState(String(state.openingCash));

  // Shift Closing / Reconciliation Modal
  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);
  const [cashierName, setCashierName] = useState('Kasir Gareng');
  const [physicalCashInput, setPhysicalCashInput] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');
  const [useDenomHelper, setUseDenomHelper] = useState(false);
  const [denomCounts, setDenomCounts] = useState<Record<number, number>>({});

  // Compute chronological ledger with running balance
  const ledgerWithBalance = useMemo(() => {
    const sorted = [...state.cashFlows].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
    let running = state.openingCash;
    const mapped = sorted.map((entry) => {
      running = entry.type === 'in' ? running + entry.amount : running - entry.amount;
      return {
        ...entry,
        runningBalance: running,
      };
    });
    return mapped.reverse(); // newest on top
  }, [state.cashFlows, state.openingCash]);

  const filteredLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledgerWithBalance.filter((entry) => {
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
      if (q) {
        const hay = `${entry.category} ${entry.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ledgerWithBalance, typeFilter, search]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, parseInt(manualAmount, 10) || 0);
    if (amt <= 0 || !manualDesc.trim()) return;

    addManualCashFlow({
      type: manualType,
      category: manualCategory,
      description: manualDesc.trim(),
      amount: amt,
    });

    setShowManualModal(false);
    setManualDesc('');
    setManualAmount('');
  };

  const handleSaveOpening = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, parseInt(openingInput, 10) || 0);
    updateOpeningCash(amt);
    setShowOpeningModal(false);
  };

  const denomSum = useMemo(() => {
    return DENOMINATIONS.reduce((sum, d) => sum + d * (denomCounts[d] || 0), 0);
  }, [denomCounts]);

  const effectivePhysicalCash = useDenomHelper
    ? denomSum
    : Math.max(0, parseInt(physicalCashInput, 10) || 0);

  const reconciliationDiff = effectivePhysicalCash - cashSummary.expectedDrawerCash;

  const handleCloseShiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    closeShift({
      cashierName,
      actualPhysicalCash: effectivePhysicalCash,
      notes: shiftNotes,
    });
    setShowCloseShiftModal(false);
    setShiftNotes('');
  };

  return (
    <div className="space-y-6">
      {/* 4 Real-time Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-medium text-stone-500">Modal Awal Laci</p>
            <button
              type="button"
              onClick={() => {
                setOpeningInput(String(state.openingCash));
                setShowOpeningModal(true);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Ubah</span>
            </button>
          </div>
          <p className="text-2xl font-mono font-bold text-stone-900 mt-1 tabular-nums">
            {formatRupiah(cashSummary.openingCash)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Uang kembalian awal shift</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-stone-500">Total Kas Masuk</p>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-mono font-bold text-emerald-700 mt-1 tabular-nums">
            +{formatRupiah(cashSummary.totalCashIn)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Penjualan tunai, DP &amp; modal masuk</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-stone-500">Total Kas Keluar</p>
            <ArrowUpRight className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-mono font-bold text-red-700 mt-1 tabular-nums">
            -{formatRupiah(cashSummary.totalCashOut)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Kulakan laci &amp; operasional</p>
        </div>

        <div className="bg-stone-900 text-white rounded-xl p-4">
          <p className="text-xs font-medium text-stone-300">Saldo Kas Laci Seharusnya</p>
          <p className="text-2xl font-mono font-extrabold text-amber-400 mt-1 tabular-nums">
            {formatRupiah(cashSummary.expectedDrawerCash)}
          </p>
          <p className="text-xs text-stone-400 mt-1">
            Modal Awal + Kas Masuk - Kas Keluar
          </p>
        </div>
      </div>

      {/* Action Buttons Bar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-stone-900">Kontrol Kasir &amp; Mutasi Laci</h2>
          <p className="text-xs text-stone-500">
            Penjualan tunai dan kulakan kas laci tercatat otomatis di mutasi bawah
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setManualType('out');
              setManualCategory(MANUAL_OUT_CATEGORIES[0]);
              setManualDesc('');
              setManualAmount('');
              setShowManualModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-900 text-sm font-semibold cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-amber-700" />
            <span>Catat Kas Manual</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPhysicalCashInput(String(cashSummary.expectedDrawerCash));
              setDenomCounts({});
              setUseDenomHelper(false);
              setShowCloseShiftModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Tutup Shift / Cek Laci</span>
          </button>
        </div>
      </div>

      {/* Cash Flow Ledger Table */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-stone-900">Mutasi Arus Kas</h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari keterangan mutasi..."
                className="pl-9 pr-3 py-2 min-h-[40px] rounded-lg border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg border border-stone-200">
              {(
                [
                  ['all', 'Semua'],
                  ['in', 'Kas Masuk'],
                  ['out', 'Kas Keluar'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTypeFilter(val)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    typeFilter === val ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLedger.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">
            Belum ada catatan mutasi arus kas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold text-stone-600">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Kategori &amp; Sumber</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4 text-right">Kas Masuk</th>
                  <th className="py-3 px-4 text-right">Kas Keluar</th>
                  <th className="py-3 px-4 text-right">Saldo Laci</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {filteredLedger.map((entry) => {
                  const sourceLabel =
                    entry.source === 'pos_sale'
                      ? 'Otomatis POS'
                      : entry.source === 'reservation_dp'
                      ? 'Reservasi'
                      : entry.source === 'purchase'
                      ? 'Kulakan'
                      : 'Input Manual';

                  return (
                    <tr key={entry.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-4 text-xs text-stone-600 tabular-nums whitespace-nowrap">
                        {formatDateTime(entry.timestamp)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs font-bold text-stone-900">{entry.category}</p>
                        <p className="text-[11px] text-stone-500">{sourceLabel}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-700">{entry.description}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold text-emerald-700 tabular-nums">
                        {entry.type === 'in' ? `+${formatRupiah(entry.amount)}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold text-red-700 tabular-nums">
                        {entry.type === 'out' ? `-${formatRupiah(entry.amount)}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold text-stone-900 tabular-nums">
                        {formatRupiah(entry.runningBalance)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Shift Closing History */}
      {state.shiftClosings.length > 0 && (
        <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200">
            <h3 className="text-base font-bold text-stone-900">Riwayat Tutup Shift &amp; Cek Laci</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold text-stone-600">
                  <th className="py-3 px-4">Waktu Tutup</th>
                  <th className="py-3 px-4">Kasir</th>
                  <th className="py-3 px-4 text-right">Saldo Sistem</th>
                  <th className="py-3 px-4 text-right">Uang Fisik Laci</th>
                  <th className="py-3 px-4 text-right">Selisih</th>
                  <th className="py-3 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {state.shiftClosings.map((sc) => (
                  <tr key={sc.id}>
                    <td className="py-3 px-4 text-stone-600 tabular-nums">
                      {formatDateTime(sc.closedAt)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-stone-900">{sc.cashierName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatRupiah(sc.expectedCash)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                      {formatRupiah(sc.actualPhysicalCash)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                        sc.difference === 0
                          ? 'text-emerald-700'
                          : sc.difference > 0
                          ? 'text-blue-700'
                          : 'text-red-700'
                      }`}
                    >
                      {sc.difference === 0
                        ? 'Sesuai (Rp 0)'
                        : sc.difference > 0
                        ? `+${formatRupiah(sc.difference)}`
                        : formatRupiah(sc.difference)}
                    </td>
                    <td className="py-3 px-4 text-stone-600">{sc.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal: Catat Kas Manual */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">Catat Kas Manual</h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-lg border border-stone-200">
                <button
                  type="button"
                  onClick={() => {
                    setManualType('in');
                    setManualCategory(MANUAL_IN_CATEGORIES[0]);
                  }}
                  className={`py-2 px-3 rounded-md text-xs font-bold cursor-pointer ${
                    manualType === 'in' ? 'bg-emerald-700 text-white' : 'text-stone-700'
                  }`}
                >
                  Kas Masuk (+)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualType('out');
                    setManualCategory(MANUAL_OUT_CATEGORIES[0]);
                  }}
                  className={`py-2 px-3 rounded-md text-xs font-bold cursor-pointer ${
                    manualType === 'out' ? 'bg-red-700 text-white' : 'text-stone-700'
                  }`}
                >
                  Kas Keluar (-)
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Kategori</label>
                <select
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-stone-300 bg-white text-sm"
                >
                  {(manualType === 'in' ? MANUAL_IN_CATEGORIES : MANUAL_OUT_CATEGORIES).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Keterangan *
                </label>
                <input
                  type="text"
                  required
                  value={manualDesc}
                  onChange={(e) => setManualDesc(e.target.value)}
                  placeholder={
                    manualType === 'in'
                      ? 'Misal: Tambahan uang receh kembalian'
                      : 'Misal: Uang parkir & kebersihan malam'
                  }
                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Nominal (Rp) *
                </label>
                <input
                  type="number"
                  required
                  min={500}
                  step={500}
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-stone-300 font-mono text-base font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-4 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm font-semibold text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 min-h-[42px] rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-sm font-bold cursor-pointer"
                >
                  Simpan Mutasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ubah Modal Awal */}
      {showOpeningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-sm overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Atur Modal Awal Laci</h3>
              <button
                type="button"
                onClick={() => setShowOpeningModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveOpening} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Modal Awal Shift (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={openingInput}
                  onChange={(e) => setOpeningInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-stone-300 font-mono text-base font-bold tabular-nums"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowOpeningModal(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer"
                >
                  Simpan Modal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tutup Shift / Cek Laci */}
      {showCloseShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50 shrink-0">
              <div>
                <h3 className="text-lg font-bold text-stone-900">Tutup Shift &amp; Cek Laci Kasir</h3>
                <p className="text-xs text-stone-500">
                  Cocokkan uang fisik di laci dengan saldo catatan sistem
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCloseShiftModal(false)}
                className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCloseShiftSubmit} className="p-6 overflow-y-auto space-y-4">
              <div className="bg-stone-900 text-white rounded-xl p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-stone-300">
                  <span>Modal Awal</span>
                  <span className="font-mono tabular-nums">{formatRupiah(cashSummary.openingCash)}</span>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span>Total Kas Masuk</span>
                  <span className="font-mono tabular-nums">+{formatRupiah(cashSummary.totalCashIn)}</span>
                </div>
                <div className="flex justify-between text-red-400">
                  <span>Total Kas Keluar</span>
                  <span className="font-mono tabular-nums">-{formatRupiah(cashSummary.totalCashOut)}</span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-stone-700 text-sm">
                  <span className="font-bold">Saldo Sistem Seharusnya</span>
                  <span className="font-mono text-lg font-extrabold text-amber-400 tabular-nums">
                    {formatRupiah(cashSummary.expectedDrawerCash)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Nama Kasir Bertugas
                </label>
                <input
                  type="text"
                  required
                  value={cashierName}
                  onChange={(e) => setCashierName(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-700">
                    Jumlah Uang Fisik di Laci (Rp)
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseDenomHelper((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>{useDenomHelper ? 'Input Total Langsung' : 'Hitung per Pecahan'}</span>
                  </button>
                </div>

                {useDenomHelper ? (
                  <div className="border border-stone-200 rounded-xl p-3 bg-stone-50 grid grid-cols-2 gap-2.5">
                    {DENOMINATIONS.map((denom) => (
                      <div key={denom} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-stone-200">
                        <span className="font-mono text-xs font-semibold text-stone-700 tabular-nums">
                          {formatRupiah(denom)}
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={denomCounts[denom] || ''}
                          onChange={(e) =>
                            setDenomCounts((p) => ({
                              ...p,
                              [denom]: Math.max(0, parseInt(e.target.value, 10) || 0),
                            }))
                          }
                          placeholder="0"
                          className="w-16 px-2 py-1 rounded border border-stone-300 text-right font-mono text-xs tabular-nums"
                        />
                      </div>
                    ))}
                    <div className="col-span-2 pt-2 border-t border-stone-200 flex justify-between items-center text-sm font-bold">
                      <span>Total Uang Fisik:</span>
                      <span className="font-mono tabular-nums">{formatRupiah(denomSum)}</span>
                    </div>
                  </div>
                ) : (
                  <input
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={physicalCashInput}
                    onChange={(e) => setPhysicalCashInput(e.target.value)}
                    className="w-full px-4 py-3 min-h-[48px] rounded-lg border border-stone-300 font-mono text-lg font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                )}
              </div>

              {/* Reconciliation Result Banner */}
              <div
                className={`p-4 rounded-xl border flex items-center justify-between ${
                  reconciliationDiff === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : reconciliationDiff > 0
                    ? 'bg-blue-50 border-blue-200 text-blue-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-bold">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>
                    {reconciliationDiff === 0
                      ? 'Sesuai (Klop dengan Sistem)'
                      : reconciliationDiff > 0
                      ? 'Selisih Lebih (Surplus)'
                      : 'Selisih Kurang (Defisit)'}
                  </span>
                </div>
                <span className="font-mono text-base font-extrabold tabular-nums">
                  {reconciliationDiff === 0
                    ? 'Rp 0'
                    : reconciliationDiff > 0
                    ? `+${formatRupiah(reconciliationDiff)}`
                    : formatRupiah(reconciliationDiff)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Catatan Tutup Shift (Opsional)
                </label>
                <input
                  type="text"
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                  placeholder="Misal: Semua sesuai, laci siap untuk shift besok"
                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCloseShiftModal(false)}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl border border-stone-300 text-sm font-semibold text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 min-h-[44px] rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold cursor-pointer"
                >
                  Simpan Tutup Shift
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
