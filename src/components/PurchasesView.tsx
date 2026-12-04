import React, { useMemo, useState } from 'react';
import { Calendar, Plus, ShoppingCart, Trash2, Wallet } from 'lucide-react';
import { usePos } from '../context/PosContext';
import { PurchaseFundingSource } from '../types/pos';
import { formatDateShort, formatRupiah, getTodayDateInput } from '../utils/format';

interface DraftPurchaseItem {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

const SUPPLIER_PRESETS = [
  'Pasar Legi Solo',
  'Agen Gas & Es Balok',
  'Supplier Sundukan Pak Joko',
  'Toko Kelontong',
];

const ITEM_PRESETS = [
  'Beras Pulen',
  'Tempe Papan',
  'Usus & Jeroan Ayam',
  'Telur Puyuh',
  'Jahe Emprit',
  'Gula Batu',
  'Teh Tubruk Solo',
  'Gas LPG 3 kg',
  'Es Batu Kristal',
  'Minyak Goreng',
];

const UNITS = ['kg', 'ikat', 'bungkus', 'dus', 'tabung', 'pcs', 'liter'];

export const PurchasesView: React.FC = () => {
  const { state, addPurchase, notify } = usePos();

  // Form state
  const [date, setDate] = useState(getTodayDateInput());
  const [supplier, setSupplier] = useState('');
  const [fundingSource, setFundingSource] = useState<PurchaseFundingSource>('cash_drawer');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<DraftPurchaseItem[]>([
    { key: '1', name: '', quantity: 1, unit: 'kg', unitPrice: 0 },
  ]);

  // History filter state
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterSource, setFilterSource] = useState<'all' | PurchaseFundingSource>('all');
  const [expandedPurchaseId, setExpandedPurchaseId] = useState<string | null>(null);

  const formTotal = useMemo(
    () => items.reduce((sum, it) => sum + Math.round(it.quantity * it.unitPrice), 0),
    [items]
  );

  const addDraftRow = () => {
    setItems((prev) => [
      ...prev,
      {
        key: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        quantity: 1,
        unit: 'kg',
        unitPrice: 0,
      },
    ]);
  };

  const removeDraftRow = (key: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.key !== key));
  };

  const updateDraftRow = (key: string, patch: Partial<DraftPurchaseItem>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplier.trim()) {
      notify('Isi nama supplier atau pasar terlebih dahulu', 'warning');
      return;
    }
    const validItems = items.filter((it) => it.name.trim() && it.quantity > 0 && it.unitPrice > 0);
    if (validItems.length === 0) {
      notify('Isi minimal 1 barang dengan jumlah dan harga satuan yang valid', 'warning');
      return;
    }

    addPurchase({
      date,
      supplier: supplier.trim(),
      items: validItems.map((it) => ({
        name: it.name.trim(),
        quantity: it.quantity,
        unit: it.unit,
        unitPrice: it.unitPrice,
      })),
      fundingSource,
      notes: notes.trim(),
    });

    // Reset form
    setSupplier('');
    setNotes('');
    setItems([{ key: String(Date.now()), name: '', quantity: 1, unit: 'kg', unitPrice: 0 }]);
  };

  const filteredPurchases = useMemo(() => {
    return state.purchases.filter((p) => {
      if (filterDate && p.date !== filterDate) return false;
      if (filterSource !== 'all' && p.fundingSource !== filterSource) return false;
      return true;
    });
  }, [state.purchases, filterDate, filterSource]);

  const purchaseSummary = useMemo(() => {
    let total = 0;
    let cashDrawer = 0;
    let mainCash = 0;
    filteredPurchases.forEach((p) => {
      total += p.totalAmount;
      if (p.fundingSource === 'cash_drawer') cashDrawer += p.totalAmount;
      else mainCash += p.totalAmount;
    });
    return { total, cashDrawer, mainCash, count: filteredPurchases.length };
  }, [filteredPurchases]);

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-stone-500">Total Pengeluaran Kulakan</p>
          <p className="text-2xl font-mono font-extrabold text-stone-900 mt-1 tabular-nums">
            {formatRupiah(purchaseSummary.total)}
          </p>
          <p className="text-xs text-stone-500 mt-1 tabular-nums">
            {purchaseSummary.count} nota pembelian {filterDate ? `(${formatDateShort(filterDate)})` : ''}
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-stone-500">Dana Kas Laci Kasir</p>
          <p className="text-2xl font-mono font-bold text-red-700 mt-1 tabular-nums">
            {formatRupiah(purchaseSummary.cashDrawer)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Otomatis memotong saldo laci</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-stone-500">Dana Kas Utama / Transfer</p>
          <p className="text-2xl font-mono font-bold text-stone-800 mt-1 tabular-nums">
            {formatRupiah(purchaseSummary.mainCash)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Tidak mengurangi uang tunai laci</p>
        </div>
      </div>

      {/* Purchase Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-stone-200 rounded-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-stone-900">Catat Pembelian &amp; Kulakan Bahan Baku</h2>
            <p className="text-xs text-stone-500">
              Catat belanja harian warung (beras, sundukan, jahe, LPG, es batu)
            </p>
          </div>
          <ShoppingCart className="w-5 h-5 text-amber-700" />
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Tanggal Pembelian
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-stone-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Nama Supplier / Pasar *
              </label>
              <input
                type="text"
                required
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="Contoh: Pasar Legi Solo, Agen Gas, Supplier Sundukan..."
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {SUPPLIER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSupplier(preset)}
                    className="px-2.5 py-1 rounded bg-stone-100 hover:bg-stone-200 text-[11px] font-medium text-stone-700 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-stone-800">Daftar Barang Kulakan</label>
              <datalist id="kulakan-item-presets">
                {ITEM_PRESETS.map((it) => (
                  <option key={it} value={it} />
                ))}
              </datalist>
              <button
                type="button"
                onClick={addDraftRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-amber-700 text-amber-800 hover:bg-amber-50 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Baris Barang</span>
              </button>
            </div>

            <div className="border border-stone-200 rounded-xl divide-y divide-stone-200 overflow-hidden">
              {items.map((item, idx) => {
                const sub = Math.round(item.quantity * item.unitPrice);
                return (
                  <div
                    key={item.key}
                    className="p-3 bg-white grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                  >
                    <div className="sm:col-span-4">
                      <label className="block sm:hidden text-[11px] text-stone-500 mb-1">
                        Nama Barang #{idx + 1}
                      </label>
                      <input
                        type="text"
                        list="kulakan-item-presets"
                        value={item.name}
                        onChange={(e) => updateDraftRow(item.key, { name: e.target.value })}
                        placeholder="Nama bahan baku..."
                        className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:col-span-3 gap-2">
                      <input
                        type="number"
                        min={0.1}
                        step="any"
                        value={item.quantity || ''}
                        onChange={(e) =>
                          updateDraftRow(item.key, {
                            quantity: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        placeholder="Qty"
                        className="w-full px-2.5 py-2 min-h-[40px] rounded-lg border border-stone-300 font-mono text-xs text-center tabular-nums"
                      />
                      <select
                        value={item.unit}
                        onChange={(e) => updateDraftRow(item.key, { unit: e.target.value })}
                        className="w-full px-2 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white text-xs"
                      >
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={item.unitPrice || ''}
                        onChange={(e) =>
                          updateDraftRow(item.key, {
                            unitPrice: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        placeholder="Harga satuan"
                        className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-stone-300 font-mono text-xs text-right tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2 text-right font-mono text-xs font-bold text-stone-900 tabular-nums">
                      {formatRupiah(sub)}
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={items.length <= 1}
                        onClick={() => removeDraftRow(item.key)}
                        className="w-9 h-9 rounded-lg border border-stone-200 hover:border-red-300 hover:bg-red-50 disabled:opacity-30 text-stone-500 hover:text-red-700 flex items-center justify-center cursor-pointer"
                        aria-label="Hapus baris"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Funding Source & Submit */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 items-end">
            <div className="lg:col-span-6 space-y-2">
              <label className="block text-xs font-bold text-stone-800">Sumber Dana Pembelian</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFundingSource('cash_drawer')}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    fundingSource === 'cash_drawer'
                      ? 'border-amber-700 bg-amber-50'
                      : 'border-stone-200 bg-white hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                    <Wallet className="w-4 h-4 text-amber-700" />
                    <span>Kas Laci Kasir (Tunai)</span>
                  </div>
                  <p className="text-[11px] text-stone-600 mt-1">
                    Otomatis memotong saldo laci &amp; tercatat sebagai Kas Keluar.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setFundingSource('main_cash')}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    fundingSource === 'main_cash'
                      ? 'border-stone-900 bg-stone-100'
                      : 'border-stone-200 bg-white hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                    <ShoppingCart className="w-4 h-4 text-stone-700" />
                    <span>Kas Utama / Transfer</span>
                  </div>
                  <p className="text-[11px] text-stone-600 mt-1">
                    Tercatat di riwayat kulakan tanpa mengurangi tunai laci kasir.
                  </p>
                </button>
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: Stok akhir pekan"
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="lg:col-span-3 flex flex-col items-stretch justify-end gap-2">
              <div className="flex items-baseline justify-between lg:justify-end gap-3">
                <span className="text-xs font-semibold text-stone-500">Total Pembelian:</span>
                <span className="font-mono text-xl font-extrabold text-stone-900 tabular-nums">
                  {formatRupiah(formTotal)}
                </span>
              </div>
              <button
                type="submit"
                className="w-full px-5 py-3 min-h-[46px] rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold cursor-pointer"
              >
                Simpan Transaksi Kulakan
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Purchase History Table */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900">Riwayat Pembelian &amp; Kulakan</h2>
            <p className="text-xs text-stone-500">Klik baris untuk melihat rincian barang</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-stone-400" />
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="px-3 py-1.5 min-h-[38px] rounded-lg border border-stone-300 text-xs font-mono"
              />
              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="px-2.5 py-1.5 rounded-lg bg-stone-100 text-xs font-semibold text-stone-700 hover:bg-stone-200 cursor-pointer"
                >
                  Semua
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg border border-stone-200">
              {(
                [
                  ['all', 'Semua Sumber'],
                  ['cash_drawer', 'Kas Laci'],
                  ['main_cash', 'Kas Utama'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFilterSource(val)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    filterSource === val ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredPurchases.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">
            Belum ada data pembelian pada filter tanggal ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold text-stone-600">
                  <th className="py-3 px-4">No. Nota</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Supplier / Pasar</th>
                  <th className="py-3 px-4">Ringkasan Barang</th>
                  <th className="py-3 px-4">Sumber Dana</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {filteredPurchases.map((pur) => {
                  const isExpanded = expandedPurchaseId === pur.id;
                  return (
                    <React.Fragment key={pur.id}>
                      <tr
                        onClick={() => setExpandedPurchaseId(isExpanded ? null : pur.id)}
                        className="hover:bg-stone-50 cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono text-xs font-bold text-stone-900">
                          {pur.purchaseNumber}
                        </td>
                        <td className="py-3 px-4 text-xs text-stone-600 tabular-nums">
                          {formatDateShort(pur.date)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-stone-900 text-xs">{pur.supplier}</p>
                          {pur.notes && <p className="text-[11px] text-stone-500">{pur.notes}</p>}
                        </td>
                        <td className="py-3 px-4 text-xs text-stone-600">
                          {pur.items.length} item (
                          {pur.items
                            .slice(0, 2)
                            .map((i) => i.name)
                            .join(', ')}
                          {pur.items.length > 2 ? ', ...' : ''})
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold">
                          {pur.fundingSource === 'cash_drawer' ? (
                            <span className="text-amber-800">Kas Laci Kasir</span>
                          ) : (
                            <span className="text-stone-700">Kas Utama / Transfer</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-sm font-bold text-stone-900 tabular-nums">
                          {formatRupiah(pur.totalAmount)}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-stone-50/70">
                          <td colSpan={6} className="px-6 py-3">
                            <div className="border border-stone-200 rounded-lg bg-white divide-y divide-stone-100">
                              {pur.items.map((it) => (
                                <div
                                  key={it.id}
                                  className="px-4 py-2 flex items-center justify-between text-xs"
                                >
                                  <span className="font-medium text-stone-800">
                                    {it.name} ({it.quantity} {it.unit} x {formatRupiah(it.unitPrice)})
                                  </span>
                                  <span className="font-mono font-bold text-stone-900 tabular-nums">
                                    {formatRupiah(it.subtotal)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
