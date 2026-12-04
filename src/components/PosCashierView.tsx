import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  MessageSquarePlus,
  Minus,
  PackagePlus,
  Plus,
  Save,
  Search,
  ShoppingBag,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { MENU_CATEGORIES, usePos } from '../context/PosContext';
import { MenuCategory, MenuItem } from '../types/pos';
import { calculateOrderTotals, formatRupiah, generateId } from '../utils/format';

const QUICK_ITEM_NOTES = ['Bakar kering', 'Es sedikit', 'Sambal pisah', 'Gula pisah', 'Hangat'];

export const PosCashierView: React.FC = () => {
  const {
    state,
    cart,
    setCart,
    clearCart,
    saveOrder,
    openPaymentModal,
    loadTableOrderIntoCart,
    updateMenuStock,
    addMenuItem,
    notify,
  } = usePos();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | MenuCategory>('all');
  const [editingNoteItemId, setEditingNoteItemId] = useState<string | null>(null);
  const [showStockModal, setShowStockModal] = useState(false);

  // Add new menu modal state
  const [newMenuName, setNewMenuName] = useState('');
  const [newMenuCat, setNewMenuCat] = useState<MenuCategory>('Nasi Kucing');
  const [newMenuPrice, setNewMenuPrice] = useState('');
  const [newMenuStock, setNewMenuStock] = useState('30');
  const [newMenuUnit, setNewMenuUnit] = useState('pcs');

  // Existing order item quantities (to compute true remaining stock accurately while editing an Open Bill)
  const savedOrderQtyMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (cart.orderId) {
      const existing = state.orders.find((o) => o.id === cart.orderId);
      if (existing) {
        existing.items.forEach((it) => {
          map[it.menuItemId] = (map[it.menuItemId] || 0) + it.quantity;
        });
      }
    }
    return map;
  }, [cart.orderId, state.orders]);

  const cartQtyMap = useMemo(() => {
    const map: Record<string, number> = {};
    cart.items.forEach((it) => {
      map[it.menuItemId] = (map[it.menuItemId] || 0) + it.quantity;
    });
    return map;
  }, [cart.items]);

  const getAvailableStockForMenu = (item: MenuItem) => {
    const savedQty = savedOrderQtyMap[item.id] || 0;
    const inCartQty = cartQtyMap[item.id] || 0;
    return item.stock + savedQty - inCartQty;
  };

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.menu.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [state.menu, selectedCategory, searchQuery]);

  const selectableTables = useMemo(() => {
    return state.tables.filter(
      (t) => t.status === 'available' || (t.status === 'occupied' && t.id === cart.tableId) || t.status === 'occupied'
    );
  }, [state.tables, cart.tableId]);

  const addItemToCart = (menuItem: MenuItem) => {
    const remaining = getAvailableStockForMenu(menuItem);
    if (remaining <= 0) {
      notify(`Stok ${menuItem.name} habis`, 'warning');
      return;
    }

    setCart((prev) => {
      // Group items without notes by menuItemId
      const existingIdx = prev.items.findIndex(
        (it) => it.menuItemId === menuItem.id && !it.note
      );
      if (existingIdx >= 0) {
        const updated = [...prev.items];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + 1,
        };
        return { ...prev, items: updated };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            id: generateId('oi'),
            menuItemId: menuItem.id,
            name: menuItem.name,
            price: menuItem.price,
            quantity: 1,
          },
        ],
      };
    });
  };

  const updateCartItemQty = (orderItemId: string, delta: number) => {
    const target = cart.items.find((it) => it.id === orderItemId);
    if (!target) return;

    if (delta > 0) {
      const menuItem = state.menu.find((m) => m.id === target.menuItemId);
      if (menuItem && getAvailableStockForMenu(menuItem) <= 0) {
        notify(`Stok ${menuItem.name} tidak mencukupi`, 'warning');
        return;
      }
    }

    setCart((prev) => ({
      ...prev,
      items: prev.items
        .map((it) => (it.id === orderItemId ? { ...it, quantity: it.quantity + delta } : it))
        .filter((it) => it.quantity > 0),
    }));
  };

  const removeCartItem = (orderItemId: string) => {
    setCart((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== orderItemId),
    }));
    if (editingNoteItemId === orderItemId) {
      setEditingNoteItemId(null);
    }
  };

  const updateCartItemNote = (orderItemId: string, note: string) => {
    setCart((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === orderItemId ? { ...it, note } : it)),
    }));
  };

  const totals = useMemo(
    () =>
      calculateOrderTotals(
        cart.items,
        cart.discountType,
        cart.discountValue,
        cart.dpAmount
      ),
    [cart.items, cart.discountType, cart.discountValue, cart.dpAmount]
  );

  const handleSaveOpenBill = () => {
    if (cart.items.length === 0) {
      notify('Tambahkan minimal 1 menu ke keranjang', 'warning');
      return;
    }
    if (cart.type === 'dine_in' && !cart.tableId) {
      notify('Pilih nomor meja terlebih dahulu atau ubah ke Bungkus', 'warning');
      return;
    }
    const saved = saveOrder({
      orderId: cart.orderId,
      type: cart.type,
      tableId: cart.tableId,
      customerName: cart.customerName,
      pax: cart.pax,
      items: cart.items,
      discountType: cart.discountType,
      discountValue: cart.discountValue,
      dpAmount: cart.dpAmount,
    });
    setCart((prev) => ({
      ...prev,
      orderId: saved.id,
      tableName: saved.tableName,
      customerName: saved.customerName,
    }));
    notify(
      saved.type === 'dine_in'
        ? `Open Bill ${saved.tableName} (${saved.orderNumber}) tersimpan`
        : `Pesanan Bungkus ${saved.orderNumber} tersimpan`
    );
  };

  const handlePayNow = () => {
    if (cart.items.length === 0) {
      notify('Keranjang masih kosong', 'warning');
      return;
    }
    if (cart.type === 'dine_in' && !cart.tableId) {
      notify('Pilih nomor meja terlebih dahulu atau ubah ke Bungkus', 'warning');
      return;
    }
    const saved = saveOrder({
      orderId: cart.orderId,
      type: cart.type,
      tableId: cart.tableId,
      customerName: cart.customerName,
      pax: cart.pax,
      items: cart.items,
      discountType: cart.discountType,
      discountValue: cart.discountValue,
      dpAmount: cart.dpAmount,
    });
    setCart((prev) => ({
      ...prev,
      orderId: saved.id,
      tableName: saved.tableName,
      customerName: saved.customerName,
    }));
    openPaymentModal(saved.id);
  };

  const handleTableSelectionChange = (tableId: string) => {
    if (!tableId) {
      setCart((prev) => ({
        ...prev,
        type: 'takeaway',
        tableId: undefined,
        tableName: undefined,
        orderId: undefined,
        dpAmount: 0,
        customerName: 'Pelanggan Bungkus',
      }));
      return;
    }

    const table = state.tables.find((t) => t.id === tableId);
    if (!table) return;

    if (table.status === 'occupied' && table.activeOrderId) {
      // Load existing open bill into cart
      loadTableOrderIntoCart(table.id);
    } else {
      setCart((prev) => ({
        ...prev,
        orderId: undefined,
        type: 'dine_in',
        tableId: table.id,
        tableName: table.name,
        customerName:
          prev.customerName === 'Pelanggan Bungkus' ? `Tamu ${table.name}` : prev.customerName,
        pax: prev.pax || 2,
        dpAmount: 0,
      }));
    }
  };

  const handleAddNewMenu = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseInt(newMenuPrice, 10) || 0;
    const stock = parseInt(newMenuStock, 10) || 0;
    if (!newMenuName.trim() || price <= 0) return;

    addMenuItem({
      name: newMenuName.trim(),
      category: newMenuCat,
      price,
      stock: Math.max(0, stock),
      unit: newMenuUnit.trim() || 'pcs',
    });
    setNewMenuName('');
    setNewMenuPrice('');
    setNewMenuStock('30');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Catalog */}
      <div className="xl:col-span-7 2xl:col-span-8 space-y-4">
        {/* Search & Stock Manager Bar */}
        <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nasi kucing, sate, gorengan, atau wedang..."
                className="w-full pl-10 pr-9 py-2.5 min-h-[44px] rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowStockModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PackagePlus className="w-4 h-4 text-amber-700" />
              <span>Atur Stok &amp; Menu</span>
            </button>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              Semua Menu ({state.menu.length})
            </button>
            {MENU_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-amber-700 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Menu Grid */}
        {filteredMenu.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
            <p className="text-base font-semibold text-stone-800">Menu tidak ditemukan</p>
            <p className="text-sm text-stone-500 mt-1">Coba kata kunci lain atau pilih kategori Semua Menu.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredMenu.map((item) => {
              const availableStock = getAvailableStockForMenu(item);
              const inCartCount = cartQtyMap[item.id] || 0;
              const isOutOfStock = availableStock <= 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => addItemToCart(item)}
                  className={`text-left bg-white border rounded-xl p-4 transition-all min-h-[132px] flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                    isOutOfStock
                      ? 'border-stone-200 opacity-55 cursor-not-allowed bg-stone-50'
                      : inCartCount > 0
                      ? 'border-amber-600 bg-amber-50/35 hover:bg-amber-50/70'
                      : 'border-stone-200 hover:border-amber-500 hover:bg-stone-50/70'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-stone-900 leading-snug">
                        {item.name}
                      </h3>
                      {inCartCount > 0 && (
                        <span className="font-mono text-xs font-bold text-amber-800 shrink-0 tabular-nums">
                          {inCartCount}x
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500 mt-1">
                      {item.category} ·{' '}
                      <span
                        className={`font-medium tabular-nums ${
                          isOutOfStock
                            ? 'text-red-600 font-semibold'
                            : availableStock <= 8
                            ? 'text-amber-700 font-semibold'
                            : 'text-stone-500'
                        }`}
                      >
                        {isOutOfStock ? 'Habis' : `Stok ${availableStock}`}
                      </span>
                    </p>
                  </div>

                  <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between">
                    <span className="font-mono text-base font-bold text-stone-900 tabular-nums">
                      {formatRupiah(item.price)}
                    </span>
                    <span
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors ${
                        isOutOfStock
                          ? 'bg-stone-200 text-stone-400'
                          : 'bg-stone-900 text-white'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Order Cart */}
      <div className="xl:col-span-5 2xl:col-span-4 bg-white border border-stone-200 rounded-xl flex flex-col xl:sticky xl:top-6 overflow-hidden">
        {/* Cart Header: Order Type & Table Selector */}
        <div className="p-4 border-b border-stone-200 space-y-3 bg-stone-50/70">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-stone-900">
                {cart.orderId ? `Open Bill · ${cart.tableName || 'Bungkus'}` : 'Pesanan Baru'}
              </h2>
              <p className="text-xs text-stone-500">
                {cart.dpAmount > 0
                  ? `Termasuk DP Reservasi ${formatRupiah(cart.dpAmount)}`
                  : 'Atur meja, item, dan catatan pesanan'}
              </p>
            </div>
            {cart.items.length > 0 && !cart.orderId && (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-semibold text-red-700 hover:text-red-800 px-2.5 py-1.5 rounded-lg hover:bg-red-50 cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>

          {/* Segmented Dine-in vs Takeaway */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-stone-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => {
                if (cart.type !== 'dine_in') {
                  const firstAvail = state.tables.find((t) => t.status === 'available');
                  setCart((prev) => ({
                    ...prev,
                    orderId: undefined,
                    type: 'dine_in',
                    tableId: firstAvail?.id,
                    tableName: firstAvail?.name,
                    customerName: firstAvail ? `Tamu ${firstAvail.name}` : 'Pelanggan Meja',
                    pax: 2,
                    dpAmount: 0,
                  }));
                }
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                cart.type === 'dine_in'
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>Makan di Tempat</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setCart((prev) => ({
                  ...prev,
                  orderId: undefined,
                  type: 'takeaway',
                  tableId: undefined,
                  tableName: undefined,
                  customerName: 'Pelanggan Bungkus',
                  dpAmount: 0,
                }))
              }
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                cart.type === 'takeaway'
                  ? 'bg-amber-700 text-white'
                  : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Bungkus / Takeaway</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {cart.type === 'dine_in' && (
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Pilih Meja
                </label>
                <select
                  value={cart.tableId || ''}
                  onChange={(e) => handleTableSelectionChange(e.target.value)}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600"
                >
                  <option value="">-- Pilih Meja --</option>
                  {selectableTables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.area}){t.status === 'occupied' ? ' · Terisi' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={cart.type === 'takeaway' ? 'sm:col-span-2' : ''}>
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Nama Pelanggan
              </label>
              <input
                type="text"
                value={cart.customerName}
                onChange={(e) => setCart((prev) => ({ ...prev, customerName: e.target.value }))}
                placeholder="Nama pelanggan..."
                className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white text-xs font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
          </div>
        </div>

        {/* Cart Items List */}
        <div className="divide-y divide-stone-100 max-h-[360px] overflow-y-auto">
          {cart.items.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-stone-700">Keranjang masih kosong</p>
              <p className="text-xs text-stone-500 mt-1">
                Ketuk menu wedangan di sebelah kiri untuk menambahkan ke pesanan.
              </p>
            </div>
          ) : (
            cart.items.map((item) => {
              const isEditingNote = editingNoteItemId === item.id;
              return (
                <div key={item.id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-stone-900 leading-snug">{item.name}</p>
                      <p className="text-xs font-mono text-stone-500 tabular-nums mt-0.5">
                        {formatRupiah(item.price)} / item
                      </p>
                    </div>
                    <p className="text-sm font-mono font-bold text-stone-900 tabular-nums shrink-0">
                      {formatRupiah(item.price * item.quantity)}
                    </p>
                  </div>

                  {item.note && !isEditingNote && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                      Catatan: {item.note}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateCartItemQty(item.id, -1)}
                        className="w-9 h-9 rounded-lg border border-stone-300 hover:bg-stone-100 flex items-center justify-center text-stone-800 cursor-pointer"
                        aria-label="Kurangi"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono text-sm font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartItemQty(item.id, 1)}
                        className="w-9 h-9 rounded-lg border border-stone-300 hover:bg-stone-100 flex items-center justify-center text-stone-800 cursor-pointer"
                        aria-label="Tambah"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingNoteItemId(isEditingNote ? null : item.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-medium cursor-pointer ${
                          isEditingNote || item.note
                            ? 'border-amber-400 bg-amber-50 text-amber-800'
                            : 'border-stone-200 text-stone-600 hover:bg-stone-100'
                        }`}
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        <span>Catatan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCartItem(item.id)}
                        className="w-9 h-9 rounded-lg border border-stone-200 hover:border-red-300 hover:bg-red-50 text-stone-500 hover:text-red-700 flex items-center justify-center cursor-pointer"
                        aria-label="Hapus item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditingNote && (
                    <div className="pt-1 space-y-2">
                      <input
                        type="text"
                        value={item.note || ''}
                        onChange={(e) => updateCartItemNote(item.id, e.target.value)}
                        placeholder="Misal: bakar kering, es sedikit, sambal pisah..."
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-600"
                        autoFocus
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_ITEM_NOTES.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => updateCartItemNote(item.id, chip)}
                            className="px-2 py-1 rounded bg-stone-100 hover:bg-stone-200 text-[11px] font-medium text-stone-700 cursor-pointer"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Discount & Totals */}
        <div className="p-4 border-t border-stone-200 bg-stone-50 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-700">Diskon</span>
            <div className="flex items-center gap-1.5">
              <div className="flex p-0.5 bg-stone-200 rounded-md">
                <button
                  type="button"
                  onClick={() =>
                    setCart((prev) => ({ ...prev, discountType: 'nominal', discountValue: 0 }))
                  }
                  className={`px-2 py-1 text-[11px] font-bold rounded cursor-pointer ${
                    cart.discountType === 'nominal' ? 'bg-white text-stone-900' : 'text-stone-600'
                  }`}
                >
                  Rp
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCart((prev) => ({ ...prev, discountType: 'percent', discountValue: 0 }))
                  }
                  className={`px-2 py-1 text-[11px] font-bold rounded cursor-pointer ${
                    cart.discountType === 'percent' ? 'bg-white text-stone-900' : 'text-stone-600'
                  }`}
                >
                  %
                </button>
              </div>
              <input
                type="number"
                min={0}
                max={cart.discountType === 'percent' ? 100 : undefined}
                value={cart.discountValue || ''}
                onChange={(e) =>
                  setCart((prev) => ({
                    ...prev,
                    discountValue: Math.max(0, parseInt(e.target.value, 10) || 0),
                  }))
                }
                placeholder="0"
                className="w-24 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-right font-mono text-xs font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
          </div>

          <div className="space-y-1.5 text-sm pt-2 border-t border-stone-200">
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
                <span>DP Reservasi</span>
                <span className="font-mono tabular-nums">-{formatRupiah(totals.effectiveDp)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-2 border-t border-stone-200">
              <span className="font-bold text-stone-900">
                {totals.effectiveDp > 0 ? 'Sisa Tagihan' : 'Total Tagihan'}
              </span>
              <span className="font-mono text-xl font-extrabold text-stone-900 tabular-nums">
                {formatRupiah(totals.remainingDue)}
              </span>
            </div>
          </div>

          {/* Two Primary Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleSaveOpenBill}
              disabled={cart.items.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl border-2 border-stone-900 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed text-stone-900 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>Simpan ke Meja (Open Bill)</span>
            </button>
            <button
              type="button"
              onClick={handlePayNow}
              disabled={cart.items.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>Bayar Sekarang</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal: Kelola Stok & Tambah Menu */}
      {showStockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900">Kelola Stok Harian &amp; Menu</h3>
                <p className="text-xs text-stone-500">Perbarui jumlah porsi tersedia atau tambah menu baru</p>
              </div>
              <button
                type="button"
                onClick={() => setShowStockModal(false)}
                className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <form onSubmit={handleAddNewMenu} className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-bold text-stone-800">Tambah Menu Baru</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newMenuName}
                    onChange={(e) => setNewMenuName(e.target.value)}
                    placeholder="Nama menu..."
                    className="lg:col-span-2 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs"
                  />
                  <select
                    value={newMenuCat}
                    onChange={(e) => setNewMenuCat(e.target.value as MenuCategory)}
                    className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs"
                  >
                    {MENU_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    min={500}
                    step={500}
                    value={newMenuPrice}
                    onChange={(e) => setNewMenuPrice(e.target.value)}
                    placeholder="Harga (Rp)"
                    className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={newMenuStock}
                      onChange={(e) => setNewMenuStock(e.target.value)}
                      placeholder="Stok"
                      className="w-full px-2.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={newMenuUnit}
                      onChange={(e) => setNewMenuUnit(e.target.value)}
                      placeholder="Sat"
                      className="w-16 px-2 py-2 rounded-lg border border-stone-300 bg-white text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    + Tambah ke Katalog
                  </button>
                </div>
              </form>

              <div className="border border-stone-200 rounded-xl divide-y divide-stone-100">
                {state.menu.map((item) => (
                  <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-900 truncate">{item.name}</p>
                      <p className="text-xs text-stone-500">
                        {item.category} · <span className="font-mono">{formatRupiah(item.price)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateMenuStock(item.id, Math.max(0, item.stock - 5))}
                        className="px-2.5 py-1.5 rounded border border-stone-300 text-xs font-mono hover:bg-stone-100 cursor-pointer"
                      >
                        -5
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={item.stock}
                        onChange={(e) => updateMenuStock(item.id, parseInt(e.target.value, 10) || 0)}
                        className="w-16 px-2 py-1.5 rounded border border-stone-300 text-center font-mono text-xs font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => updateMenuStock(item.id, item.stock + 10)}
                        className="px-2.5 py-1.5 rounded border border-stone-300 text-xs font-mono hover:bg-stone-100 cursor-pointer"
                      >
                        +10
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
