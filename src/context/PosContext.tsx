import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createInitialPosState } from '../data/seedData';
import {
  ActiveTab,
  CashFlowEntry,
  CashFlowType,
  CloudHealthInfo,
  DiscountType,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderPaymentDetails,
  PaymentMethod,
  PaymentSplitPart,
  PosState,
  PurchaseFundingSource,
  PurchaseItem,
  PurchaseRecord,
  ReservationInfo,
  ShiftClosingRecord,
} from '../types/pos';
import { calculateOrderTotals, generateId } from '../utils/format';
import {
  staticLoadState,
  staticResetDemo,
  staticSaveState,
} from '../services/staticFallback';

export interface CartDraft {
  orderId?: string;
  type: 'dine_in' | 'takeaway';
  tableId?: string;
  tableName?: string;
  customerName: string;
  pax?: number;
  items: OrderItem[];
  discountType: DiscountType;
  discountValue: number;
  dpAmount: number;
}

export interface SaveOrderPayload {
  orderId?: string;
  type: 'dine_in' | 'takeaway';
  tableId?: string;
  customerName: string;
  pax?: number;
  items: OrderItem[];
  discountType: DiscountType;
  discountValue: number;
  dpAmount?: number;
}

export interface SettlePaymentPayload {
  orderId: string;
  mode: 'full' | 'split_equal' | 'split_items';
  method: PaymentMethod;
  amountPaid: number;
  referenceNote?: string;
  splitCount?: number;
  splitParts?: PaymentSplitPart[];
  selectedItemQuantities?: Record<string, number>;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning';
}

interface PosContextValue {
  state: PosState;
  runtimeMode: 'backend' | 'static';
  isInitialLoading: boolean;
  isSyncing: boolean;
  cloudHealth: CloudHealthInfo | null;
  refreshCloudState: () => Promise<void>;

  // Owner session token stored strictly in React memory
  ownerToken: string | null;
  setOwnerToken: (token: string | null) => void;

  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  cart: CartDraft;
  setCart: React.Dispatch<React.SetStateAction<CartDraft>>;
  loadTableOrderIntoCart: (tableId: string) => void;
  loadOrderIntoCart: (orderId: string) => void;
  startTakeawayCart: () => void;
  clearCart: () => void;

  // Modals controlled globally
  paymentModalOrderId: string | null;
  openPaymentModal: (orderId: string) => void;
  closePaymentModal: () => void;
  receiptOrder: Order | null;
  setReceiptOrder: (order: Order | null) => void;

  // Table actions
  openWalkInTable: (tableId: string, customerName: string, pax: number, goToPos?: boolean) => Order | null;
  createReservation: (
    tableId: string,
    info: Omit<ReservationInfo, 'id' | 'createdAt'>
  ) => void;
  checkInReservation: (tableId: string, goToPos?: boolean) => Order | null;
  cancelReservation: (tableId: string, refundCashDp: boolean) => void;
  moveTable: (fromTableId: string, toTableId: string) => void;
  voidOpenOrder: (orderId: string) => void;

  // Order & payment actions
  saveOrder: (payload: SaveOrderPayload) => Order;
  settlePayment: (payload: SettlePaymentPayload) => Order | null;
  updateMenuStock: (menuItemId: string, newStock: number) => void;
  addMenuItem: (item: Omit<MenuItem, 'id'>) => void;

  // Purchase actions
  addPurchase: (payload: {
    date: string;
    supplier: string;
    items: Omit<PurchaseItem, 'id' | 'subtotal'>[];
    fundingSource: PurchaseFundingSource;
    notes?: string;
  }) => PurchaseRecord;

  // Cash flow & shift actions
  addManualCashFlow: (payload: {
    type: CashFlowType;
    category: string;
    description: string;
    amount: number;
  }) => void;
  updateOpeningCash: (amount: number) => void;
  closeShift: (payload: {
    cashierName: string;
    actualPhysicalCash: number;
    notes?: string;
  }) => ShiftClosingRecord;

  // Computed metrics
  cashSummary: {
    openingCash: number;
    totalCashIn: number;
    totalCashOut: number;
    expectedDrawerCash: number;
  };

  // Demo reset & toast
  resetDemoData: () => Promise<void>;
  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage['tone']) => void;
}

const EMPTY_CART: CartDraft = {
  type: 'takeaway',
  customerName: 'Pelanggan Bungkus',
  items: [],
  discountType: 'nominal',
  discountValue: 0,
  dpAmount: 0,
};

const PosContext = createContext<PosContextValue | null>(null);

export const PosProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PosState>(() => createInitialPosState());
  const [runtimeMode, setRuntimeMode] = useState<'backend' | 'static'>('backend');
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [cloudHealth, setCloudHealth] = useState<CloudHealthInfo | null>(null);
  const [ownerToken, setOwnerToken] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('tables');
  const [cart, setCart] = useState<CartDraft>(EMPTY_CART);
  const [paymentModalOrderId, setPaymentModalOrderId] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const runtimeModeRef = useRef<'backend' | 'static'>('backend');
  const hydratedRef = useRef(false);
  const suppressNextSyncRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const refreshCloudState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');

      if (res.status === 404 || !isJson) {
        runtimeModeRef.current = 'static';
        setRuntimeMode('static');
        const fallback = await staticLoadState();
        suppressNextSyncRef.current = true;
        setState(fallback.state);
        setCloudHealth(fallback.health);
        hydratedRef.current = true;
        return;
      }

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Gagal memuat data dari server');
      }

      const data = (await res.json()) as { state: PosState; health: CloudHealthInfo };
      runtimeModeRef.current = 'backend';
      setRuntimeMode('backend');
      suppressNextSyncRef.current = true;
      setState(data.state);
      setCloudHealth(data.health);
      hydratedRef.current = true;
    } catch (err) {
      if (runtimeModeRef.current === 'static' || err instanceof TypeError) {
        runtimeModeRef.current = 'static';
        setRuntimeMode('static');
        const fallback = await staticLoadState();
        suppressNextSyncRef.current = true;
        setState(fallback.state);
        setCloudHealth(fallback.health);
        hydratedRef.current = true;
        return;
      }
      const message = err instanceof Error ? err.message : 'Gagal menghubungi server';
      notify(message, 'warning');
    } finally {
      setIsInitialLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void refreshCloudState();
  }, [refreshCloudState]);

  // Auto-sync state changes to backend / Supabase / static storage
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (suppressNextSyncRef.current) {
      suppressNextSyncRef.current = false;
      return;
    }

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }

    syncTimerRef.current = window.setTimeout(async () => {
      setIsSyncing(true);
      try {
        if (runtimeModeRef.current === 'static') {
          await staticSaveState(state);
          return;
        }

        const res = await fetch('/api/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state),
        });
        const contentType = res.headers.get('content-type') || '';

        if (res.status === 404 || !contentType.includes('application/json')) {
          runtimeModeRef.current = 'static';
          setRuntimeMode('static');
          await staticSaveState(state);
          return;
        }

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal menyinkronkan ke cloud');
        }
        const data = (await res.json()) as { ok: boolean; health?: CloudHealthInfo };
        if (data.health) {
          setCloudHealth(data.health);
        }
      } catch (err) {
        if (runtimeModeRef.current === 'static' || err instanceof TypeError) {
          runtimeModeRef.current = 'static';
          setRuntimeMode('static');
          await staticSaveState(state);
          return;
        }
        const msg = err instanceof Error ? err.message : 'Sinkronisasi cloud gagal';
        notify(msg, 'warning');
      } finally {
        setIsSyncing(false);
      }
    }, 220);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [state, notify]);

  const cashSummary = useMemo(() => {
    const totalCashIn = state.cashFlows
      .filter((c) => c.type === 'in')
      .reduce((sum, c) => sum + c.amount, 0);
    const totalCashOut = state.cashFlows
      .filter((c) => c.type === 'out')
      .reduce((sum, c) => sum + c.amount, 0);
    const expectedDrawerCash = state.openingCash + totalCashIn - totalCashOut;
    return {
      openingCash: state.openingCash,
      totalCashIn,
      totalCashOut,
      expectedDrawerCash,
    };
  }, [state.openingCash, state.cashFlows]);

  const nextSequenceCode = (
    prefix: string,
    list: { orderNumber?: string; purchaseNumber?: string }[],
    field: 'orderNumber' | 'purchaseNumber'
  ) => {
    const nums = list
      .map((item) => {
        const val = item[field] || '';
        const match = val.match(/(\d+)$/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const maxNum = nums.length > 0 ? Math.max(...nums) : 0;
    return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
  };

  const loadOrderIntoCart = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId && o.status === 'open');
    if (!order) return;
    setCart({
      orderId: order.id,
      type: order.type,
      tableId: order.tableId,
      tableName: order.tableName,
      customerName: order.customerName,
      pax: order.pax,
      items: order.items.map((it) => ({ ...it })),
      discountType: order.discountType,
      discountValue: order.discountValue,
      dpAmount: order.dpAmount,
    });
    setActiveTab('pos');
  };

  const loadTableOrderIntoCart = (tableId: string) => {
    const table = state.tables.find((t) => t.id === tableId);
    if (!table) return;
    if (table.activeOrderId) {
      loadOrderIntoCart(table.activeOrderId);
    } else {
      setCart({
        type: 'dine_in',
        tableId: table.id,
        tableName: table.name,
        customerName: 'Pelanggan Baru',
        pax: 2,
        items: [],
        discountType: 'nominal',
        discountValue: 0,
        dpAmount: 0,
      });
      setActiveTab('pos');
    }
  };

  const startTakeawayCart = () => {
    setCart({
      type: 'takeaway',
      customerName: 'Pelanggan Bungkus',
      items: [],
      discountType: 'nominal',
      discountValue: 0,
      dpAmount: 0,
    });
    setActiveTab('pos');
  };

  const clearCart = () => {
    setCart(EMPTY_CART);
  };

  const openWalkInTable = (
    tableId: string,
    customerName: string,
    pax: number,
    goToPos: boolean = true
  ): Order | null => {
    const table = state.tables.find((t) => t.id === tableId);
    if (!table || table.status !== 'available') return null;

    const nowIso = new Date().toISOString();
    const orderId = generateId('ord');
    const orderNumber = nextSequenceCode('WG', state.orders, 'orderNumber');
    const cleanName = customerName.trim() || `Tamu ${table.name}`;

    const newOrder: Order = {
      id: orderId,
      orderNumber,
      type: 'dine_in',
      tableId: table.id,
      tableName: table.name,
      customerName: cleanName,
      pax: Math.max(1, pax),
      items: [],
      discountType: 'nominal',
      discountValue: 0,
      dpAmount: 0,
      status: 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === tableId ? { ...t, status: 'occupied', activeOrderId: orderId } : t
      ),
      orders: [newOrder, ...prev.orders],
    }));

    if (goToPos) {
      setCart({
        orderId: newOrder.id,
        type: 'dine_in',
        tableId: table.id,
        tableName: table.name,
        customerName: cleanName,
        pax: Math.max(1, pax),
        items: [],
        discountType: 'nominal',
        discountValue: 0,
        dpAmount: 0,
      });
      setActiveTab('pos');
    }

    notify(`${table.name} dibuka untuk ${cleanName}`);
    return newOrder;
  };

  const createReservation = (
    tableId: string,
    info: Omit<ReservationInfo, 'id' | 'createdAt'>
  ) => {
    const table = state.tables.find((t) => t.id === tableId);
    if (!table || table.status !== 'available') return;

    const nowIso = new Date().toISOString();
    const resId = generateId('res');
    const reservation: ReservationInfo = {
      ...info,
      id: resId,
      createdAt: nowIso,
    };

    setState((prev) => {
      const nextCashFlows = [...prev.cashFlows];
      if (info.dpAmount > 0 && info.dpMethod === 'cash') {
        nextCashFlows.push({
          id: generateId('cf'),
          timestamp: nowIso,
          type: 'in',
          source: 'reservation_dp',
          category: 'DP Reservasi Tunai',
          description: `${table.name} · ${info.customerName} (${info.arrivalTime})`,
          amount: info.dpAmount,
          referenceId: resId,
        });
      }

      return {
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId ? { ...t, status: 'reserved', reservation } : t
        ),
        cashFlows: nextCashFlows,
      };
    });

    notify(
      info.dpAmount > 0
        ? `Reservasi ${table.name} tersimpan (DP ${info.dpMethod === 'cash' ? 'Tunai masuk kas' : info.dpMethod.toUpperCase()})`
        : `Reservasi ${table.name} tersimpan`
    );
  };

  const checkInReservation = (tableId: string, goToPos: boolean = false): Order | null => {
    const table = state.tables.find((t) => t.id === tableId);
    if (!table || table.status !== 'reserved' || !table.reservation) return null;

    const res = table.reservation;
    const nowIso = new Date().toISOString();
    const orderId = generateId('ord');
    const orderNumber = nextSequenceCode('WG', state.orders, 'orderNumber');

    const newOrder: Order = {
      id: orderId,
      orderNumber,
      type: 'dine_in',
      tableId: table.id,
      tableName: table.name,
      customerName: res.customerName,
      pax: res.pax,
      items: [],
      discountType: 'nominal',
      discountValue: 0,
      dpAmount: res.dpAmount,
      status: 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              status: 'occupied',
              activeOrderId: orderId,
              reservation: undefined,
            }
          : t
      ),
      orders: [newOrder, ...prev.orders],
    }));

    if (goToPos) {
      setCart({
        orderId: newOrder.id,
        type: 'dine_in',
        tableId: table.id,
        tableName: table.name,
        customerName: res.customerName,
        pax: res.pax,
        items: [],
        discountType: 'nominal',
        discountValue: 0,
        dpAmount: res.dpAmount,
      });
      setActiveTab('pos');
    }

    notify(`${res.customerName} check-in di ${table.name}`);
    return newOrder;
  };

  const cancelReservation = (tableId: string, refundCashDp: boolean) => {
    const table = state.tables.find((t) => t.id === tableId);
    if (!table || table.status !== 'reserved' || !table.reservation) return;
    const res = table.reservation;

    setState((prev) => {
      const nextCashFlows = [...prev.cashFlows];
      if (refundCashDp && res.dpAmount > 0 && res.dpMethod === 'cash') {
        nextCashFlows.push({
          id: generateId('cf'),
          timestamp: new Date().toISOString(),
          type: 'out',
          source: 'reservation_dp',
          category: 'Pengembalian DP Batal',
          description: `Batal reservasi ${table.name} · ${res.customerName}`,
          amount: res.dpAmount,
          referenceId: res.id,
        });
      }
      return {
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId ? { ...t, status: 'available', reservation: undefined } : t
        ),
        cashFlows: nextCashFlows,
      };
    });

    notify(`Reservasi ${table.name} dibatalkan`, 'info');
  };

  const moveTable = (fromTableId: string, toTableId: string) => {
    const fromTable = state.tables.find((t) => t.id === fromTableId);
    const toTable = state.tables.find((t) => t.id === toTableId);
    if (
      !fromTable ||
      !toTable ||
      fromTable.status !== 'occupied' ||
      !fromTable.activeOrderId ||
      toTable.status !== 'available'
    ) {
      return;
    }

    const orderId = fromTable.activeOrderId;
    setState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        if (t.id === fromTableId) return { ...t, status: 'available', activeOrderId: undefined };
        if (t.id === toTableId) return { ...t, status: 'occupied', activeOrderId: orderId };
        return t;
      }),
      orders: prev.orders.map((o) =>
        o.id === orderId ? { ...o, tableId: toTable.id, tableName: toTable.name } : o
      ),
    }));

    if (cart.orderId === orderId) {
      setCart((prev) => ({ ...prev, tableId: toTable.id, tableName: toTable.name }));
    }

    notify(`Pesanan dipindah dari ${fromTable.name} ke ${toTable.name}`);
  };

  const voidOpenOrder = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId && o.status === 'open');
    if (!order) return;

    setState((prev) => {
      const stockDelta: Record<string, number> = {};
      order.items.forEach((it) => {
        stockDelta[it.menuItemId] = (stockDelta[it.menuItemId] || 0) + it.quantity;
      });

      return {
        ...prev,
        menu: prev.menu.map((m) => ({
          ...m,
          stock: m.stock + (stockDelta[m.id] || 0),
        })),
        tables: prev.tables.map((t) =>
          t.activeOrderId === orderId ? { ...t, status: 'available', activeOrderId: undefined } : t
        ),
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'cancelled', updatedAt: new Date().toISOString() } : o
        ),
      };
    });

    if (cart.orderId === orderId) {
      setCart(EMPTY_CART);
    }

    notify(`Pesanan ${order.orderNumber} dibatalkan & stok dikembalikan`, 'info');
  };

  const saveOrder = (payload: SaveOrderPayload): Order => {
    const nowIso = new Date().toISOString();
    const existingOrder = payload.orderId
      ? state.orders.find((o) => o.id === payload.orderId && o.status === 'open')
      : undefined;

    const targetTable = payload.tableId
      ? state.tables.find((t) => t.id === payload.tableId)
      : undefined;

    const orderId = existingOrder ? existingOrder.id : generateId('ord');
    const orderNumber = existingOrder
      ? existingOrder.orderNumber
      : nextSequenceCode('WG', state.orders, 'orderNumber');

    const savedOrder: Order = {
      id: orderId,
      orderNumber,
      type: payload.type,
      tableId: payload.type === 'dine_in' ? targetTable?.id : undefined,
      tableName: payload.type === 'dine_in' ? targetTable?.name : undefined,
      customerName:
        payload.customerName.trim() ||
        (payload.type === 'dine_in' && targetTable ? `Tamu ${targetTable.name}` : 'Pelanggan Bungkus'),
      pax: payload.pax,
      items: payload.items.map((it) => ({ ...it })),
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      dpAmount: existingOrder ? existingOrder.dpAmount : payload.dpAmount || 0,
      status: 'open',
      createdAt: existingOrder ? existingOrder.createdAt : nowIso,
      updatedAt: nowIso,
    };

    const prevQtyByMenu: Record<string, number> = {};
    if (existingOrder) {
      existingOrder.items.forEach((it) => {
        prevQtyByMenu[it.menuItemId] = (prevQtyByMenu[it.menuItemId] || 0) + it.quantity;
      });
    }
    const nextQtyByMenu: Record<string, number> = {};
    savedOrder.items.forEach((it) => {
      nextQtyByMenu[it.menuItemId] = (nextQtyByMenu[it.menuItemId] || 0) + it.quantity;
    });

    setState((prev) => {
      const nextMenu = prev.menu.map((m) => {
        const diff = (nextQtyByMenu[m.id] || 0) - (prevQtyByMenu[m.id] || 0);
        if (diff === 0) return m;
        return { ...m, stock: Math.max(0, m.stock - diff) };
      });

      const nextOrders = existingOrder
        ? prev.orders.map((o) => (o.id === orderId ? savedOrder : o))
        : [savedOrder, ...prev.orders];

      const nextTables = prev.tables.map((t) => {
        if (payload.type === 'dine_in' && targetTable && t.id === targetTable.id) {
          return {
            ...t,
            status: 'occupied' as const,
            activeOrderId: orderId,
          };
        }
        return t;
      });

      return {
        ...prev,
        menu: nextMenu,
        orders: nextOrders,
        tables: nextTables,
      };
    });

    return savedOrder;
  };

  const settlePayment = (payload: SettlePaymentPayload): Order | null => {
    const order = state.orders.find((o) => o.id === payload.orderId && o.status === 'open');
    if (!order) return null;

    const nowIso = new Date().toISOString();
    const receiptNo = `INV-${new Date().getFullYear().toString().slice(-2)}${order.orderNumber.replace(/\D/g, '')}${
      payload.mode === 'split_items' ? `-S${Math.floor(Math.random() * 90 + 10)}` : ''
    }`;

    if (payload.mode === 'split_items' && payload.selectedItemQuantities) {
      const paidItems: OrderItem[] = [];
      const remainingItems: OrderItem[] = [];

      order.items.forEach((item) => {
        const payQty = Math.min(item.quantity, Math.max(0, payload.selectedItemQuantities?.[item.id] || 0));
        if (payQty > 0) {
          paidItems.push({ ...item, id: generateId('oi'), quantity: payQty });
        }
        const remQty = item.quantity - payQty;
        if (remQty > 0) {
          remainingItems.push({ ...item, quantity: remQty });
        }
      });

      if (paidItems.length === 0) return null;

      if (remainingItems.length === 0) {
        return settlePayment({
          ...payload,
          mode: 'full',
        });
      }

      const paidSubtotal = paidItems.reduce((s, it) => s + it.price * it.quantity, 0);
      const dpUsedHere = Math.min(order.dpAmount, paidSubtotal);
      const amountDue = Math.max(0, paidSubtotal - dpUsedHere);
      const change = payload.method === 'cash' ? Math.max(0, payload.amountPaid - amountDue) : 0;

      const splitPaidOrder: Order = {
        id: generateId('ord'),
        orderNumber: `${order.orderNumber}-P`,
        type: order.type,
        tableId: order.tableId,
        tableName: order.tableName,
        customerName: `${order.customerName} (Pisah Item)`,
        pax: order.pax,
        items: paidItems,
        discountType: 'nominal',
        discountValue: 0,
        dpAmount: dpUsedHere,
        status: 'paid',
        createdAt: order.createdAt,
        updatedAt: nowIso,
        payment: {
          receiptNumber: receiptNo,
          paidAt: nowIso,
          mode: 'split_items',
          method: payload.method,
          totalBeforeDp: paidSubtotal,
          dpDeducted: dpUsedHere,
          amountDue,
          amountPaid: payload.method === 'cash' ? payload.amountPaid : amountDue,
          change,
          referenceNote: payload.referenceNote,
        },
      };

      setState((prev) => {
        const nextCashFlows = [...prev.cashFlows];
        if (payload.method === 'cash' && amountDue > 0) {
          nextCashFlows.push({
            id: generateId('cf'),
            timestamp: nowIso,
            type: 'in',
            source: 'pos_sale',
            category: 'Penjualan Tunai (Split)',
            description: `${receiptNo} · ${order.tableName || 'Bungkus'} (${order.customerName})`,
            amount: amountDue,
            referenceId: splitPaidOrder.id,
          });
        }

        return {
          ...prev,
          orders: [
            splitPaidOrder,
            ...prev.orders.map((o) =>
              o.id === order.id
                ? {
                    ...o,
                    items: remainingItems,
                    dpAmount: Math.max(0, order.dpAmount - dpUsedHere),
                    updatedAt: nowIso,
                  }
                : o
            ),
          ],
          cashFlows: nextCashFlows,
        };
      });

      if (cart.orderId === order.id) {
        setCart((prev) => ({
          ...prev,
          items: remainingItems,
          dpAmount: Math.max(0, prev.dpAmount - dpUsedHere),
        }));
      }

      notify(`Pembayaran sebagian ${receiptNo} berhasil`);
      return splitPaidOrder;
    }

    const totals = calculateOrderTotals(
      order.items,
      order.discountType,
      order.discountValue,
      order.dpAmount
    );

    let paymentDetails: OrderPaymentDetails;
    const cashInEntries: CashFlowEntry[] = [];

    if (payload.mode === 'split_equal' && payload.splitParts && payload.splitParts.length > 0) {
      const totalPaid = payload.splitParts.reduce((s, p) => s + (p.cashReceived ?? p.amount), 0);
      const totalChange = payload.splitParts.reduce((s, p) => s + (p.change || 0), 0);

      paymentDetails = {
        receiptNumber: receiptNo,
        paidAt: nowIso,
        mode: 'split_equal',
        method: payload.splitParts[0].method,
        totalBeforeDp: totals.totalAfterDiscount,
        dpDeducted: totals.effectiveDp,
        amountDue: totals.remainingDue,
        amountPaid: totalPaid,
        change: totalChange,
        splitCount: payload.splitCount || payload.splitParts.length,
        splitParts: payload.splitParts,
      };

      const cashPartSum = payload.splitParts
        .filter((p) => p.method === 'cash')
        .reduce((s, p) => s + p.amount, 0);

      if (cashPartSum > 0) {
        cashInEntries.push({
          id: generateId('cf'),
          timestamp: nowIso,
          type: 'in',
          source: 'pos_sale',
          category: 'Penjualan Tunai (Split Bill)',
          description: `${receiptNo} · ${order.tableName || 'Bungkus'} (${order.customerName})`,
          amount: cashPartSum,
          referenceId: order.id,
        });
      }
    } else {
      const change =
        payload.method === 'cash' ? Math.max(0, payload.amountPaid - totals.remainingDue) : 0;

      paymentDetails = {
        receiptNumber: receiptNo,
        paidAt: nowIso,
        mode: 'full',
        method: payload.method,
        totalBeforeDp: totals.totalAfterDiscount,
        dpDeducted: totals.effectiveDp,
        amountDue: totals.remainingDue,
        amountPaid: payload.method === 'cash' ? payload.amountPaid : totals.remainingDue,
        change,
        referenceNote: payload.referenceNote,
      };

      if (payload.method === 'cash' && totals.remainingDue > 0) {
        cashInEntries.push({
          id: generateId('cf'),
          timestamp: nowIso,
          type: 'in',
          source: 'pos_sale',
          category: 'Penjualan Tunai',
          description: `${receiptNo} · ${order.tableName || 'Bungkus'} (${order.customerName})`,
          amount: totals.remainingDue,
          referenceId: order.id,
        });
      }
    }

    const completedOrder: Order = {
      ...order,
      status: 'paid',
      updatedAt: nowIso,
      payment: paymentDetails,
    };

    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === order.id ? completedOrder : o)),
      tables: prev.tables.map((t) =>
        t.activeOrderId === order.id
          ? { ...t, status: 'available', activeOrderId: undefined }
          : t
      ),
      cashFlows: [...prev.cashFlows, ...cashInEntries],
    }));

    if (cart.orderId === order.id) {
      setCart(EMPTY_CART);
    }

    notify(`Tagihan ${receiptNo} lunas!`);
    return completedOrder;
  };

  const updateMenuStock = (menuItemId: string, newStock: number) => {
    setState((prev) => ({
      ...prev,
      menu: prev.menu.map((m) =>
        m.id === menuItemId ? { ...m, stock: Math.max(0, newStock) } : m
      ),
    }));
  };

  const addMenuItem = (item: Omit<MenuItem, 'id'>) => {
    const newItem: MenuItem = {
      ...item,
      id: generateId('menu'),
    };
    setState((prev) => ({
      ...prev,
      menu: [...prev.menu, newItem],
    }));
    notify(`Menu "${newItem.name}" ditambahkan`);
  };

  const addPurchase: PosContextValue['addPurchase'] = (payload) => {
    const nowIso = new Date().toISOString();
    const purchaseId = generateId('pur');
    const purchaseNumber = nextSequenceCode('PO', state.purchases, 'purchaseNumber');

    const items: PurchaseItem[] = payload.items.map((it) => ({
      id: generateId('pi'),
      name: it.name.trim(),
      quantity: it.quantity,
      unit: it.unit,
      unitPrice: it.unitPrice,
      subtotal: Math.round(it.quantity * it.unitPrice),
    }));

    const totalAmount = items.reduce((s, it) => s + it.subtotal, 0);

    const record: PurchaseRecord = {
      id: purchaseId,
      purchaseNumber,
      date: payload.date,
      supplier: payload.supplier.trim(),
      items,
      totalAmount,
      fundingSource: payload.fundingSource,
      notes: payload.notes?.trim(),
      createdAt: nowIso,
    };

    setState((prev) => {
      const nextCashFlows = [...prev.cashFlows];
      if (payload.fundingSource === 'cash_drawer' && totalAmount > 0) {
        const previewNames = items
          .slice(0, 2)
          .map((i) => i.name)
          .join(', ');
        const suffix = items.length > 2 ? ` +${items.length - 2} item` : '';
        nextCashFlows.push({
          id: generateId('cf'),
          timestamp: nowIso,
          type: 'out',
          source: 'purchase',
          category: 'Kulakan Kas Laci',
          description: `${purchaseNumber} · ${record.supplier} (${previewNames}${suffix})`,
          amount: totalAmount,
          referenceId: purchaseId,
        });
      }

      return {
        ...prev,
        purchases: [record, ...prev.purchases],
        cashFlows: nextCashFlows,
      };
    });

    notify(
      payload.fundingSource === 'cash_drawer'
        ? `Kulakan ${purchaseNumber} dicatat & saldo kas laci terpotong`
        : `Kulakan ${purchaseNumber} dicatat (Kas Utama)`
    );

    return record;
  };

  const addManualCashFlow: PosContextValue['addManualCashFlow'] = (payload) => {
    const entry: CashFlowEntry = {
      id: generateId('cf'),
      timestamp: new Date().toISOString(),
      type: payload.type,
      source: 'manual',
      category: payload.category,
      description: payload.description.trim(),
      amount: Math.max(0, Math.round(payload.amount)),
    };

    setState((prev) => ({
      ...prev,
      cashFlows: [...prev.cashFlows, entry],
    }));

    notify(
      payload.type === 'in'
        ? `Kas masuk manual dicatat`
        : `Pengeluaran kas laci dicatat`
    );
  };

  const updateOpeningCash = (amount: number) => {
    setState((prev) => ({
      ...prev,
      openingCash: Math.max(0, Math.round(amount)),
    }));
    notify('Modal awal laci kasir diperbarui');
  };

  const closeShift: PosContextValue['closeShift'] = (payload) => {
    const expectedCash = cashSummary.expectedDrawerCash;
    const difference = payload.actualPhysicalCash - expectedCash;

    const record: ShiftClosingRecord = {
      id: generateId('shift'),
      closedAt: new Date().toISOString(),
      cashierName: payload.cashierName.trim() || 'Kasir Shift',
      openingCash: cashSummary.openingCash,
      totalCashIn: cashSummary.totalCashIn,
      totalCashOut: cashSummary.totalCashOut,
      expectedCash,
      actualPhysicalCash: payload.actualPhysicalCash,
      difference,
      notes: payload.notes?.trim(),
    };

    setState((prev) => ({
      ...prev,
      shiftClosings: [record, ...prev.shiftClosings],
    }));

    notify('Rekonsiliasi Tutup Shift tersimpan');
    return record;
  };

  const resetDemoData = async () => {
    setIsSyncing(true);
    try {
      let data: { state: PosState; health: CloudHealthInfo };
      if (runtimeModeRef.current === 'static') {
        data = await staticResetDemo();
      } else {
        const res = await fetch('/api/reset-demo', { method: 'POST' });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || !contentType.includes('application/json')) {
          runtimeModeRef.current = 'static';
          setRuntimeMode('static');
          data = await staticResetDemo();
        } else if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal mereset data demo');
        } else {
          data = (await res.json()) as { state: PosState; health: CloudHealthInfo };
        }
      }

      suppressNextSyncRef.current = true;
      setState(data.state);
      setCloudHealth(data.health);
      setCart(EMPTY_CART);
      setPaymentModalOrderId(null);
      setReceiptOrder(null);
      notify(
        runtimeModeRef.current === 'static'
          ? 'Data demo Warung Wedangan Gareng telah direset'
          : 'Data demo Warung Wedangan Gareng telah direset di cloud',
        'info'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal reset data demo';
      notify(msg, 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <PosContext.Provider
      value={{
        state,
        runtimeMode,
        isInitialLoading,
        isSyncing,
        cloudHealth,
        refreshCloudState,
        ownerToken,
        setOwnerToken,
        activeTab,
        setActiveTab,
        cart,
        setCart,
        loadTableOrderIntoCart,
        loadOrderIntoCart,
        startTakeawayCart,
        clearCart,
        paymentModalOrderId,
        openPaymentModal: (id) => setPaymentModalOrderId(id),
        closePaymentModal: () => setPaymentModalOrderId(null),
        receiptOrder,
        setReceiptOrder,
        openWalkInTable,
        createReservation,
        checkInReservation,
        cancelReservation,
        moveTable,
        voidOpenOrder,
        saveOrder,
        settlePayment,
        updateMenuStock,
        addMenuItem,
        addPurchase,
        addManualCashFlow,
        updateOpeningCash,
        closeShift,
        cashSummary,
        resetDemoData,
        toasts,
        notify,
      }}
    >
      {children}
    </PosContext.Provider>
  );
};

export function usePos() {
  const ctx = useContext(PosContext);
  if (!ctx) throw new Error('usePos must be used within PosProvider');
  return ctx;
}

export const MENU_CATEGORIES: MenuCategory[] = [
  'Nasi Kucing',
  'Sundukan & Sate',
  'Gorengan & Bakar',
  'Wedang & Minuman',
  'Paket Hemat',
];
