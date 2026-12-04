import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createInitialPosState } from '../data/seedData';
import type {
  CashFlowEntry,
  CloudHealthInfo,
  MenuItem,
  Order,
  OrderPaymentDetails,
  PosState,
  PurchaseRecord,
  ReservationInfo,
  ShiftClosingRecord,
  TableItem,
} from '../types/pos';
import { computeOwnerReport, type OwnerReportResponse, type ReportPeriod } from '../utils/analytics';

const LOCAL_STORAGE_KEY = 'wedangan_gareng_solo_pos_v1';
const LOCAL_PIN_KEY = 'wedangan_gareng_owner_pin_hash_v1';

const STATIC_SCHEMA_SQL = `-- Jalankan skrip SQL ini di Supabase SQL Editor (Project Anda)
-- Jika menjalankan langsung dari GitHub Pages (tanpa backend Express), aktifkan juga RLS atau kebijakan akses sesuai kebutuhan.
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE IF NOT EXISTS pos_tables (id TEXT PRIMARY KEY, name TEXT NOT NULL, area TEXT NOT NULL, capacity INTEGER NOT NULL DEFAULT 4, status TEXT NOT NULL DEFAULT 'available', active_order_id TEXT, sort_order INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS reservations (id TEXT PRIMARY KEY, table_id TEXT NOT NULL REFERENCES pos_tables(id) ON DELETE CASCADE, customer_name TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '-', arrival_time TEXT NOT NULL, pax INTEGER NOT NULL DEFAULT 2, notes TEXT NOT NULL DEFAULT '', dp_amount INTEGER NOT NULL DEFAULT 0, dp_method TEXT NOT NULL DEFAULT 'cash', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE IF NOT EXISTS menu_items (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL, stock INTEGER NOT NULL DEFAULT 0, unit TEXT NOT NULL DEFAULT 'pcs', description TEXT);
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, order_number TEXT NOT NULL, type TEXT NOT NULL, table_id TEXT, table_name TEXT, customer_name TEXT NOT NULL, pax INTEGER, discount_type TEXT NOT NULL DEFAULT 'nominal', discount_value INTEGER NOT NULL DEFAULT 0, dp_amount INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'open', payment_json JSONB, paid_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE IF NOT EXISTS order_items (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, menu_item_id TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL, quantity INTEGER NOT NULL, note TEXT);
CREATE TABLE IF NOT EXISTS purchases (id TEXT PRIMARY KEY, purchase_number TEXT NOT NULL, date TEXT NOT NULL, supplier TEXT NOT NULL, total_amount INTEGER NOT NULL, funding_source TEXT NOT NULL, notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE IF NOT EXISTS purchase_items (id TEXT PRIMARY KEY, purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE, name TEXT NOT NULL, quantity NUMERIC NOT NULL, unit TEXT NOT NULL, unit_price INTEGER NOT NULL, subtotal INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cash_flows (id TEXT PRIMARY KEY, timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(), type TEXT NOT NULL, source TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL, amount INTEGER NOT NULL, reference_id TEXT);
CREATE TABLE IF NOT EXISTS shift_closings (id TEXT PRIMARY KEY, closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), cashier_name TEXT NOT NULL, opening_cash INTEGER NOT NULL, total_cash_in INTEGER NOT NULL, total_cash_out INTEGER NOT NULL, expected_cash INTEGER NOT NULL, actual_physical_cash INTEGER NOT NULL, difference INTEGER NOT NULL, notes TEXT);`;

function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  const dashMatch = trimmed.match(/^https?:\/\/(?:app\.)?supabase\.com\/dashboard\/project\/([a-z0-9-]+)(?:\/.*)?$/i);
  if (dashMatch && dashMatch[1]) {
    return `https://${dashMatch[1]}.supabase.co`;
  }
  return trimmed;
}

function getStaticSupabaseClient(): SupabaseClient | null {
  const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!rawUrl || !anonKey) return null;
  return createClient(normalizeSupabaseUrl(rawUrl), anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function loadLocalPosState(): PosState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createInitialPosState();
    const parsed = JSON.parse(raw) as PosState;
    if (!parsed || !Array.isArray(parsed.tables) || !Array.isArray(parsed.menu)) {
      return createInitialPosState();
    }
    return parsed;
  } catch {
    return createInitialPosState();
  }
}

function saveLocalPosState(nextState: PosState) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // ignore storage quota errors
  }
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPinBrowser(pin: string): Promise<string> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await sha256Hex(`${salt}:${pin}`);
  return `${salt}:${hash}`;
}

async function verifyPinBrowser(pin: string, stored: string): Promise<boolean> {
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = await sha256Hex(`${salt}:${pin}`);
  return actual === expected;
}

async function seedStaticSupabase(client: SupabaseClient) {
  await client.from('order_items').delete().neq('id', '');
  await client.from('orders').delete().neq('id', '');
  await client.from('reservations').delete().neq('id', '');
  await client.from('pos_tables').delete().neq('id', '');
  await client.from('menu_items').delete().neq('id', '');
  await client.from('purchase_items').delete().neq('id', '');
  await client.from('purchases').delete().neq('id', '');
  await client.from('cash_flows').delete().neq('id', '');
  await client.from('shift_closings').delete().neq('id', '');

  const seed = createInitialPosState();

  await client.from('pos_tables').insert(
    seed.tables.map((t, idx) => ({
      id: t.id,
      name: t.name,
      area: t.area,
      capacity: t.capacity,
      status: t.status,
      active_order_id: t.activeOrderId || null,
      sort_order: idx,
    }))
  );

  const resRows = seed.tables
    .filter((t) => t.reservation)
    .map((t) => ({
      id: t.reservation!.id,
      table_id: t.id,
      customer_name: t.reservation!.customerName,
      whatsapp: t.reservation!.whatsapp,
      arrival_time: t.reservation!.arrivalTime,
      pax: t.reservation!.pax,
      notes: t.reservation!.notes,
      dp_amount: t.reservation!.dpAmount,
      dp_method: t.reservation!.dpMethod,
      created_at: t.reservation!.createdAt,
    }));
  if (resRows.length > 0) await client.from('reservations').insert(resRows);

  await client.from('menu_items').insert(
    seed.menu.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      price: m.price,
      stock: m.stock,
      unit: m.unit,
      description: m.description || null,
    }))
  );

  await client.from('orders').insert(
    seed.orders.map((o) => ({
      id: o.id,
      order_number: o.orderNumber,
      type: o.type,
      table_id: o.tableId || null,
      table_name: o.tableName || null,
      customer_name: o.customerName,
      pax: o.pax ?? null,
      discount_type: o.discountType,
      discount_value: o.discountValue,
      dp_amount: o.dpAmount,
      status: o.status,
      payment_json: o.payment || null,
      paid_at: o.payment?.paidAt || null,
      created_at: o.createdAt,
      updated_at: o.updatedAt,
    }))
  );

  const orderItems = seed.orders.flatMap((o) =>
    o.items.map((it) => ({
      id: it.id,
      order_id: o.id,
      menu_item_id: it.menuItemId,
      name: it.name,
      price: it.price,
      quantity: it.quantity,
      note: it.note || null,
    }))
  );
  if (orderItems.length > 0) await client.from('order_items').insert(orderItems);

  await client.from('purchases').insert(
    seed.purchases.map((p) => ({
      id: p.id,
      purchase_number: p.purchaseNumber,
      date: p.date,
      supplier: p.supplier,
      total_amount: p.totalAmount,
      funding_source: p.fundingSource,
      notes: p.notes || null,
      created_at: p.createdAt,
    }))
  );

  const purItems = seed.purchases.flatMap((p) =>
    p.items.map((it) => ({
      id: it.id,
      purchase_id: p.id,
      name: it.name,
      quantity: it.quantity,
      unit: it.unit,
      unit_price: it.unitPrice,
      subtotal: it.subtotal,
    }))
  );
  if (purItems.length > 0) await client.from('purchase_items').insert(purItems);

  await client.from('cash_flows').insert(
    seed.cashFlows.map((c) => ({
      id: c.id,
      timestamp: c.timestamp,
      type: c.type,
      source: c.source,
      category: c.category,
      description: c.description,
      amount: c.amount,
      reference_id: c.referenceId || null,
    }))
  );

  await client
    .from('app_settings')
    .upsert({ key: 'opening_cash', value: String(seed.openingCash) }, { onConflict: 'key' });
}

export async function staticLoadState(): Promise<{ state: PosState; health: CloudHealthInfo }> {
  const client = getStaticSupabaseClient();
  if (!client) {
    return {
      state: loadLocalPosState(),
      health: {
        storageMode: 'preview_memory',
        supabaseConfigured: false,
        tablesReady: false,
        reason: 'missing_env',
        message:
          'Mode Hosting Statis (GitHub Pages): Data tersimpan di browser ini. Tambahkan VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY di GitHub Secrets jika ingin sinkronisasi Supabase.',
        sqlSchema: STATIC_SCHEMA_SQL,
      },
    };
  }

  try {
    const { count, error } = await client
      .from('pos_tables')
      .select('id', { count: 'exact', head: true });
    if (error) {
      return {
        state: loadLocalPosState(),
        health: {
          storageMode: 'preview_memory',
          supabaseConfigured: true,
          tablesReady: false,
          reason: 'missing_tables',
          message: `Supabase belum siap (${error.message}). Menggunakan penyimpanan lokal sementara.`,
          sqlSchema: STATIC_SCHEMA_SQL,
        },
      };
    }

    if ((count ?? 0) === 0) {
      await seedStaticSupabase(client);
    }

    const [
      tablesRes,
      resRes,
      menuRes,
      ordersRes,
      orderItemsRes,
      purRes,
      purItemsRes,
      cfRes,
      scRes,
      openingRes,
    ] = await Promise.all([
      client.from('pos_tables').select('*').order('sort_order', { ascending: true }),
      client.from('reservations').select('*'),
      client.from('menu_items').select('*'),
      client.from('orders').select('*').order('created_at', { ascending: false }),
      client.from('order_items').select('*'),
      client.from('purchases').select('*').order('created_at', { ascending: false }),
      client.from('purchase_items').select('*'),
      client.from('cash_flows').select('*').order('timestamp', { ascending: true }),
      client.from('shift_closings').select('*').order('closed_at', { ascending: false }),
      client.from('app_settings').select('value').eq('key', 'opening_cash').maybeSingle(),
    ]);

    const resByTable: Record<string, ReservationInfo> = {};
    (resRes.data || []).forEach((r) => {
      resByTable[r.table_id] = {
        id: r.id,
        customerName: r.customer_name,
        whatsapp: r.whatsapp,
        arrivalTime: r.arrival_time,
        pax: Number(r.pax),
        notes: r.notes || '',
        dpAmount: Number(r.dp_amount || 0),
        dpMethod: r.dp_method,
        createdAt: r.created_at,
      };
    });

    const tables: TableItem[] = (tablesRes.data || []).map((t) => ({
      id: t.id,
      name: t.name,
      area: t.area,
      capacity: Number(t.capacity),
      status: t.status,
      activeOrderId: t.active_order_id || undefined,
      reservation: resByTable[t.id],
    }));

    const menu: MenuItem[] = (menuRes.data || []).map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      price: Number(m.price),
      stock: Number(m.stock),
      unit: m.unit,
      description: m.description || undefined,
    }));

    const itemsByOrder: Record<string, Order['items']> = {};
    (orderItemsRes.data || []).forEach((it) => {
      if (!itemsByOrder[it.order_id]) itemsByOrder[it.order_id] = [];
      itemsByOrder[it.order_id].push({
        id: it.id,
        menuItemId: it.menu_item_id,
        name: it.name,
        price: Number(it.price),
        quantity: Number(it.quantity),
        note: it.note || undefined,
      });
    });

    const orders: Order[] = (ordersRes.data || []).map((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      type: o.type,
      tableId: o.table_id || undefined,
      tableName: o.table_name || undefined,
      customerName: o.customer_name,
      pax: o.pax != null ? Number(o.pax) : undefined,
      items: itemsByOrder[o.id] || [],
      discountType: o.discount_type,
      discountValue: Number(o.discount_value || 0),
      dpAmount: Number(o.dp_amount || 0),
      status: o.status,
      createdAt: o.created_at,
      updatedAt: o.updated_at,
      payment: (o.payment_json as OrderPaymentDetails | null) || undefined,
    }));

    const itemsByPur: Record<string, PurchaseRecord['items']> = {};
    (purItemsRes.data || []).forEach((it) => {
      if (!itemsByPur[it.purchase_id]) itemsByPur[it.purchase_id] = [];
      itemsByPur[it.purchase_id].push({
        id: it.id,
        name: it.name,
        quantity: Number(it.quantity),
        unit: it.unit,
        unitPrice: Number(it.unit_price),
        subtotal: Number(it.subtotal),
      });
    });

    const purchases: PurchaseRecord[] = (purRes.data || []).map((p) => ({
      id: p.id,
      purchaseNumber: p.purchase_number,
      date: p.date,
      supplier: p.supplier,
      items: itemsByPur[p.id] || [],
      totalAmount: Number(p.total_amount),
      fundingSource: p.funding_source,
      notes: p.notes || undefined,
      createdAt: p.created_at,
    }));

    const cashFlows: CashFlowEntry[] = (cfRes.data || []).map((c) => ({
      id: c.id,
      timestamp: c.timestamp,
      type: c.type,
      source: c.source,
      category: c.category,
      description: c.description,
      amount: Number(c.amount),
      referenceId: c.reference_id || undefined,
    }));

    const shiftClosings: ShiftClosingRecord[] = (scRes.data || []).map((sc) => ({
      id: sc.id,
      closedAt: sc.closed_at,
      cashierName: sc.cashier_name,
      openingCash: Number(sc.opening_cash),
      totalCashIn: Number(sc.total_cash_in),
      totalCashOut: Number(sc.total_cash_out),
      expectedCash: Number(sc.expected_cash),
      actualPhysicalCash: Number(sc.actual_physical_cash),
      difference: Number(sc.difference),
      notes: sc.notes || undefined,
    }));

    const openingCash = openingRes.data?.value ? Number(openingRes.data.value) : 300000;

    return {
      state: { tables, menu, orders, purchases, cashFlows, openingCash, shiftClosings },
      health: {
        storageMode: 'supabase',
        supabaseConfigured: true,
        tablesReady: true,
        message: 'Terhubung langsung ke proyek Supabase Anda.',
        sqlSchema: STATIC_SCHEMA_SQL,
      },
    };
  } catch {
    return {
      state: loadLocalPosState(),
      health: {
        storageMode: 'preview_memory',
        supabaseConfigured: true,
        tablesReady: false,
        reason: 'connection_error',
        message: 'Gagal mengakses Supabase dari browser. Menggunakan penyimpanan lokal sementara.',
        sqlSchema: STATIC_SCHEMA_SQL,
      },
    };
  }
}

export async function staticSaveState(nextState: PosState): Promise<void> {
  saveLocalPosState(nextState);
  const client = getStaticSupabaseClient();
  if (!client) return;

  await client.from('pos_tables').upsert(
    nextState.tables.map((t, idx) => ({
      id: t.id,
      name: t.name,
      area: t.area,
      capacity: t.capacity,
      status: t.status,
      active_order_id: t.activeOrderId || null,
      sort_order: idx,
    })),
    { onConflict: 'id' }
  );

  await client.from('reservations').delete().neq('id', '');
  const resRows = nextState.tables
    .filter((t) => t.reservation)
    .map((t) => ({
      id: t.reservation!.id,
      table_id: t.id,
      customer_name: t.reservation!.customerName,
      whatsapp: t.reservation!.whatsapp,
      arrival_time: t.reservation!.arrivalTime,
      pax: t.reservation!.pax,
      notes: t.reservation!.notes,
      dp_amount: t.reservation!.dpAmount,
      dp_method: t.reservation!.dpMethod,
      created_at: t.reservation!.createdAt,
    }));
  if (resRows.length > 0) await client.from('reservations').upsert(resRows, { onConflict: 'id' });

  await client.from('menu_items').upsert(
    nextState.menu.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      price: m.price,
      stock: m.stock,
      unit: m.unit,
      description: m.description || null,
    })),
    { onConflict: 'id' }
  );

  if (nextState.orders.length > 0) {
    await client.from('orders').upsert(
      nextState.orders.map((o) => ({
        id: o.id,
        order_number: o.orderNumber,
        type: o.type,
        table_id: o.tableId || null,
        table_name: o.tableName || null,
        customer_name: o.customerName,
        pax: o.pax ?? null,
        discount_type: o.discountType,
        discount_value: o.discountValue,
        dp_amount: o.dpAmount,
        status: o.status,
        payment_json: o.payment || null,
        paid_at: o.payment?.paidAt || null,
        created_at: o.createdAt,
        updated_at: o.updatedAt,
      })),
      { onConflict: 'id' }
    );
    await client
      .from('order_items')
      .delete()
      .in(
        'order_id',
        nextState.orders.map((o) => o.id)
      );
    const itemRows = nextState.orders.flatMap((o) =>
      o.items.map((it) => ({
        id: it.id,
        order_id: o.id,
        menu_item_id: it.menuItemId,
        name: it.name,
        price: it.price,
        quantity: it.quantity,
        note: it.note || null,
      }))
    );
    if (itemRows.length > 0) await client.from('order_items').upsert(itemRows, { onConflict: 'id' });
  }

  if (nextState.purchases.length > 0) {
    await client.from('purchases').upsert(
      nextState.purchases.map((p) => ({
        id: p.id,
        purchase_number: p.purchaseNumber,
        date: p.date,
        supplier: p.supplier,
        total_amount: p.totalAmount,
        funding_source: p.fundingSource,
        notes: p.notes || null,
        created_at: p.createdAt,
      })),
      { onConflict: 'id' }
    );
    const purItemRows = nextState.purchases.flatMap((p) =>
      p.items.map((it) => ({
        id: it.id,
        purchase_id: p.id,
        name: it.name,
        quantity: it.quantity,
        unit: it.unit,
        unit_price: it.unitPrice,
        subtotal: it.subtotal,
      }))
    );
    if (purItemRows.length > 0) {
      await client.from('purchase_items').upsert(purItemRows, { onConflict: 'id' });
    }
  }

  if (nextState.cashFlows.length > 0) {
    await client.from('cash_flows').upsert(
      nextState.cashFlows.map((c) => ({
        id: c.id,
        timestamp: c.timestamp,
        type: c.type,
        source: c.source,
        category: c.category,
        description: c.description,
        amount: c.amount,
        reference_id: c.referenceId || null,
      })),
      { onConflict: 'id' }
    );
  }

  if (nextState.shiftClosings.length > 0) {
    await client.from('shift_closings').upsert(
      nextState.shiftClosings.map((sc) => ({
        id: sc.id,
        closed_at: sc.closedAt,
        cashier_name: sc.cashierName,
        opening_cash: sc.openingCash,
        total_cash_in: sc.totalCashIn,
        total_cash_out: sc.totalCashOut,
        expected_cash: sc.expectedCash,
        actual_physical_cash: sc.actualPhysicalCash,
        difference: sc.difference,
        notes: sc.notes || null,
      })),
      { onConflict: 'id' }
    );
  }

  await client
    .from('app_settings')
    .upsert({ key: 'opening_cash', value: String(nextState.openingCash) }, { onConflict: 'key' });
}

export async function staticResetDemo(): Promise<{ state: PosState; health: CloudHealthInfo }> {
  const fresh = createInitialPosState();
  saveLocalPosState(fresh);
  const client = getStaticSupabaseClient();
  if (client) {
    try {
      await seedStaticSupabase(client);
    } catch {
      // ignore if supabase not writable
    }
  }
  return staticLoadState();
}

export async function staticOwnerStatus(): Promise<{
  pinConfigured: boolean;
  needsSetup: boolean;
  managedByEnv: boolean;
}> {
  const client = getStaticSupabaseClient();
  if (client) {
    const { data } = await client
      .from('app_settings')
      .select('value')
      .eq('key', 'owner_pin_hash')
      .maybeSingle();
    if (data?.value) {
      return { pinConfigured: true, needsSetup: false, managedByEnv: false };
    }
  }
  const localHash = localStorage.getItem(LOCAL_PIN_KEY);
  return {
    pinConfigured: Boolean(localHash),
    needsSetup: !localHash,
    managedByEnv: false,
  };
}

export async function staticOwnerSetupPin(pin: string): Promise<string> {
  const hashed = await hashPinBrowser(pin);
  localStorage.setItem(LOCAL_PIN_KEY, hashed);
  const client = getStaticSupabaseClient();
  if (client) {
    await client
      .from('app_settings')
      .upsert({ key: 'owner_pin_hash', value: hashed }, { onConflict: 'key' });
  }
  return `static_owner_${Date.now()}`;
}

export async function staticOwnerVerifyPin(pin: string): Promise<string | null> {
  let stored = localStorage.getItem(LOCAL_PIN_KEY);
  const client = getStaticSupabaseClient();
  if (client) {
    const { data } = await client
      .from('app_settings')
      .select('value')
      .eq('key', 'owner_pin_hash')
      .maybeSingle();
    if (data?.value) stored = data.value;
  }
  if (!stored) return null;
  const ok = await verifyPinBrowser(pin, stored);
  return ok ? `static_owner_${Date.now()}` : null;
}

export async function staticOwnerChangePin(currentPin: string, newPin: string): Promise<boolean> {
  const valid = await staticOwnerVerifyPin(currentPin);
  if (!valid) return false;
  await staticOwnerSetupPin(newPin);
  return true;
}

export function staticComputeOwnerReport(
  state: PosState,
  period: ReportPeriod,
  startDate?: string,
  endDate?: string
): OwnerReportResponse {
  return computeOwnerReport(state, period, startDate, endDate);
}
