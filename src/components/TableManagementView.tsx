import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  UserCheck,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { PaymentMethod, TableArea, TableItem, TableStatus } from '../types/pos';
import { calculateOrderTotals, formatDurationSince, formatRupiah, formatTime } from '../utils/format';

export const TableManagementView: React.FC = () => {
  const {
    state,
    openWalkInTable,
    createReservation,
    checkInReservation,
    cancelReservation,
    loadTableOrderIntoCart,
    loadOrderIntoCart,
    startTakeawayCart,
    openPaymentModal,
    moveTable,
    voidOpenOrder,
  } = usePos();

  const [areaFilter, setAreaFilter] = useState<'all' | TableArea>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TableStatus>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Modals
  const [selectedAvailableTable, setSelectedAvailableTable] = useState<TableItem | null>(null);
  const [availableMode, setAvailableMode] = useState<'walkin' | 'reserve'>('walkin');

  const [selectedOccupiedTable, setSelectedOccupiedTable] = useState<TableItem | null>(null);
  const [showMoveSelect, setShowMoveSelect] = useState(false);
  const [confirmVoidOrder, setConfirmVoidOrder] = useState(false);

  const [selectedReservedTable, setSelectedReservedTable] = useState<TableItem | null>(null);

  // Walk-in form state
  const [walkInName, setWalkInName] = useState('');
  const [walkInPax, setWalkInPax] = useState(2);

  // Reservation form state
  const [resName, setResName] = useState('');
  const [resWa, setResWa] = useState('');
  const [resTime, setResTime] = useState('19:30');
  const [resPax, setResPax] = useState(4);
  const [resNotes, setResNotes] = useState('');
  const [resDp, setResDp] = useState('');
  const [resDpMethod, setResDpMethod] = useState<PaymentMethod>('cash');

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const ordersById = useMemo(() => {
    const map: Record<string, (typeof state.orders)[number]> = {};
    state.orders.forEach((o) => {
      map[o.id] = o;
    });
    return map;
  }, [state.orders]);

  const counts = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let reserved = 0;
    state.tables.forEach((t) => {
      if (t.status === 'available') available += 1;
      else if (t.status === 'occupied') occupied += 1;
      else if (t.status === 'reserved') reserved += 1;
    });
    return { total: state.tables.length, available, occupied, reserved };
  }, [state.tables]);

  const filteredTables = useMemo(() => {
    return state.tables.filter((t) => {
      if (areaFilter !== 'all' && t.area !== areaFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      return true;
    });
  }, [state.tables, areaFilter, statusFilter]);

  const groupedByArea = useMemo(() => {
    const areas: TableArea[] = ['Reguler', 'Lesehan', 'Teras'];
    return areas
      .map((area) => ({
        area,
        tables: filteredTables.filter((t) => t.area === area),
      }))
      .filter((g) => g.tables.length > 0);
  }, [filteredTables]);

  const openAvailableModal = (table: TableItem) => {
    setSelectedAvailableTable(table);
    setAvailableMode('walkin');
    setWalkInName('');
    setWalkInPax(Math.min(2, table.capacity));
    setResName('');
    setResWa('');
    setResTime('20:00');
    setResPax(table.capacity);
    setResNotes('');
    setResDp('');
    setResDpMethod('cash');
  };

  const handleWalkInSubmit = (goToPos: boolean) => {
    if (!selectedAvailableTable) return;
    openWalkInTable(
      selectedAvailableTable.id,
      walkInName.trim() || `Tamu ${selectedAvailableTable.name}`,
      walkInPax,
      goToPos
    );
    setSelectedAvailableTable(null);
  };

  const handleReserveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAvailableTable || !resName.trim()) return;
    const dpNum = Math.max(0, parseInt(resDp.replace(/\D/g, ''), 10) || 0);
    createReservation(selectedAvailableTable.id, {
      customerName: resName.trim(),
      whatsapp: resWa.trim() || '-',
      arrivalTime: resTime,
      pax: Math.max(1, resPax),
      notes: resNotes.trim(),
      dpAmount: dpNum,
      dpMethod: resDpMethod,
    });
    setSelectedAvailableTable(null);
  };

  const availableTablesForMove = useMemo(
    () => state.tables.filter((t) => t.status === 'available'),
    [state.tables]
  );

  const openTakeawayOrders = useMemo(
    () => state.orders.filter((o) => o.type === 'takeaway' && o.status === 'open'),
    [state.orders]
  );

  const liveSelectedOccupiedOrder =
    selectedOccupiedTable?.activeOrderId ? ordersById[selectedOccupiedTable.activeOrderId] : undefined;

  return (
    <div className="space-y-6">
      {/* Top Action & Filter Toolbar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-xs font-medium text-stone-500">Total Meja</p>
            <p className="text-xl font-bold text-stone-900 tabular-nums">{counts.total} Meja</p>
          </div>
          <div className="h-8 w-px bg-stone-200 hidden sm:block" />
          <div className="flex flex-wrap items-center gap-5 text-sm">
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'available' ? 'all' : 'available')}
              className={`flex items-center gap-2 py-1 text-left transition-colors ${
                statusFilter === 'available' ? 'font-bold text-emerald-700 underline underline-offset-4' : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Tersedia</span>
              <span className="font-mono font-semibold tabular-nums text-stone-900">{counts.available}</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'occupied' ? 'all' : 'occupied')}
              className={`flex items-center gap-2 py-1 text-left transition-colors ${
                statusFilter === 'occupied' ? 'font-bold text-amber-700 underline underline-offset-4' : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Terisi</span>
              <span className="font-mono font-semibold tabular-nums text-stone-900">{counts.occupied}</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'reserved' ? 'all' : 'reserved')}
              className={`flex items-center gap-2 py-1 text-left transition-colors ${
                statusFilter === 'reserved' ? 'font-bold text-blue-700 underline underline-offset-4' : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              <CalendarClock className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Dipesan</span>
              <span className="font-mono font-semibold tabular-nums text-stone-900">{counts.reserved}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Area Filter */}
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg border border-stone-200">
            {(['all', 'Reguler', 'Lesehan', 'Teras'] as const).map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => setAreaFilter(area)}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  areaFilter === area
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {area === 'all' ? 'Semua Area' : area}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={startTakeawayCart}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Bungkus / Takeaway</span>
          </button>
        </div>
      </div>

      {/* Active Open Takeaway Bills (if any) */}
      {openTakeawayOrders.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-stone-900">
              Pesanan Bungkus Tersimpan ({openTakeawayOrders.length})
            </h3>
            <span className="text-xs text-stone-600">Klik untuk lanjutkan atau bayar</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {openTakeawayOrders.map((ord) => {
              const totals = calculateOrderTotals(ord.items, ord.discountType, ord.discountValue, ord.dpAmount);
              const itemCount = ord.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <div
                  key={ord.id}
                  className="bg-white border border-amber-200 rounded-lg p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900 truncate">{ord.customerName}</p>
                    <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                      {ord.orderNumber} · {itemCount} item · {formatTime(ord.createdAt)}
                    </p>
                    <p className="text-sm font-mono font-bold text-amber-800 mt-1 tabular-nums">
                      {formatRupiah(totals.remainingDue)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => loadOrderIntoCart(ord.id)}
                      className="px-3 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => openPaymentModal(ord.id)}
                      className="px-3 py-2 min-h-[40px] rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Bayar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Table Floor Plan Grouped by Area */}
      {groupedByArea.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-stone-800">Tidak ada meja yang sesuai filter</p>
          <p className="text-sm text-stone-500 mt-1">Ubah filter area atau status meja untuk melihat denah.</p>
          <button
            type="button"
            onClick={() => {
              setAreaFilter('all');
              setStatusFilter('all');
            }}
            className="mt-4 px-4 py-2.5 min-h-[44px] rounded-lg bg-stone-900 text-white text-sm font-semibold cursor-pointer"
          >
            Tampilkan Semua Meja
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByArea.map(({ area, tables }) => (
            <section key={area} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-stone-200 pb-2">
                <h2 className="text-base font-bold text-stone-900">
                  Area {area}
                </h2>
                <span className="text-xs font-medium text-stone-500 tabular-nums">
                  {tables.length} meja
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {tables.map((table) => {
                  const activeOrder = table.activeOrderId ? ordersById[table.activeOrderId] : undefined;

                  if (table.status === 'available') {
                    return (
                      <button
                        key={table.id}
                        type="button"
                        onClick={() => openAvailableModal(table)}
                        className="group text-left bg-white hover:bg-emerald-50/40 border border-stone-200 hover:border-emerald-500 rounded-xl p-4 transition-colors min-h-[164px] flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-lg font-bold text-stone-900">{table.name}</h3>
                            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                              {table.area} · Kapasitas {table.capacity} orang
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 shrink-0">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Kosong</span>
                          </span>
                        </div>

                        <div className="pt-4 border-t border-stone-100 flex items-center justify-between text-xs font-semibold text-stone-600 group-hover:text-emerald-800">
                          <span>Buka Pesanan / Reservasi</span>
                          <Plus className="w-4 h-4" />
                        </div>
                      </button>
                    );
                  }

                  if (table.status === 'occupied') {
                    const orderItemsCount = activeOrder
                      ? activeOrder.items.reduce((s, it) => s + it.quantity, 0)
                      : 0;
                    const totals = activeOrder
                      ? calculateOrderTotals(
                          activeOrder.items,
                          activeOrder.discountType,
                          activeOrder.discountValue,
                          activeOrder.dpAmount
                        )
                      : { subtotal: 0, discountAmount: 0, totalAfterDiscount: 0, effectiveDp: 0, remainingDue: 0 };

                    return (
                      <div
                        key={table.id}
                        onClick={() => {
                          setSelectedOccupiedTable(table);
                          setShowMoveSelect(false);
                          setConfirmVoidOrder(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedOccupiedTable(table);
                            setShowMoveSelect(false);
                            setConfirmVoidOrder(false);
                          }
                        }}
                        className="text-left bg-amber-50/60 hover:bg-amber-50 border border-amber-300 hover:border-amber-500 rounded-xl p-4 transition-colors min-h-[164px] flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-lg font-bold text-stone-900">{table.name}</h3>
                              <p className="text-sm font-semibold text-stone-800 truncate mt-0.5">
                                {activeOrder?.customerName || 'Pelanggan'}
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 shrink-0">
                              <UtensilsCrossed className="w-4 h-4" />
                              <span>Terisi</span>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-600 mt-2 tabular-nums">
                            <span>Masuk {activeOrder ? formatTime(activeOrder.createdAt) : '-'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-stone-800">
                              {activeOrder ? formatDurationSince(activeOrder.createdAt, nowMs) : '0 mnt'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{orderItemsCount} item</span>
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t border-amber-200/80 flex items-end justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-medium text-stone-500">
                              {totals.effectiveDp > 0
                                ? `Sisa Tagihan (DP ${formatRupiah(totals.effectiveDp)})`
                                : 'Tagihan Berjalan'}
                            </p>
                            <p className="text-base font-mono font-bold text-stone-900 tabular-nums">
                              {formatRupiah(totals.remainingDue)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => loadTableOrderIntoCart(table.id)}
                              className="px-3 py-2 min-h-[38px] rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              + Menu
                            </button>
                            <button
                              type="button"
                              disabled={!activeOrder || activeOrder.items.length === 0}
                              onClick={() => activeOrder && openPaymentModal(activeOrder.id)}
                              className="px-3 py-2 min-h-[38px] rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Bayar
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // Reserved Table
                  const res = table.reservation;
                  return (
                    <div
                      key={table.id}
                      onClick={() => setSelectedReservedTable(table)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedReservedTable(table);
                        }
                      }}
                      className="text-left bg-blue-50/50 hover:bg-blue-50/80 border border-blue-200 hover:border-blue-400 rounded-xl p-4 transition-colors min-h-[164px] flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-lg font-bold text-stone-900">{table.name}</h3>
                            <p className="text-sm font-semibold text-stone-900 truncate mt-0.5">
                              {res?.customerName}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 shrink-0">
                            <CalendarClock className="w-4 h-4" />
                            <span>Dipesan</span>
                          </span>
                        </div>

                        <div className="mt-2 space-y-1 text-xs text-stone-600">
                          <div className="flex items-center gap-2 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="font-semibold text-stone-800">Jam {res?.arrivalTime}</span>
                            <span aria-hidden="true">·</span>
                            <span>{res?.pax} tamu</span>
                          </div>
                          <div className="flex items-center gap-2 tabular-nums">
                            <Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                            <span>{res?.whatsapp}</span>
                          </div>
                          {res?.notes && (
                            <p className="text-stone-500 line-clamp-1 italic">"{res.notes}"</p>
                          )}
                        </div>
                      </div>

                      <div
                        className="pt-3 mt-3 border-t border-blue-200/70 flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="text-xs">
                          <span className="text-stone-500 block">DP Masuk</span>
                          <span className="font-mono font-bold text-stone-900 tabular-nums">
                            {res && res.dpAmount > 0 ? formatRupiah(res.dpAmount) : 'Tanpa DP'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => checkInReservation(table.id, true)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Check-in Pelanggan</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Modal: Available Table (Walk-in OR Reservation) */}
      {selectedAvailableTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  {selectedAvailableTable.name} ({selectedAvailableTable.area})
                </h3>
                <p className="text-xs text-stone-500">
                  Kapasitas {selectedAvailableTable.capacity} orang · Status Kosong
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAvailableTable(null)}
                className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Segmented Mode Selector */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-lg border border-stone-200">
                <button
                  type="button"
                  onClick={() => setAvailableMode('walkin')}
                  className={`py-2.5 px-3 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
                    availableMode === 'walkin'
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Pelanggan Baru (Walk-in)
                </button>
                <button
                  type="button"
                  onClick={() => setAvailableMode('reserve')}
                  className={`py-2.5 px-3 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
                    availableMode === 'reserve'
                      ? 'bg-blue-700 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Reservasi Meja
                </button>
              </div>

              {availableMode === 'walkin' ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-stone-800 mb-1.5">
                      Nama Pelanggan / Rombongan
                    </label>
                    <input
                      type="text"
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      placeholder={`Contoh: Mas Budi / Tamu ${selectedAvailableTable.name}`}
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-stone-800 mb-1.5">
                      Jumlah Tamu (Pax)
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setWalkInPax((p) => Math.max(1, p - 1))}
                        className="w-11 h-11 rounded-lg border border-stone-300 text-lg font-bold hover:bg-stone-100 cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-12 text-center font-mono text-lg font-bold tabular-nums">
                        {walkInPax}
                      </span>
                      <button
                        type="button"
                        onClick={() => setWalkInPax((p) => p + 1)}
                        className="w-11 h-11 rounded-lg border border-stone-300 text-lg font-bold hover:bg-stone-100 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="pt-2 flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={() => handleWalkInSubmit(false)}
                      className="flex-1 px-4 py-3 min-h-[46px] rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-800 text-sm font-semibold cursor-pointer"
                    >
                      Tandai Terisi Saja
                    </button>
                    <button
                      type="button"
                      onClick={() => handleWalkInSubmit(true)}
                      className="flex-1 px-4 py-3 min-h-[46px] rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold cursor-pointer"
                    >
                      Buka & Input Pesanan
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleReserveSubmit} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nama Pemesan *
                      </label>
                      <input
                        type="text"
                        required
                        value={resName}
                        onChange={(e) => setResName(e.target.value)}
                        placeholder="Contoh: Mbak Dewi"
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nomor WhatsApp
                      </label>
                      <input
                        type="tel"
                        value={resWa}
                        onChange={(e) => setResWa(e.target.value)}
                        placeholder="0812-xxxx-xxxx"
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Jam Kedatangan
                      </label>
                      <input
                        type="time"
                        required
                        value={resTime}
                        onChange={(e) => setResTime(e.target.value)}
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Jumlah Tamu (Pax)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={resPax}
                        onChange={(e) => setResPax(parseInt(e.target.value, 10) || 1)}
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nominal DP (Opsional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={resDp}
                        onChange={(e) => setResDp(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Metode DP
                      </label>
                      <select
                        value={resDpMethod}
                        onChange={(e) => setResDpMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="cash">Tunai (Masuk Laci Kas)</option>
                        <option value="qris">QRIS</option>
                        <option value="transfer">Transfer Bank</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Catatan Khusus
                    </label>
                    <input
                      type="text"
                      value={resNotes}
                      onChange={(e) => setResNotes(e.target.value)}
                      placeholder="Misal: Minta area bebas asap rokok / siapkan wedang jahe"
                      className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="pt-2 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedAvailableTable(null)}
                      className="px-4 py-2.5 min-h-[44px] rounded-lg border border-stone-300 text-sm font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 min-h-[44px] rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
                    >
                      Simpan Reservasi
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Occupied Table Detail */}
      {selectedOccupiedTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  {selectedOccupiedTable.name} · {liveSelectedOccupiedOrder?.customerName || 'Tamu'}
                </h3>
                <p className="text-xs text-stone-500 tabular-nums">
                  {liveSelectedOccupiedOrder?.orderNumber} · Duduk sejak{' '}
                  {liveSelectedOccupiedOrder ? formatTime(liveSelectedOccupiedOrder.createdAt) : '-'} (
                  {liveSelectedOccupiedOrder ? formatDurationSince(liveSelectedOccupiedOrder.createdAt, nowMs) : '-'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOccupiedTable(null)}
                className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {liveSelectedOccupiedOrder && liveSelectedOccupiedOrder.items.length > 0 ? (
                <div className="border border-stone-200 rounded-lg divide-y divide-stone-100">
                  {liveSelectedOccupiedOrder.items.map((item) => (
                    <div key={item.id} className="px-4 py-2.5 flex items-start justify-between gap-3 text-sm">
                      <div>
                        <p className="font-semibold text-stone-900">
                          {item.quantity}x {item.name}
                        </p>
                        {item.note && <p className="text-xs text-amber-700 mt-0.5">Catatan: {item.note}</p>}
                      </div>
                      <span className="font-mono font-semibold text-stone-800 tabular-nums shrink-0">
                        {formatRupiah(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border border-dashed border-stone-300 rounded-lg p-6 text-center text-sm text-stone-500">
                  Meja sudah dibuka, belum ada menu yang dipesan. Klik &ldquo;Tambah Pesanan&rdquo; untuk input menu.
                </div>
              )}

              {liveSelectedOccupiedOrder && (
                <div className="bg-stone-50 border border-stone-200 rounded-lg p-4 space-y-1.5 text-sm">
                  {(() => {
                    const totals = calculateOrderTotals(
                      liveSelectedOccupiedOrder.items,
                      liveSelectedOccupiedOrder.discountType,
                      liveSelectedOccupiedOrder.discountValue,
                      liveSelectedOccupiedOrder.dpAmount
                    );
                    return (
                      <>
                        <div className="flex justify-between text-stone-600">
                          <span>Subtotal</span>
                          <span className="font-mono tabular-nums">{formatRupiah(totals.subtotal)}</span>
                        </div>
                        {totals.discountAmount > 0 && (
                          <div className="flex justify-between text-emerald-700">
                            <span>Diskon</span>
                            <span className="font-mono tabular-nums">-{formatRupiah(totals.discountAmount)}</span>
                          </div>
                        )}
                        {totals.effectiveDp > 0 && (
                          <div className="flex justify-between text-blue-700">
                            <span>DP Reservasi Terbayar</span>
                            <span className="font-mono tabular-nums">-{formatRupiah(totals.effectiveDp)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-bold text-base text-stone-900 pt-1.5 border-t border-stone-200">
                          <span>Sisa Tagihan</span>
                          <span className="font-mono tabular-nums">{formatRupiah(totals.remainingDue)}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Move Table selector */}
              {showMoveSelect && (
                <div className="bg-stone-50 border border-stone-200 rounded-lg p-4 space-y-2">
                  <p className="text-xs font-bold text-stone-700">Pilih Meja Tujuan (Kosong):</p>
                  {availableTablesForMove.length === 0 ? (
                    <p className="text-xs text-stone-500">Tidak ada meja kosong saat ini.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {availableTablesForMove.map((target) => (
                        <button
                          key={target.id}
                          type="button"
                          onClick={() => {
                            moveTable(selectedOccupiedTable.id, target.id);
                            setSelectedOccupiedTable(null);
                          }}
                          className="px-3 py-2 rounded-lg bg-white border border-stone-300 hover:border-amber-600 hover:bg-amber-50 text-xs font-semibold text-stone-800 cursor-pointer"
                        >
                          {target.name} ({target.area})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Void confirmation */}
              {confirmVoidOrder && liveSelectedOccupiedOrder && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 space-y-3">
                  <p className="text-xs font-semibold text-red-800">
                    Batalkan pesanan meja ini? Meja akan kembali Kosong dan stok menu dikembalikan.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        voidOpenOrder(liveSelectedOccupiedOrder.id);
                        setSelectedOccupiedTable(null);
                      }}
                      className="px-3 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Ya, Batalkan Pesanan
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmVoidOrder(false)}
                      className="px-3 py-2 rounded-lg bg-white border border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer"
                    >
                      Tidak
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMoveSelect((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Pindah Meja</span>
                </button>
                {liveSelectedOccupiedOrder && (
                  <button
                    type="button"
                    onClick={() => setConfirmVoidOrder((s) => !s)}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Batalkan</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    loadTableOrderIntoCart(selectedOccupiedTable.id);
                    setSelectedOccupiedTable(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-lg border border-amber-700 text-amber-800 hover:bg-amber-50 text-sm font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Pesanan</span>
                </button>
                <button
                  type="button"
                  disabled={!liveSelectedOccupiedOrder || liveSelectedOccupiedOrder.items.length === 0}
                  onClick={() => {
                    if (liveSelectedOccupiedOrder) {
                      const oid = liveSelectedOccupiedOrder.id;
                      setSelectedOccupiedTable(null);
                      openPaymentModal(oid);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Bayar Tagihan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reserved Table Detail */}
      {selectedReservedTable && selectedReservedTable.reservation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Reservasi {selectedReservedTable.name}
                </h3>
                <p className="text-xs text-blue-700 font-semibold">
                  Kedatangan Jam {selectedReservedTable.reservation.arrivalTime}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReservedTable(null)}
                className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-stone-50 border border-stone-200 rounded-lg p-4">
                <div>
                  <p className="text-xs text-stone-500">Pemesan</p>
                  <p className="font-bold text-stone-900">{selectedReservedTable.reservation.customerName}</p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">WhatsApp</p>
                  <p className="font-mono font-semibold text-stone-900">{selectedReservedTable.reservation.whatsapp}</p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Jumlah Tamu</p>
                  <p className="font-semibold text-stone-900 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-stone-500" />
                    {selectedReservedTable.reservation.pax} Orang
                  </p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Nominal DP</p>
                  <p className="font-mono font-bold text-blue-800">
                    {selectedReservedTable.reservation.dpAmount > 0
                      ? `${formatRupiah(selectedReservedTable.reservation.dpAmount)} (${selectedReservedTable.reservation.dpMethod.toUpperCase()})`
                      : 'Tanpa DP'}
                  </p>
                </div>
              </div>

              {selectedReservedTable.reservation.notes && (
                <div>
                  <p className="text-xs font-semibold text-stone-600 mb-1">Catatan Khusus</p>
                  <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-stone-800">
                    {selectedReservedTable.reservation.notes}
                  </p>
                </div>
              )}

              <div className="pt-2 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    checkInReservation(selectedReservedTable.id, true);
                    setSelectedReservedTable(null);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Check-in Pelanggan &amp; Input Pesanan</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    checkInReservation(selectedReservedTable.id, false);
                    setSelectedReservedTable(null);
                  }}
                  className="w-full px-4 py-2.5 min-h-[42px] rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold cursor-pointer"
                >
                  Check-in Saja (Tetap di Denah Meja)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    cancelReservation(
                      selectedReservedTable.id,
                      selectedReservedTable.reservation?.dpMethod === 'cash'
                    );
                    setSelectedReservedTable(null);
                  }}
                  className="w-full px-4 py-2.5 min-h-[40px] rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                >
                  Batalkan Reservasi
                  {selectedReservedTable.reservation.dpAmount > 0 &&
                  selectedReservedTable.reservation.dpMethod === 'cash'
                    ? ' (Refund DP Tunai)'
                    : ''}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
