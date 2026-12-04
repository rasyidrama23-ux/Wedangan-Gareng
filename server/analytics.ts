import type { Order, PaymentMethod, PosState } from '../src/types/pos.ts';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface OwnerReportSeriesPoint {
  key: string;
  label: string;
  revenue: number;
  purchases: number;
  operationalExpenses: number;
  netProfit: number;
  transactionCount: number;
}

export interface OwnerTopMenuItem {
  menuItemId: string;
  name: string;
  category: string;
  quantitySold: number;
  revenue: number;
  sharePercent: number;
}

export interface OwnerCategoryBreakdown {
  category: string;
  quantitySold: number;
  revenue: number;
  sharePercent: number;
}

export interface OwnerPaymentBreakdown {
  method: PaymentMethod;
  label: string;
  amount: number;
  count: number;
  sharePercent: number;
}

export interface OwnerReportResponse {
  period: ReportPeriod;
  startDate: string;
  endDate: string;
  summary: {
    grossRevenue: number;
    totalDiscount: number;
    totalPurchases: number;
    purchasesCashDrawer: number;
    purchasesMainCash: number;
    operationalExpenses: number;
    netProfit: number;
    profitMarginPercent: number;
    transactionCount: number;
    totalItemsSold: number;
    averageOrderValue: number;
  };
  series: OwnerReportSeriesPoint[];
  topMenu: OwnerTopMenuItem[];
  categoryBreakdown: OwnerCategoryBreakdown[];
  paymentBreakdown: OwnerPaymentBreakdown[];
  recentTransactions: {
    id: string;
    receiptNumber: string;
    paidAt: string;
    customerName: string;
    tableLabel: string;
    methodLabel: string;
    totalAmount: number;
  }[];
}

// Format ISO timestamp to YYYY-MM-DD in Asia/Jakarta (WIB, UTC+7)
function toWibDateString(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate.slice(0, 10);
  const wibMs = d.getTime() + 7 * 60 * 60 * 1000;
  const wib = new Date(wibMs);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const day = String(wib.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getTodayWib(): string {
  return toWibDateString(new Date().toISOString());
}

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function getWeekStartMonday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return addDays(dateStr, diffToMon);
}

function formatShortIndoDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${String(d).padStart(2, '0')} ${months[(m - 1) % 12] || ''} ${y}`.trim();
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  return `${months[(m - 1) % 12] || ym} ${y}`;
}

export function resolveDefaultRange(
  period: ReportPeriod,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string } {
  const today = getTodayWib();
  if (period === 'custom' && customStart && customEnd) {
    return customStart <= customEnd
      ? { startDate: customStart, endDate: customEnd }
      : { startDate: customEnd, endDate: customStart };
  }
  if (period === 'daily') {
    return { startDate: addDays(today, -13), endDate: today };
  }
  if (period === 'weekly') {
    return { startDate: addDays(today, -55), endDate: today };
  }
  if (period === 'monthly') {
    const [y, m] = today.split('-').map(Number);
    const startDt = new Date(Date.UTC(y, m - 6, 1));
    const startDate = `${startDt.getUTCFullYear()}-${String(startDt.getUTCMonth() + 1).padStart(
      2,
      '0'
    )}-01`;
    return { startDate, endDate: today };
  }
  return { startDate: addDays(today, -13), endDate: today };
}

function getOrderRevenue(order: Order): { revenue: number; discount: number } {
  const subtotal = order.items.reduce((s, it) => s + it.price * it.quantity, 0);
  let discount = 0;
  if (order.discountType === 'percent') {
    discount = Math.round((subtotal * Math.max(0, Math.min(100, order.discountValue))) / 100);
  } else {
    discount = Math.max(0, Math.min(subtotal, order.discountValue));
  }
  const revenue = Math.max(0, subtotal - discount);
  return { revenue, discount };
}

export function computeOwnerReport(
  state: PosState,
  period: ReportPeriod,
  customStart?: string,
  customEnd?: string
): OwnerReportResponse {
  const { startDate, endDate } = resolveDefaultRange(period, customStart, customEnd);

  const menuCategoryById: Record<string, string> = {};
  state.menu.forEach((m) => {
    menuCategoryById[m.id] = m.category;
  });

  const paidOrders = state.orders.filter((o) => {
    if (o.status !== 'paid' || !o.payment) return false;
    const d = toWibDateString(o.payment.paidAt);
    return d >= startDate && d <= endDate;
  });

  const purchasesInRange = state.purchases.filter((p) => {
    const d = toWibDateString(p.date);
    return d >= startDate && d <= endDate;
  });

  const manualOpsOutInRange = state.cashFlows.filter((cf) => {
    if (cf.type !== 'out' || cf.source !== 'manual') return false;
    const d = toWibDateString(cf.timestamp);
    return d >= startDate && d <= endDate;
  });

  // Summary metrics
  let grossRevenue = 0;
  let totalDiscount = 0;
  let totalItemsSold = 0;

  const itemAgg: Record<
    string,
    { menuItemId: string; name: string; category: string; quantitySold: number; revenue: number }
  > = {};
  const catAgg: Record<string, { category: string; quantitySold: number; revenue: number }> = {};

  const payAgg: Record<PaymentMethod, { amount: number; count: number }> = {
    cash: { amount: 0, count: 0 },
    qris: { amount: 0, count: 0 },
    transfer: { amount: 0, count: 0 },
  };

  // Bucket accumulator
  const getBucketKey = (dateStr: string): string => {
    if (period === 'weekly') return getWeekStartMonday(dateStr);
    if (period === 'monthly') return dateStr.slice(0, 7);
    return dateStr;
  };

  const getBucketLabel = (key: string): string => {
    if (period === 'weekly') return `Mg ${formatShortIndoDate(key).slice(0, 6)}`;
    if (period === 'monthly') return formatMonthLabel(key);
    return formatShortIndoDate(key).slice(0, 6);
  };

  const buckets: Record<
    string,
    {
      key: string;
      label: string;
      revenue: number;
      purchases: number;
      operationalExpenses: number;
      transactionCount: number;
    }
  > = {};

  // Pre-seed buckets so time series has no missing gaps
  if (period === 'daily' || period === 'custom') {
    let cursor = startDate;
    let guard = 0;
    while (cursor <= endDate && guard < 90) {
      buckets[cursor] = {
        key: cursor,
        label: getBucketLabel(cursor),
        revenue: 0,
        purchases: 0,
        operationalExpenses: 0,
        transactionCount: 0,
      };
      cursor = addDays(cursor, 1);
      guard += 1;
    }
  } else if (period === 'weekly') {
    let cursor = getWeekStartMonday(startDate);
    const endMon = getWeekStartMonday(endDate);
    let guard = 0;
    while (cursor <= endMon && guard < 30) {
      buckets[cursor] = {
        key: cursor,
        label: getBucketLabel(cursor),
        revenue: 0,
        purchases: 0,
        operationalExpenses: 0,
        transactionCount: 0,
      };
      cursor = addDays(cursor, 7);
      guard += 1;
    }
  } else if (period === 'monthly') {
    const [sy, sm] = startDate.split('-').map(Number);
    const [ey, em] = endDate.split('-').map(Number);
    let cy = sy;
    let cm = sm;
    let guard = 0;
    while ((cy < ey || (cy === ey && cm <= em)) && guard < 24) {
      const k = `${cy}-${String(cm).padStart(2, '0')}`;
      buckets[k] = {
        key: k,
        label: getBucketLabel(k),
        revenue: 0,
        purchases: 0,
        operationalExpenses: 0,
        transactionCount: 0,
      };
      cm += 1;
      if (cm > 12) {
        cm = 1;
        cy += 1;
      }
      guard += 1;
    }
  }

  const ensureBucket = (dateStr: string) => {
    const key = getBucketKey(dateStr);
    if (!buckets[key]) {
      buckets[key] = {
        key,
        label: getBucketLabel(key),
        revenue: 0,
        purchases: 0,
        operationalExpenses: 0,
        transactionCount: 0,
      };
    }
    return buckets[key];
  };

  paidOrders.forEach((order) => {
    const { revenue, discount } = getOrderRevenue(order);
    grossRevenue += revenue;
    totalDiscount += discount;

    const paidDate = toWibDateString(order.payment!.paidAt);
    const bucket = ensureBucket(paidDate);
    bucket.revenue += revenue;
    bucket.transactionCount += 1;

    // Item & category aggregation (allocate discount proportionally if any)
    const rawItemsSum = order.items.reduce((s, i) => s + i.price * i.quantity, 0);
    const ratio = rawItemsSum > 0 ? revenue / rawItemsSum : 1;

    order.items.forEach((it) => {
      totalItemsSold += it.quantity;
      const itemRev = Math.round(it.price * it.quantity * ratio);
      const cat = menuCategoryById[it.menuItemId] || 'Lainnya';

      if (!itemAgg[it.menuItemId]) {
        itemAgg[it.menuItemId] = {
          menuItemId: it.menuItemId,
          name: it.name,
          category: cat,
          quantitySold: 0,
          revenue: 0,
        };
      }
      itemAgg[it.menuItemId].quantitySold += it.quantity;
      itemAgg[it.menuItemId].revenue += itemRev;

      if (!catAgg[cat]) {
        catAgg[cat] = { category: cat, quantitySold: 0, revenue: 0 };
      }
      catAgg[cat].quantitySold += it.quantity;
      catAgg[cat].revenue += itemRev;
    });

    // Payment method aggregation
    const p = order.payment!;
    if (p.splitParts && p.splitParts.length > 0) {
      p.splitParts.forEach((part) => {
        payAgg[part.method].amount += part.amount;
        payAgg[part.method].count += 1;
      });
      if (p.dpDeducted > 0) {
        payAgg.cash.amount += p.dpDeducted;
      }
    } else {
      payAgg[p.method].amount += p.amountDue;
      payAgg[p.method].count += 1;
      if (p.dpDeducted > 0) {
        payAgg.cash.amount += p.dpDeducted;
      }
    }
  });

  let totalPurchases = 0;
  let purchasesCashDrawer = 0;
  let purchasesMainCash = 0;

  purchasesInRange.forEach((pur) => {
    totalPurchases += pur.totalAmount;
    if (pur.fundingSource === 'cash_drawer') purchasesCashDrawer += pur.totalAmount;
    else purchasesMainCash += pur.totalAmount;

    const bucket = ensureBucket(toWibDateString(pur.date));
    bucket.purchases += pur.totalAmount;
  });

  let operationalExpenses = 0;
  manualOpsOutInRange.forEach((cf) => {
    operationalExpenses += cf.amount;
    const bucket = ensureBucket(toWibDateString(cf.timestamp));
    bucket.operationalExpenses += cf.amount;
  });

  const netProfit = grossRevenue - totalPurchases - operationalExpenses;
  const profitMarginPercent =
    grossRevenue > 0 ? Math.round((netProfit / grossRevenue) * 1000) / 10 : 0;

  const series: OwnerReportSeriesPoint[] = Object.values(buckets)
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((b) => ({
      ...b,
      netProfit: b.revenue - b.purchases - b.operationalExpenses,
    }));

  const topMenu: OwnerTopMenuItem[] = Object.values(itemAgg)
    .sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue)
    .map((item) => ({
      ...item,
      sharePercent: grossRevenue > 0 ? Math.round((item.revenue / grossRevenue) * 1000) / 10 : 0,
    }));

  const categoryBreakdown: OwnerCategoryBreakdown[] = Object.values(catAgg)
    .sort((a, b) => b.revenue - a.revenue)
    .map((cat) => ({
      ...cat,
      sharePercent: grossRevenue > 0 ? Math.round((cat.revenue / grossRevenue) * 1000) / 10 : 0,
    }));

  const totalPayAmount = payAgg.cash.amount + payAgg.qris.amount + payAgg.transfer.amount;
  const paymentBreakdown: OwnerPaymentBreakdown[] = (
    [
      ['cash', 'Tunai (Cash)'],
      ['qris', 'QRIS'],
      ['transfer', 'Transfer / Debit'],
    ] as const
  ).map(([m, label]) => ({
    method: m,
    label,
    amount: payAgg[m].amount,
    count: payAgg[m].count,
    sharePercent:
      totalPayAmount > 0 ? Math.round((payAgg[m].amount / totalPayAmount) * 1000) / 10 : 0,
  }));

  const recentTransactions = [...paidOrders]
    .sort(
      (a, b) =>
        new Date(b.payment!.paidAt).getTime() - new Date(a.payment!.paidAt).getTime()
    )
    .slice(0, 50)
    .map((o) => {
      const p = o.payment!;
      const { revenue } = getOrderRevenue(o);
      const methodLabel =
        p.mode === 'split_equal'
          ? `Split ${p.splitCount}x`
          : p.mode === 'split_items'
          ? `Pisah Item (${p.method.toUpperCase()})`
          : p.method === 'cash'
          ? 'Tunai'
          : p.method === 'qris'
          ? 'QRIS'
          : 'Transfer / Debit';
      return {
        id: o.id,
        receiptNumber: p.receiptNumber,
        paidAt: p.paidAt,
        customerName: o.customerName,
        tableLabel: o.tableName || 'Bungkus',
        methodLabel,
        totalAmount: revenue,
      };
    });

  return {
    period,
    startDate,
    endDate,
    summary: {
      grossRevenue,
      totalDiscount,
      totalPurchases,
      purchasesCashDrawer,
      purchasesMainCash,
      operationalExpenses,
      netProfit,
      profitMarginPercent,
      transactionCount: paidOrders.length,
      totalItemsSold,
      averageOrderValue:
        paidOrders.length > 0 ? Math.round(grossRevenue / paidOrders.length) : 0,
    },
    series,
    topMenu,
    categoryBreakdown,
    paymentBreakdown,
    recentTransactions,
  };
}
