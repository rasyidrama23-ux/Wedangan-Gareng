export type TableArea = 'Reguler' | 'Lesehan' | 'Teras';

export type TableStatus = 'available' | 'occupied' | 'reserved';

export type MenuCategory =
  | 'Nasi Kucing'
  | 'Sundukan & Sate'
  | 'Gorengan & Bakar'
  | 'Wedang & Minuman'
  | 'Paket Hemat';

export type PaymentMethod = 'cash' | 'qris' | 'transfer';

export type DiscountType = 'nominal' | 'percent';

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  price: number;
  stock: number;
  unit: string;
  description?: string;
}

export interface OrderItem {
  id: string;
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  note?: string;
}

export interface ReservationInfo {
  id: string;
  customerName: string;
  whatsapp: string;
  arrivalTime: string;
  pax: number;
  notes: string;
  dpAmount: number;
  dpMethod: PaymentMethod;
  createdAt: string;
}

export interface TableItem {
  id: string;
  name: string;
  area: TableArea;
  capacity: number;
  status: TableStatus;
  activeOrderId?: string;
  reservation?: ReservationInfo;
}

export interface PaymentSplitPart {
  label: string;
  method: PaymentMethod;
  amount: number;
  cashReceived?: number;
  change?: number;
  referenceNote?: string;
}

export interface OrderPaymentDetails {
  receiptNumber: string;
  paidAt: string;
  mode: 'full' | 'split_equal' | 'split_items';
  method: PaymentMethod;
  totalBeforeDp: number;
  dpDeducted: number;
  amountDue: number;
  amountPaid: number;
  change: number;
  referenceNote?: string;
  splitCount?: number;
  splitParts?: PaymentSplitPart[];
}

export interface Order {
  id: string;
  orderNumber: string;
  type: 'dine_in' | 'takeaway';
  tableId?: string;
  tableName?: string;
  customerName: string;
  pax?: number;
  items: OrderItem[];
  discountType: DiscountType;
  discountValue: number;
  dpAmount: number;
  status: 'open' | 'paid' | 'cancelled';
  createdAt: string;
  updatedAt: string;
  payment?: OrderPaymentDetails;
}

export interface PurchaseItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
}

export type PurchaseFundingSource = 'cash_drawer' | 'main_cash';

export interface PurchaseRecord {
  id: string;
  purchaseNumber: string;
  date: string;
  supplier: string;
  items: PurchaseItem[];
  totalAmount: number;
  fundingSource: PurchaseFundingSource;
  notes?: string;
  createdAt: string;
}

export type CashFlowType = 'in' | 'out';

export type CashFlowSource = 'pos_sale' | 'reservation_dp' | 'purchase' | 'manual';

export interface CashFlowEntry {
  id: string;
  timestamp: string;
  type: CashFlowType;
  source: CashFlowSource;
  category: string;
  description: string;
  amount: number;
  referenceId?: string;
}

export interface ShiftClosingRecord {
  id: string;
  closedAt: string;
  cashierName: string;
  openingCash: number;
  totalCashIn: number;
  totalCashOut: number;
  expectedCash: number;
  actualPhysicalCash: number;
  difference: number;
  notes?: string;
}

export type ActiveTab = 'tables' | 'pos' | 'payments' | 'purchases' | 'cashflow' | 'owner';

export interface CloudHealthInfo {
  storageMode: 'supabase' | 'preview_memory';
  supabaseConfigured: boolean;
  tablesReady: boolean;
  reason?: 'missing_env' | 'missing_tables' | 'connection_error';
  message: string;
  sqlSchema: string;
}

export interface PosState {
  tables: TableItem[];
  menu: MenuItem[];
  orders: Order[];
  purchases: PurchaseRecord[];
  cashFlows: CashFlowEntry[];
  openingCash: number;
  shiftClosings: ShiftClosingRecord[];
}
