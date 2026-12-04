import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { usePos } from '../context/PosContext';
import { calculateOrderTotals, formatDateTime, formatRupiah } from '../utils/format';

export const ThermalReceiptModal: React.FC = () => {
  const { receiptOrder, setReceiptOrder } = usePos();
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('80mm');

  if (!receiptOrder || !receiptOrder.payment) return null;

  const { payment } = receiptOrder;
  const totals = calculateOrderTotals(
    receiptOrder.items,
    receiptOrder.discountType,
    receiptOrder.discountValue,
    receiptOrder.dpAmount
  );

  const methodLabel =
    payment.mode === 'split_equal'
      ? `Split Bill (${payment.splitCount || payment.splitParts?.length || 2} Orang)`
      : payment.method === 'cash'
      ? 'Tunai'
      : payment.method === 'qris'
      ? 'QRIS'
      : 'Transfer / Debit';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-stone-950/70 p-4">
      <div className="bg-white border border-stone-200 rounded-xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-stone-900">Preview Struk Thermal</h3>
            <div className="flex p-0.5 bg-stone-200 rounded-md">
              <button
                type="button"
                onClick={() => setPaperWidth('58mm')}
                className={`px-2 py-1 text-[11px] font-mono font-bold rounded cursor-pointer ${
                  paperWidth === '58mm' ? 'bg-white text-stone-900' : 'text-stone-600'
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth('80mm')}
                className={`px-2 py-1 text-[11px] font-mono font-bold rounded cursor-pointer ${
                  paperWidth === '80mm' ? 'bg-white text-stone-900' : 'text-stone-600'
                }`}
              >
                80mm
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReceiptOrder(null)}
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thermal Paper Preview */}
        <div className="p-6 overflow-y-auto bg-stone-100 flex justify-center">
          <div
            id="thermal-receipt-print"
            className={`bg-white text-stone-900 font-mono border border-stone-300 shadow-sm p-4 leading-relaxed ${
              paperWidth === '58mm' ? 'w-[250px] text-[11px]' : 'w-[320px] text-xs'
            }`}
          >
            <div className="text-center border-b border-dashed border-stone-400 pb-3 mb-3">
              <p className="font-bold text-sm tracking-tight">WARUNG WEDANGAN GARENG</p>
              <p className="font-semibold">SOLO</p>
              <p className="text-[10px] text-stone-600 mt-1">
                Jl. Slamet Riyadi No. 142, Surakarta
              </p>
              <p className="text-[10px] text-stone-600">Telp / WA: 0812-2654-0000</p>
            </div>

            <div className="space-y-0.5 text-[11px] border-b border-dashed border-stone-400 pb-2.5 mb-2.5">
              <div className="flex justify-between">
                <span>No. Struk</span>
                <span className="font-bold">{payment.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span>Waktu</span>
                <span>{formatDateTime(payment.paidAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>Layanan</span>
                <span className="font-semibold">
                  {receiptOrder.type === 'dine_in'
                    ? receiptOrder.tableName || 'Meja'
                    : 'Bungkus / Takeaway'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Pelanggan</span>
                <span>{receiptOrder.customerName}</span>
              </div>
            </div>

            {/* Items */}
            <div className="space-y-2 border-b border-dashed border-stone-400 pb-2.5 mb-2.5">
              {receiptOrder.items.map((item) => (
                <div key={item.id}>
                  <p className="font-semibold">{item.name}</p>
                  <div className="flex justify-between text-stone-700 tabular-nums">
                    <span>
                      {item.quantity} x {formatRupiah(item.price)}
                    </span>
                    <span className="font-semibold text-stone-900">
                      {formatRupiah(item.price * item.quantity)}
                    </span>
                  </div>
                  {item.note && (
                    <p className="text-[10px] text-stone-600 italic">* {item.note}</p>
                  )}
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="space-y-1 border-b border-dashed border-stone-400 pb-2.5 mb-2.5 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(totals.subtotal)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon</span>
                  <span>-{formatRupiah(totals.discountAmount)}</span>
                </div>
              )}
              {payment.dpDeducted > 0 && (
                <div className="flex justify-between">
                  <span>Potongan DP</span>
                  <span>-{formatRupiah(payment.dpDeducted)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-dotted border-stone-300">
                <span>TOTAL BAYAR</span>
                <span>{formatRupiah(payment.amountDue)}</span>
              </div>
            </div>

            {/* Payment Details */}
            <div className="space-y-1 border-b border-dashed border-stone-400 pb-3 mb-3 tabular-nums">
              <div className="flex justify-between">
                <span>Metode</span>
                <span className="font-semibold">{methodLabel}</span>
              </div>
              {payment.splitParts && payment.splitParts.length > 0 ? (
                <div className="pt-1 space-y-0.5 text-[10px] text-stone-700">
                  {payment.splitParts.map((part, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>
                        {part.label} ({part.method.toUpperCase()})
                      </span>
                      <span>{formatRupiah(part.amount)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span>Dibayar</span>
                    <span>{formatRupiah(payment.amountPaid)}</span>
                  </div>
                  {payment.method === 'cash' && (
                    <div className="flex justify-between font-bold">
                      <span>Kembalian</span>
                      <span>{formatRupiah(payment.change)}</span>
                    </div>
                  )}
                </>
              )}
              {payment.referenceNote && (
                <div className="flex justify-between text-[10px] text-stone-600">
                  <span>Ref / Catatan</span>
                  <span>{payment.referenceNote}</span>
                </div>
              )}
            </div>

            <div className="text-center text-[11px] space-y-0.5">
              <p className="font-bold">Matur Nuwun Sampun Rawuh!</p>
              <p className="text-stone-600">Sugeng Ngunjuk Wedang Khas Solo</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-5 py-4 border-t border-stone-200 flex items-center gap-3 bg-white">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Struk</span>
          </button>
          <button
            type="button"
            onClick={() => setReceiptOrder(null)}
            className="px-5 py-3 min-h-[46px] rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-800 text-sm font-semibold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
