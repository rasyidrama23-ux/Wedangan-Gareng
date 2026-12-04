import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  Check,
  CheckSquare,
  QrCode,
  Split,
  Users,
  X,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { PaymentMethod, PaymentSplitPart } from '../types/pos';
import { calculateOrderTotals, formatRupiah } from '../utils/format';

const QUICK_CASH_DENOMS = [10000, 20000, 50000, 100000];
const BANK_PRESETS = ['BCA', 'Mandiri', 'BRI', 'BNI', 'Debit EDC'];

// Crisp deterministic SVG QR preview for QRIS
const QrisCodeSvg: React.FC = () => {
  const size = 21;
  // Deterministic 21x21 pattern with finder squares in 3 corners
  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= size - 7;
    const inBottomLeft = r >= size - 7 && c < 7;
    if (inTopLeft || inTopRight || inBottomLeft) {
      const lr = r >= size - 7 ? r - (size - 7) : r;
      const lc = c >= size - 7 ? c - (size - 7) : c;
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    }
    if (r === 7 || c === 7) return false;
    return ((r * 7 + c * 13 + r * c) % 5) < 2;
  };

  const cells: React.ReactNode[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (isFinder(r, c)) {
        cells.push(<rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#1c1917" />);
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-40 h-40 mx-auto"
      role="img"
      aria-label="Kode QR Pembayaran QRIS"
    >
      <rect width={size} height={size} fill="#ffffff" />
      {cells}
    </svg>
  );
};

export const PaymentModal: React.FC = () => {
  const {
    state,
    paymentModalOrderId,
    closePaymentModal,
    settlePayment,
    setReceiptOrder,
    notify,
  } = usePos();

  const order = useMemo(
    () => state.orders.find((o) => o.id === paymentModalOrderId && o.status === 'open'),
    [state.orders, paymentModalOrderId]
  );

  const [payMode, setPayMode] = useState<'full' | 'split_equal' | 'split_items'>('full');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [cashInput, setCashInput] = useState<string>('');
  const [referenceNote, setReferenceNote] = useState<string>('BCA');

  // Split Equal state
  const [splitCount, setSplitCount] = useState<number>(2);
  const [splitMethods, setSplitMethods] = useState<PaymentMethod[]>(['cash', 'cash']);

  // Split Items state
  const [selectedQtyMap, setSelectedQtyMap] = useState<Record<string, number>>({});

  const totals = useMemo(() => {
    if (!order) {
      return { subtotal: 0, discountAmount: 0, totalAfterDiscount: 0, effectiveDp: 0, remainingDue: 0 };
    }
    return calculateOrderTotals(order.items, order.discountType, order.discountValue, order.dpAmount);
  }, [order]);

  // Calculate active amount due depending on mode
  const splitItemsAmountDue = useMemo(() => {
    if (!order) return 0;
    const selectedSubtotal = order.items.reduce((sum, item) => {
      const q = selectedQtyMap[item.id] || 0;
      return sum + item.price * q;
    }, 0);
    const dpUsed = Math.min(order.dpAmount, selectedSubtotal);
    return Math.max(0, selectedSubtotal - dpUsed);
  }, [order, selectedQtyMap]);

  const activeAmountDue = payMode === 'split_items' ? splitItemsAmountDue : totals.remainingDue;

  // Reset form when opening for a new order
  useEffect(() => {
    if (order) {
      setPayMode('full');
      setMethod('cash');
      const initialDue = calculateOrderTotals(
        order.items,
        order.discountType,
        order.discountValue,
        order.dpAmount
      ).remainingDue;
      setCashInput(String(initialDue));
      setReferenceNote('BCA');
      setSplitCount(2);
      setSplitMethods(['cash', 'cash']);
      const map: Record<string, number> = {};
      order.items.forEach((it) => {
        map[it.id] = 0;
      });
      setSelectedQtyMap(map);
    }
  }, [order?.id]);

  // Keep splitMethods array aligned with splitCount
  useEffect(() => {
    setSplitMethods((prev) => {
      const next: PaymentMethod[] = [];
      for (let i = 0; i < splitCount; i += 1) {
        next.push(prev[i] || 'cash');
      }
      return next;
    });
  }, [splitCount]);

  // Update cashInput shortcut when switching to split_items
  useEffect(() => {
    if (payMode === 'split_items') {
      setCashInput(String(splitItemsAmountDue));
    } else if (payMode === 'full') {
      setCashInput(String(totals.remainingDue));
    }
  }, [payMode, splitItemsAmountDue, totals.remainingDue]);

  if (!order) return null;

  const cashNumeric = Math.max(0, parseInt(cashInput.replace(/\D/g, ''), 10) || 0);
  const cashChange = Math.max(0, cashNumeric - activeAmountDue);
  const isCashValid = method !== 'cash' || cashNumeric >= activeAmountDue;

  // Compute equal split parts
  const equalSplitParts: PaymentSplitPart[] = (() => {
    const base = Math.floor(totals.remainingDue / splitCount);
    const rem = totals.remainingDue - base * splitCount;
    return Array.from({ length: splitCount }, (_, idx) => {
      const amt = idx === 0 ? base + rem : base;
      return {
        label: `Orang ${idx + 1}`,
        method: splitMethods[idx] || 'cash',
        amount: amt,
      };
    });
  })();

  const handleConfirmPayment = () => {
    if (payMode === 'split_items') {
      const totalSelected = Object.values(selectedQtyMap).reduce((s, q) => s + q, 0);
      if (totalSelected === 0) {
        notify('Pilih minimal 1 item untuk dibayar', 'warning');
        return;
      }
      if (!isCashValid) {
        notify('Uang tunai kurang dari tagihan item terpilih', 'warning');
        return;
      }
      const completed = settlePayment({
        orderId: order.id,
        mode: 'split_items',
        method,
        amountPaid: method === 'cash' ? cashNumeric : activeAmountDue,
        referenceNote: method === 'transfer' ? referenceNote : undefined,
        selectedItemQuantities: selectedQtyMap,
      });
      if (completed) {
        closePaymentModal();
        setReceiptOrder(completed);
      }
      return;
    }

    if (payMode === 'split_equal') {
      const completed = settlePayment({
        orderId: order.id,
        mode: 'split_equal',
        method: equalSplitParts[0]?.method || 'cash',
        amountPaid: totals.remainingDue,
        splitCount,
        splitParts: equalSplitParts,
      });
      if (completed) {
        closePaymentModal();
        setReceiptOrder(completed);
      }
      return;
    }

    // Full mode
    if (!isCashValid) {
      notify('Nominal uang tunai kurang dari total tagihan', 'warning');
      return;
    }

    const completed = settlePayment({
      orderId: order.id,
      mode: 'full',
      method,
      amountPaid: method === 'cash' ? cashNumeric : totals.remainingDue,
      referenceNote: method === 'transfer' ? referenceNote : undefined,
    });
    if (completed) {
      closePaymentModal();
      setReceiptOrder(completed);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4">
      <div className="bg-white border border-stone-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-stone-900">
              Pembayaran · {order.tableName || 'Bungkus / Takeaway'}
            </h3>
            <p className="text-xs text-stone-500">
              {order.orderNumber} · {order.customerName}
            </p>
          </div>
          <button
            type="button"
            onClick={closePaymentModal}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Summary & Split Mode */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-2 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal ({order.items.reduce((s, i) => s + i.quantity, 0)} item)</span>
                <span className="font-mono tabular-nums">{formatRupiah(totals.subtotal)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Diskon</span>
                  <span className="font-mono tabular-nums">-{formatRupiah(totals.discountAmount)}</span>
                </div>
              )}
              {totals.effectiveDp > 0 && (
                <div className="flex justify-between text-blue-700 font-medium">
                  <span>DP Reservasi Terbayar</span>
                  <span className="font-mono tabular-nums">-{formatRupiah(totals.effectiveDp)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t border-stone-200">
                <span className="font-bold text-stone-900">
                  {payMode === 'split_items' ? 'Tagihan Terpilih' : 'Sisa Tagihan'}
                </span>
                <span className="font-mono text-2xl font-extrabold text-amber-800 tabular-nums">
                  {formatRupiah(activeAmountDue)}
                </span>
              </div>
            </div>

            {/* Payment Mode Switch */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-stone-700">Skema Pembayaran</p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setPayMode('full')}
                  className={`flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-lg border text-sm font-semibold cursor-pointer ${
                    payMode === 'full'
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <span>Bayar Penuh Sekaligus</span>
                  {payMode === 'full' && <Check className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setPayMode('split_equal')}
                  className={`flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-lg border text-sm font-semibold cursor-pointer ${
                    payMode === 'split_equal'
                      ? 'border-amber-700 bg-amber-700 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    Split Bill: Bagi Rata
                  </span>
                  {payMode === 'split_equal' && <Check className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setPayMode('split_items')}
                  className={`flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-lg border text-sm font-semibold cursor-pointer ${
                    payMode === 'split_items'
                      ? 'border-amber-700 bg-amber-700 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <CheckSquare className="w-4 h-4" />
                    Split Bill: Pilih Item Terpisah
                  </span>
                  {payMode === 'split_items' && <Check className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Payment Method / Split Config */}
          <div className="lg:col-span-7 space-y-5">
            {payMode === 'split_items' && (
              <div className="border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-800">
                    Pilih Item Yang Dibayar Sekarang
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const all: Record<string, number> = {};
                      order.items.forEach((it) => {
                        all[it.id] = it.quantity;
                      });
                      setSelectedQtyMap(all);
                    }}
                    className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                  >
                    Pilih Semua
                  </button>
                </div>
                <div className="divide-y divide-stone-100 max-h-48 overflow-y-auto">
                  {order.items.map((item) => {
                    const selQty = selectedQtyMap[item.id] || 0;
                    return (
                      <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">{item.name}</p>
                          <p className="text-[11px] font-mono text-stone-500 tabular-nums">
                            {formatRupiah(item.price)} · Sisa {item.quantity}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedQtyMap((p) => ({
                                ...p,
                                [item.id]: Math.max(0, (p[item.id] || 0) - 1),
                              }))
                            }
                            className="w-8 h-8 rounded border border-stone-300 font-bold text-sm hover:bg-stone-100 cursor-pointer"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                            {selQty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedQtyMap((p) => ({
                                ...p,
                                [item.id]: Math.min(item.quantity, (p[item.id] || 0) + 1),
                              }))
                            }
                            className="w-8 h-8 rounded border border-stone-300 font-bold text-sm hover:bg-stone-100 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {payMode === 'split_equal' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-stone-50 border border-stone-200 rounded-xl p-4">
                  <div>
                    <p className="text-sm font-bold text-stone-900">Jumlah Pembayar</p>
                    <p className="text-xs text-stone-500">Tagihan dibagi rata per orang</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSplitCount((c) => Math.max(2, c - 1))}
                      className="w-10 h-10 rounded-lg border border-stone-300 bg-white font-bold text-base hover:bg-stone-100 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-10 text-center font-mono text-lg font-bold tabular-nums">
                      {splitCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSplitCount((c) => Math.min(10, c + 1))}
                      className="w-10 h-10 rounded-lg border border-stone-300 bg-white font-bold text-base hover:bg-stone-100 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="border border-stone-200 rounded-xl divide-y divide-stone-100 max-h-60 overflow-y-auto">
                  {equalSplitParts.map((part, idx) => (
                    <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-stone-900">{part.label}</p>
                        <p className="text-sm font-mono font-bold text-amber-800 tabular-nums">
                          {formatRupiah(part.amount)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                        {(['cash', 'qris', 'transfer'] as PaymentMethod[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setSplitMethods((prev) =>
                                prev.map((val, i) => (i === idx ? m : val))
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                              part.method === m
                                ? 'bg-stone-900 text-white'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            {m === 'cash' ? 'Tunai' : m === 'qris' ? 'QRIS' : 'Transfer'}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Method Picker for Full or Split Items */
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-bold text-stone-700 mb-2">Metode Pembayaran</p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setMethod('cash')}
                      className={`flex flex-col items-center justify-center gap-1.5 p-3 min-h-[68px] rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        method === 'cash'
                          ? 'border-amber-700 bg-amber-50 text-amber-900'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <Banknote className="w-5 h-5" />
                      <span>Tunai (Cash)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMethod('qris')}
                      className={`flex flex-col items-center justify-center gap-1.5 p-3 min-h-[68px] rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        method === 'qris'
                          ? 'border-amber-700 bg-amber-50 text-amber-900'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <QrCode className="w-5 h-5" />
                      <span>QRIS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMethod('transfer')}
                      className={`flex flex-col items-center justify-center gap-1.5 p-3 min-h-[68px] rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        method === 'transfer'
                          ? 'border-amber-700 bg-amber-50 text-amber-900'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <Building2 className="w-5 h-5" />
                      <span>Transfer / Debit</span>
                    </button>
                  </div>
                </div>

                {method === 'cash' && (
                  <div className="space-y-3 bg-stone-50 border border-stone-200 rounded-xl p-4">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        Uang Diterima (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={cashInput}
                        onChange={(e) => setCashInput(e.target.value)}
                        className="w-full px-4 py-3 min-h-[48px] rounded-lg border border-stone-300 bg-white font-mono text-lg font-bold text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setCashInput(String(activeAmountDue))}
                        className="px-3 py-2 min-h-[40px] rounded-lg bg-stone-900 text-white text-xs font-semibold cursor-pointer"
                      >
                        Uang Pas
                      </button>
                      {QUICK_CASH_DENOMS.map((denom) => (
                        <button
                          key={denom}
                          type="button"
                          onClick={() => setCashInput(String(denom))}
                          className="px-3 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white hover:bg-stone-100 font-mono text-xs font-bold text-stone-800 tabular-nums cursor-pointer"
                        >
                          {formatRupiah(denom)}
                        </button>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-stone-200 flex items-center justify-between">
                      <span className="text-sm font-semibold text-stone-700">Kembalian</span>
                      <span
                        className={`font-mono text-xl font-extrabold tabular-nums ${
                          isCashValid ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {isCashValid
                          ? formatRupiah(cashChange)
                          : `Kurang ${formatRupiah(activeAmountDue - cashNumeric)}`}
                      </span>
                    </div>
                  </div>
                )}

                {method === 'qris' && (
                  <div className="bg-stone-50 border border-stone-200 rounded-xl p-5 text-center space-y-3">
                    <p className="text-xs font-bold text-stone-700">
                      QRIS · WARUNG WEDANGAN GARENG SOLO
                    </p>
                    <div className="inline-block p-3 bg-white border border-stone-300 rounded-xl">
                      <QrisCodeSvg />
                    </div>
                    <div>
                      <p className="text-xs text-stone-500">Nominal Pembayaran</p>
                      <p className="font-mono text-xl font-extrabold text-stone-900 tabular-nums">
                        {formatRupiah(activeAmountDue)}
                      </p>
                    </div>
                    <p className="text-xs text-stone-600">
                      Minta pelanggan scan QR di atas, lalu tekan tombol konfirmasi di bawah jika dana sudah masuk.
                    </p>
                  </div>
                )}

                {method === 'transfer' && (
                  <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-stone-700 mb-1.5">
                        Bank / Mesin EDC
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {BANK_PRESETS.map((bank) => (
                          <button
                            key={bank}
                            type="button"
                            onClick={() => setReferenceNote(bank)}
                            className={`px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold cursor-pointer ${
                              referenceNote.startsWith(bank)
                                ? 'border-stone-900 bg-stone-900 text-white'
                                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            {bank}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Catatan Bank / Nomor Referensi
                      </label>
                      <input
                        type="text"
                        value={referenceNote}
                        onChange={(e) => setReferenceNote(e.target.value)}
                        placeholder="Contoh: BCA - Ref 882104"
                        className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={closePaymentModal}
            className="px-5 py-3 min-h-[46px] rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-sm font-semibold cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={
              payMode === 'split_items'
                ? activeAmountDue <= 0 && Object.values(selectedQtyMap).every((q) => q === 0)
                : payMode === 'full' && !isCashValid
            }
            onClick={handleConfirmPayment}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold cursor-pointer"
          >
            {payMode === 'split_equal' ? (
              <>
                <Split className="w-4 h-4" />
                <span>Selesaikan Split Bill ({splitCount} Orang)</span>
              </>
            ) : method === 'qris' ? (
              <span>Konfirmasi Pembayaran QRIS Diterima</span>
            ) : (
              <span>Selesaikan &amp; Cetak Struk</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
