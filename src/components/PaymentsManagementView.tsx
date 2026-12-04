import React, { useMemo, useState } from 'react';
import { CreditCard, Plus, Printer, Search } from 'lucide-react';
import { usePos } from '../context/PosContext';
import { PaymentMethod } from '../types/pos';
import { calculateOrderTotals, formatDateTime, formatRupiah } from '../utils/format';

export const PaymentsManagementView: React.FC = () => {
  const { state, openPaymentModal, loadOrderIntoCart, setReceiptOrder } = usePos();
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod | 'split'>('all');

  const openOrders = useMemo(
    () => state.orders.filter((o) => o.status === 'open'),
    [state.orders]
  );

  const paidOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.orders
      .filter((o) => o.status === 'paid' && o.payment)
      .filter((o) => {
        if (methodFilter === 'split') {
          if (o.payment?.mode === 'full') return false;
        } else if (methodFilter !== 'all') {
          if (o.payment?.method !== methodFilter) return false;
        }
        if (q) {
          const hay = `${o.orderNumber} ${o.payment?.receiptNumber || ''} ${o.customerName} ${
            o.tableName || 'bungkus'
          }`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [state.orders, search, methodFilter]);

  const paidStats = useMemo(() => {
    let totalRevenue = 0;
    let cashTotal = 0;
    let nonCashTotal = 0;

    state.orders
      .filter((o) => o.status === 'paid' && o.payment)
      .forEach((o) => {
        const p = o.payment!;
        totalRevenue += p.amountDue;
        if (p.splitParts && p.splitParts.length > 0) {
          p.splitParts.forEach((part) => {
            if (part.method === 'cash') cashTotal += part.amount;
            else nonCashTotal += part.amount;
          });
        } else if (p.method === 'cash') {
          cashTotal += p.amountDue;
        } else {
          nonCashTotal += p.amountDue;
        }
      });

    return {
      count: state.orders.filter((o) => o.status === 'paid').length,
      totalRevenue,
      cashTotal,
      nonCashTotal,
    };
  }, [state.orders]);

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-stone-500">Total Omzet Lunas</p>
          <p className="text-2xl font-mono font-extrabold text-stone-900 mt-1 tabular-nums">
            {formatRupiah(paidStats.totalRevenue)}
          </p>
          <p className="text-xs text-stone-500 mt-1 tabular-nums">{paidStats.count} transaksi selesai</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-stone-500">Pembayaran Tunai</p>
          <p className="text-2xl font-mono font-bold text-emerald-700 mt-1 tabular-nums">
            {formatRupiah(paidStats.cashTotal)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Masuk laci kasir</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-stone-500">QRIS &amp; Transfer</p>
          <p className="text-2xl font-mono font-bold text-amber-800 mt-1 tabular-nums">
            {formatRupiah(paidStats.nonCashTotal)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Non-tunai terkonfirmasi</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-stone-500">Open Bill Aktif</p>
          <p className="text-2xl font-mono font-bold text-stone-900 mt-1 tabular-nums">
            {openOrders.length} Meja
          </p>
          <p className="text-xs text-stone-500 mt-1">Menunggu penyelesaian</p>
        </div>
      </div>

      {/* Active Open Bills Ready to Settle */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-stone-900">Tagihan Berjalan (Open Bill)</h2>
            <p className="text-xs text-stone-500">
              Selesaikan pembayaran penuh, split bill, atau potong DP reservasi
            </p>
          </div>
        </div>

        {openOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">
            Tidak ada tagihan open bill yang menunggu pembayaran.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {openOrders.map((ord) => {
              const totals = calculateOrderTotals(
                ord.items,
                ord.discountType,
                ord.discountValue,
                ord.dpAmount
              );
              const itemCount = ord.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <div
                  key={ord.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-stone-50/70"
                >
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                      <span>{ord.tableName || 'Bungkus / Takeaway'}</span>
                      <span className="text-stone-400" aria-hidden="true">·</span>
                      <span>{ord.customerName}</span>
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                      {ord.orderNumber} · {itemCount} item · Dibuka {formatDateTime(ord.createdAt)}
                      {totals.effectiveDp > 0 && ` · DP ${formatRupiah(totals.effectiveDp)}`}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] text-stone-500">Sisa Tagihan</p>
                      <p className="font-mono text-lg font-extrabold text-stone-900 tabular-nums">
                        {formatRupiah(totals.remainingDue)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => loadOrderIntoCart(ord.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Item</span>
                      </button>
                      <button
                        type="button"
                        disabled={ord.items.length === 0}
                        onClick={() => openPaymentModal(ord.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>Bayar Tagihan</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Paid Transactions History */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900">Riwayat Pembayaran &amp; Struk</h2>
            <p className="text-xs text-stone-500">Klik Cetak Struk untuk melihat ulang struk thermal</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari struk / pelanggan..."
                className="pl-9 pr-3 py-2 min-h-[40px] rounded-lg border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg border border-stone-200">
              {(
                [
                  ['all', 'Semua'],
                  ['cash', 'Tunai'],
                  ['qris', 'QRIS'],
                  ['transfer', 'Transfer'],
                  ['split', 'Split Bill'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMethodFilter(val)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    methodFilter === val ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {paidOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">
            Belum ada transaksi lunas yang cocok dengan filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold text-stone-600">
                  <th className="py-3 px-4">No. Struk</th>
                  <th className="py-3 px-4">Waktu Bayar</th>
                  <th className="py-3 px-4">Meja / Pelanggan</th>
                  <th className="py-3 px-4">Metode</th>
                  <th className="py-3 px-4 text-right">DP</th>
                  <th className="py-3 px-4 text-right">Nominal Bayar</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {paidOrders.map((ord) => {
                  const p = ord.payment!;
                  const methodText =
                    p.mode === 'split_equal'
                      ? `Split ${p.splitCount}x`
                      : p.mode === 'split_items'
                      ? `Pisah Item (${p.method.toUpperCase()})`
                      : p.method === 'cash'
                      ? 'Tunai'
                      : p.method === 'qris'
                      ? 'QRIS'
                      : `Transfer (${p.referenceNote || 'Bank'})`;

                  return (
                    <tr key={ord.id} className="hover:bg-stone-50/80">
                      <td className="py-3 px-4 font-mono text-xs font-bold text-stone-900">
                        {p.receiptNumber}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600 tabular-nums">
                        {formatDateTime(p.paidAt)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-stone-900 text-xs">
                          {ord.tableName || 'Bungkus'} · {ord.customerName}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {ord.items.reduce((s, i) => s + i.quantity, 0)} item
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-stone-700">{methodText}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-blue-700 tabular-nums">
                        {p.dpDeducted > 0 ? formatRupiah(p.dpDeducted) : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-bold text-stone-900 tabular-nums">
                        {formatRupiah(p.amountDue)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(ord)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-800 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Struk</span>
                        </button>
                      </td>
                    </tr>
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
