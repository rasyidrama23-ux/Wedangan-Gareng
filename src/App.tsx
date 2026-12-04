import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Cloud,
  Coffee,
  CreditCard,
  LayoutGrid,
  Menu,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import { CashFlowView } from './components/CashFlowView';
import { OwnerReportsView } from './components/OwnerReportsView';
import { PaymentModal } from './components/PaymentModal';
import { PaymentsManagementView } from './components/PaymentsManagementView';
import { PosCashierView } from './components/PosCashierView';
import { PurchasesView } from './components/PurchasesView';
import { SupabaseSetupModal } from './components/SupabaseSetupModal';
import { TableManagementView } from './components/TableManagementView';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';
import { PosProvider, usePos } from './context/PosContext';
import { ActiveTab } from './types/pos';
import { formatRupiah } from './utils/format';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'tables', label: 'Manajemen Meja', icon: LayoutGrid },
  { id: 'pos', label: 'Kasir & Menu', icon: Store },
  { id: 'payments', label: 'Pembayaran & Struk', icon: CreditCard },
  { id: 'purchases', label: 'Pembelian & Kulakan', icon: ShoppingCart },
  { id: 'cashflow', label: 'Arus Kas & Cek Laci', icon: Wallet },
  { id: 'owner', label: 'Laporan Owner', icon: BarChart3 },
];

const PosShell: React.FC = () => {
  const {
    state,
    isInitialLoading,
    cloudHealth,
    activeTab,
    setActiveTab,
    cart,
    cashSummary,
    startTakeawayCart,
    resetDemoData,
    toasts,
  } = usePos();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [setupModalOpen, setSetupModalOpen] = useState(false);

  const openBillCount = useMemo(
    () => state.orders.filter((o) => o.status === 'open').length,
    [state.orders]
  );

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const handleNavClick = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-stone-900 flex">
      {/* Desktop Sidebar (Dark Charcoal + Warm Amber) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-72 bg-[#1C1917] text-stone-100 shrink-0 border-r border-stone-800 sticky top-0 h-screen">
        <div className="p-5 border-b border-stone-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-700 text-white flex items-center justify-center shrink-0">
              <Coffee className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight text-white leading-tight truncate">
                Wedangan Gareng
              </h1>
              <p className="text-xs text-amber-400 font-medium">Solo · Point of Sale</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const cartItemsTotal = cart.items.reduce((s, i) => s + i.quantity, 0);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 min-h-[48px] rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-amber-700 text-white'
                    : 'text-stone-300 hover:bg-stone-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'payments' && openBillCount > 0 && (
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      isActive ? 'text-amber-100' : 'text-amber-400'
                    }`}
                  >
                    {openBillCount}
                  </span>
                )}
                {item.id === 'pos' && cartItemsTotal > 0 && (
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      isActive ? 'text-amber-100' : 'text-amber-400'
                    }`}
                  >
                    {cartItemsTotal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Bottom: Drawer Snapshot, Cloud Setup & Demo Reset */}
        <div className="p-4 border-t border-stone-800 space-y-2.5 bg-[#151210]">
          <div className="px-3 py-2.5 rounded-xl bg-stone-900 border border-stone-800">
            <p className="text-[11px] font-medium text-stone-400">Saldo Kas Laci</p>
            <p className="font-mono text-base font-bold text-amber-400 tabular-nums mt-0.5">
              {formatRupiah(cashSummary.expectedDrawerCash)}
            </p>
          </div>
          {cloudHealth && cloudHealth.storageMode !== 'supabase' && (
            <button
              type="button"
              onClick={() => setSetupModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[40px] rounded-xl bg-amber-900/50 border border-amber-700/60 hover:bg-amber-800/60 text-amber-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Setup Supabase Cloud</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[40px] rounded-xl border border-stone-700 hover:border-stone-500 hover:bg-stone-800 text-stone-300 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Data Demo</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Nav */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-stone-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#1C1917] text-stone-100 flex flex-col h-full z-10">
            <div className="p-4 border-b border-stone-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-700 flex items-center justify-center">
                  <Coffee className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-white">Wedangan Gareng</p>
                  <p className="text-[11px] text-amber-400">Solo · POS</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-lg text-stone-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 min-h-[46px] rounded-xl text-sm font-semibold cursor-pointer ${
                      isActive ? 'bg-amber-700 text-white' : 'text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-stone-800 space-y-2.5">
              <div className="px-3 py-2 rounded-lg bg-stone-900 border border-stone-800">
                <p className="text-[11px] text-stone-400">Saldo Kas Laci</p>
                <p className="font-mono text-sm font-bold text-amber-400 tabular-nums">
                  {formatRupiah(cashSummary.expectedDrawerCash)}
                </p>
              </div>
              {cloudHealth && cloudHealth.storageMode !== 'supabase' && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setSetupModalOpen(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-amber-900/50 border border-amber-700/60 text-amber-200 text-xs font-semibold cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Setup Supabase Cloud</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setConfirmResetOpen(true);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-stone-700 text-stone-300 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Data Demo</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar */}
        <header className="bg-white border-b border-stone-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-base sm:text-lg font-extrabold text-stone-900 truncate">
              {currentNav.label}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-stone-500 font-medium whitespace-nowrap">
              Warung Wedangan Gareng - Solo
            </span>
            <button
              type="button"
              onClick={startTakeawayCart}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Pesanan Baru</span>
            </button>
          </div>
        </header>

        {/* Non-blocking Supabase Setup Notice when running in preview before Secrets/SQL */}
        {cloudHealth && cloudHealth.storageMode !== 'supabase' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <p className="text-amber-950 font-medium">
              {cloudHealth.message}
            </p>
            <button
              type="button"
              onClick={() => setSetupModalOpen(true)}
              className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Panduan Setup &amp; Salin SQL
            </button>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {isInitialLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="bg-white border border-stone-200 rounded-xl h-40 animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {activeTab === 'tables' && <TableManagementView />}
              {activeTab === 'pos' && <PosCashierView />}
              {activeTab === 'payments' && <PaymentsManagementView />}
              {activeTab === 'purchases' && <PurchasesView />}
              {activeTab === 'cashflow' && <CashFlowView />}
              {activeTab === 'owner' && <OwnerReportsView />}
            </>
          )}
        </main>
      </div>

      {/* Global Modals */}
      <PaymentModal />
      <ThermalReceiptModal />
      <SupabaseSetupModal open={setupModalOpen} onClose={() => setSetupModalOpen(false)} />

      {/* Confirm Reset Demo Modal */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-950/65 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <div>
              <h3 className="text-base font-bold text-stone-900">Reset Data Demo?</h3>
              <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                Seluruh transaksi penjualan, status meja, kulakan, dan mutasi kas di cloud akan
                dikembalikan ke data demo awal Warung Wedangan Gareng.
              </p>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2.5 min-h-[40px] rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  void resetDemoData();
                  setConfirmResetOpen(false);
                }}
                className="px-4 py-2.5 min-h-[40px] rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold cursor-pointer"
              >
                Ya, Reset Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[80] flex flex-col gap-2 max-w-sm">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold ${
                toast.tone === 'warning'
                  ? 'bg-amber-900 text-amber-50 border-amber-700'
                  : toast.tone === 'info'
                  ? 'bg-stone-800 text-stone-100 border-stone-700'
                  : 'bg-stone-900 text-white border-stone-700'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <PosProvider>
      <PosShell />
    </PosProvider>
  );
}
