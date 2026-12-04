import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createInitialPosState } from '../src/data/seedData.ts';
import type {
  CashFlowEntry,
  MenuItem,
  Order,
  OrderPaymentDetails,
  PosState,
  PurchaseRecord,
  ReservationInfo,
  ShiftClosingRecord,
  TableItem,
} from '../src/types/pos.ts';
import { SUPABASE_SCHEMA_SQL } from './supabaseSchema.ts';

export type StorageMode = 'supabase' | 'preview_memory';

export interface CloudHealthStatus {
  storageMode: StorageMode;
  supabaseConfigured: boolean;
  tablesReady: boolean;
  reason?: 'missing_env' | 'missing_tables' | 'connection_error';
  message: string;
  sqlSchema: string;
}

class PosCloudStore {
  private memoryState: PosState = createInitialPosState();
  private memorySettings: Record<string, string> = {};
  private cachedClient: SupabaseClient | null = null;
  private cachedCredsKey = '';

  private normalizeSupabaseUrl(rawUrl: string): { url: string; wasDashboardUrl: boolean } {
    const trimmed = rawUrl.trim().replace(/\/+$/, '');
    const dashMatch = trimmed.match(/^https?:\/\/(?:app\.)?supabase\.com\/dashboard\/project\/([a-z0-9-]+)(?:\/.*)?$/i);
    if (dashMatch && dashMatch[1]) {
      return { url: `https://${dashMatch[1]}.supabase.co`, wasDashboardUrl: true };
    }
    return { url: trimmed, wasDashboardUrl: false };
  }

  private sanitizeSupabaseError(rawMessage: string): string {
    const lower = rawMessage.toLowerCase();
    if (lower.includes('<!doctype') || lower.includes('<html') || lower.includes('supabase studio')) {
      return 'SUPABASE_URL masih mengarah ke halaman web/dashboard, bukan Project API URL. Gunakan URL berformat https://<id-proyek>.supabase.co dari menu Project Settings → API.';
    }
    return rawMessage.length > 220 ? `${rawMessage.slice(0, 220)}...` : rawMessage;
  }

  private getSupabaseClient(): SupabaseClient | null {
    const rawUrl = process.env.SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!rawUrl || !key) {
      return null;
    }
    const { url } = this.normalizeSupabaseUrl(rawUrl);
    const credsKey = `${url}::${key}`;
    if (!this.cachedClient || this.cachedCredsKey !== credsKey) {
      this.cachedClient = createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
      this.cachedCredsKey = credsKey;
    }
    return this.cachedClient;
  }

  async getHealth(): Promise<CloudHealthStatus> {
    const client = this.getSupabaseClient();
    if (!client) {
      return {
        storageMode: 'preview_memory',
        supabaseConfigured: false,
        tablesReady: false,
        reason: 'missing_env',
        message:
          'Variabel SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum diisi di panel Secrets. Aplikasi berjalan di mode preview sementara.',
        sqlSchema: SUPABASE_SCHEMA_SQL,
      };
    }

    try {
      const { error } = await client.from('pos_tables').select('id').limit(1);
      if (error) {
        const lowerMsg = error.message.toLowerCase();
        const isMissingTable =
          error.code === '42P01' ||
          lowerMsg.includes('does not exist') ||
          lowerMsg.includes('schema cache') ||
          lowerMsg.includes('could not find the table');

        return {
          storageMode: 'preview_memory',
          supabaseConfigured: true,
          tablesReady: false,
          reason: isMissingTable ? 'missing_tables' : 'connection_error',
          message: isMissingTable
            ? 'Kredensial Supabase terdeteksi, namun tabel database belum dibuat. Salin dan jalankan skrip SQL di Supabase SQL Editor.'
            : `Gagal terhubung ke Supabase: ${this.sanitizeSupabaseError(error.message)}`,
          sqlSchema: SUPABASE_SCHEMA_SQL,
        };
      }

      return {
        storageMode: 'supabase',
        supabaseConfigured: true,
        tablesReady: true,
        message: 'Terhubung ke basis data Supabase Anda.',
        sqlSchema: SUPABASE_SCHEMA_SQL,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      return {
        storageMode: 'preview_memory',
        supabaseConfigured: true,
        tablesReady: false,
        reason: 'connection_error',
        message: `Gagal terhubung ke Supabase: ${this.sanitizeSupabaseError(msg)}`,
        sqlSchema: SUPABASE_SCHEMA_SQL,
      };
    }
  }

  private async isSupabaseReady(): Promise<SupabaseClient | null> {
    const health = await this.getHealth();
    if (health.storageMode === 'supabase') {
      return this.getSupabaseClient();
    }
    return null;
  }

  async getSetting(key: string): Promise<string | null> {
    const client = await this.isSupabaseReady();
    if (!client) {
      return this.memorySettings[key] ?? null;
    }
    const { data, error } = await client
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) {
      throw new Error(`Gagal membaca pengaturan: ${error.message}`);
    }
    return data?.value ?? null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    const client = await this.isSupabaseReady();
    if (!client) {
      this.memorySettings[key] = value;
      return;
    }
    const { error } = await client
      .from('app_settings')
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) {
      throw new Error(`Gagal menyimpan pengaturan: ${error.message}`);
    }
  }

  async seedSupabase(client: SupabaseClient, preservePinHash: boolean): Promise<void> {
    const existingPin = preservePinHash
      ? await client
          .from('app_settings')
          .select('value')
          .eq('key', 'owner_pin_hash')
          .maybeSingle()
      : null;

    // Clear existing rows in dependency order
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

    // Insert tables
    const tableRows = seed.tables.map((t, idx) => ({
      id: t.id,
      name: t.name,
      area: t.area,
      capacity: t.capacity,
      status: t.status,
      active_order_id: t.activeOrderId || null,
      sort_order: idx,
    }));
    if (tableRows.length > 0) {
      const { error } = await client.from('pos_tables').insert(tableRows);
      if (error) throw new Error(`Seed tables failed: ${error.message}`);
    }

    // Insert reservations
    const reservationRows = seed.tables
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
    if (reservationRows.length > 0) {
      const { error } = await client.from('reservations').insert(reservationRows);
      if (error) throw new Error(`Seed reservations failed: ${error.message}`);
    }

    // Insert menu items
    const menuRows = seed.menu.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      price: m.price,
      stock: m.stock,
      unit: m.unit,
      description: m.description || null,
    }));
    if (menuRows.length > 0) {
      const { error } = await client.from('menu_items').insert(menuRows);
      if (error) throw new Error(`Seed menu failed: ${error.message}`);
    }

    // Insert orders & order_items
    const orderRows = seed.orders.map((o) => ({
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
    }));
    if (orderRows.length > 0) {
      const { error } = await client.from('orders').insert(orderRows);
      if (error) throw new Error(`Seed orders failed: ${error.message}`);
    }

    const orderItemRows = seed.orders.flatMap((o) =>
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
    if (orderItemRows.length > 0) {
      const { error } = await client.from('order_items').insert(orderItemRows);
      if (error) throw new Error(`Seed order items failed: ${error.message}`);
    }

    // Insert purchases & purchase_items
    const purchaseRows = seed.purchases.map((p) => ({
      id: p.id,
      purchase_number: p.purchaseNumber,
      date: p.date,
      supplier: p.supplier,
      total_amount: p.totalAmount,
      funding_source: p.fundingSource,
      notes: p.notes || null,
      created_at: p.createdAt,
    }));
    if (purchaseRows.length > 0) {
      const { error } = await client.from('purchases').insert(purchaseRows);
      if (error) throw new Error(`Seed purchases failed: ${error.message}`);
    }

    const purchaseItemRows = seed.purchases.flatMap((p) =>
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
    if (purchaseItemRows.length > 0) {
      const { error } = await client.from('purchase_items').insert(purchaseItemRows);
      if (error) throw new Error(`Seed purchase items failed: ${error.message}`);
    }

    // Insert cash_flows
    const cfRows = seed.cashFlows.map((c) => ({
      id: c.id,
      timestamp: c.timestamp,
      type: c.type,
      source: c.source,
      category: c.category,
      description: c.description,
      amount: c.amount,
      reference_id: c.referenceId || null,
    }));
    if (cfRows.length > 0) {
      const { error } = await client.from('cash_flows').insert(cfRows);
      if (error) throw new Error(`Seed cash flows failed: ${error.message}`);
    }

    // Opening cash setting
    await client
      .from('app_settings')
      .upsert(
        { key: 'opening_cash', value: String(seed.openingCash), updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      );

    if (preservePinHash && existingPin?.data?.value) {
      await client.from('app_settings').upsert(
        {
          key: 'owner_pin_hash',
          value: existingPin.data.value,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );
    }
  }

  async getState(): Promise<{ state: PosState; health: CloudHealthStatus }> {
    const health = await this.getHealth();
    if (health.storageMode !== 'supabase') {
      return { state: this.memoryState, health };
    }

    const client = this.getSupabaseClient()!;

    // Check if empty (first-time clean cloud seed)
    const { count: tableCount, error: countErr } = await client
      .from('pos_tables')
      .select('id', { count: 'exact', head: true });
    if (countErr) {
      throw new Error(`Gagal memeriksa tabel Supabase: ${countErr.message}`);
    }
    if ((tableCount ?? 0) === 0) {
      await this.seedSupabase(client, true);
    }

    const [
      tablesRes,
      reservationsRes,
      menuRes,
      ordersRes,
      orderItemsRes,
      purchasesRes,
      purchaseItemsRes,
      cashFlowsRes,
      shiftClosingsRes,
      openingSettingRes,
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

    const firstErr =
      tablesRes.error ||
      reservationsRes.error ||
      menuRes.error ||
      ordersRes.error ||
      orderItemsRes.error ||
      purchasesRes.error ||
      purchaseItemsRes.error ||
      cashFlowsRes.error ||
      shiftClosingsRes.error;

    if (firstErr) {
      throw new Error(`Gagal memuat data Supabase: ${firstErr.message}`);
    }

    const resByTable: Record<string, ReservationInfo> = {};
    (reservationsRes.data || []).forEach((r) => {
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

    const itemsByPurchase: Record<string, PurchaseRecord['items']> = {};
    (purchaseItemsRes.data || []).forEach((it) => {
      if (!itemsByPurchase[it.purchase_id]) itemsByPurchase[it.purchase_id] = [];
      itemsByPurchase[it.purchase_id].push({
        id: it.id,
        name: it.name,
        quantity: Number(it.quantity),
        unit: it.unit,
        unitPrice: Number(it.unit_price),
        subtotal: Number(it.subtotal),
      });
    });

    const purchases: PurchaseRecord[] = (purchasesRes.data || []).map((p) => ({
      id: p.id,
      purchaseNumber: p.purchase_number,
      date: p.date,
      supplier: p.supplier,
      items: itemsByPurchase[p.id] || [],
      totalAmount: Number(p.total_amount),
      fundingSource: p.funding_source,
      notes: p.notes || undefined,
      createdAt: p.created_at,
    }));

    const cashFlows: CashFlowEntry[] = (cashFlowsRes.data || []).map((c) => ({
      id: c.id,
      timestamp: c.timestamp,
      type: c.type,
      source: c.source,
      category: c.category,
      description: c.description,
      amount: Number(c.amount),
      referenceId: c.reference_id || undefined,
    }));

    const shiftClosings: ShiftClosingRecord[] = (shiftClosingsRes.data || []).map((sc) => ({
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

    const openingCash = openingSettingRes.data?.value
      ? Number(openingSettingRes.data.value)
      : 300000;

    return {
      state: {
        tables,
        menu,
        orders,
        purchases,
        cashFlows,
        openingCash,
        shiftClosings,
      },
      health,
    };
  }

  async resetDemo(): Promise<{ state: PosState; health: CloudHealthStatus }> {
    const client = await this.isSupabaseReady();
    if (!client) {
      this.memoryState = createInitialPosState();
      return { state: this.memoryState, health: await this.getHealth() };
    }
    await this.seedSupabase(client, true);
    return this.getState();
  }

  async saveFullSnapshot(nextState: PosState): Promise<void> {
    const client = await this.isSupabaseReady();
    if (!client) {
      this.memoryState = nextState;
      return;
    }

    // Cleanly persist incremental/normalized updates via upsert + sync
    // 1. Tables
    const tableRows = nextState.tables.map((t, idx) => ({
      id: t.id,
      name: t.name,
      area: t.area,
      capacity: t.capacity,
      status: t.status,
      active_order_id: t.activeOrderId || null,
      sort_order: idx,
    }));
    if (tableRows.length > 0) {
      const { error } = await client.from('pos_tables').upsert(tableRows, { onConflict: 'id' });
      if (error) throw new Error(`Sync pos_tables error: ${error.message}`);
    }

    // 2. Reservations (sync current active reservations)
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
    if (resRows.length > 0) {
      const { error } = await client.from('reservations').upsert(resRows, { onConflict: 'id' });
      if (error) throw new Error(`Sync reservations error: ${error.message}`);
    }

    // 3. Menu items
    const menuRows = nextState.menu.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      price: m.price,
      stock: m.stock,
      unit: m.unit,
      description: m.description || null,
    }));
    if (menuRows.length > 0) {
      const { error } = await client.from('menu_items').upsert(menuRows, { onConflict: 'id' });
      if (error) throw new Error(`Sync menu_items error: ${error.message}`);
    }

    // 4. Orders & order_items
    if (nextState.orders.length > 0) {
      const orderRows = nextState.orders.map((o) => ({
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
      }));
      const { error: ordErr } = await client.from('orders').upsert(orderRows, { onConflict: 'id' });
      if (ordErr) throw new Error(`Sync orders error: ${ordErr.message}`);

      // Sync order_items cleanly
      const orderIds = nextState.orders.map((o) => o.id);
      await client
        .from('order_items')
        .delete()
        .in('order_id', orderIds);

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
      if (itemRows.length > 0) {
        const { error: itemErr } = await client
          .from('order_items')
          .upsert(itemRows, { onConflict: 'id' });
        if (itemErr) throw new Error(`Sync order_items error: ${itemErr.message}`);
      }
    }

    // 5. Purchases & purchase_items
    if (nextState.purchases.length > 0) {
      const purRows = nextState.purchases.map((p) => ({
        id: p.id,
        purchase_number: p.purchaseNumber,
        date: p.date,
        supplier: p.supplier,
        total_amount: p.totalAmount,
        funding_source: p.fundingSource,
        notes: p.notes || null,
        created_at: p.createdAt,
      }));
      const { error: purErr } = await client.from('purchases').upsert(purRows, { onConflict: 'id' });
      if (purErr) throw new Error(`Sync purchases error: ${purErr.message}`);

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
        const { error: piErr } = await client
          .from('purchase_items')
          .upsert(purItemRows, { onConflict: 'id' });
        if (piErr) throw new Error(`Sync purchase_items error: ${piErr.message}`);
      }
    }

    // 6. Cash flows
    if (nextState.cashFlows.length > 0) {
      const cfRows = nextState.cashFlows.map((c) => ({
        id: c.id,
        timestamp: c.timestamp,
        type: c.type,
        source: c.source,
        category: c.category,
        description: c.description,
        amount: c.amount,
        reference_id: c.referenceId || null,
      }));
      const { error: cfErr } = await client.from('cash_flows').upsert(cfRows, { onConflict: 'id' });
      if (cfErr) throw new Error(`Sync cash_flows error: ${cfErr.message}`);
    }

    // 7. Shift closings
    if (nextState.shiftClosings.length > 0) {
      const scRows = nextState.shiftClosings.map((sc) => ({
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
      }));
      const { error: scErr } = await client
        .from('shift_closings')
        .upsert(scRows, { onConflict: 'id' });
      if (scErr) throw new Error(`Sync shift_closings error: ${scErr.message}`);
    }

    // 8. Opening cash setting
    await this.setSetting('opening_cash', String(nextState.openingCash));
  }
}

export const posStore = new PosCloudStore();
