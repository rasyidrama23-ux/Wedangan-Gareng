import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Download,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { OwnerReportResponse, ReportPeriod } from '../utils/analytics';
import { usePos } from '../context/PosContext';
import {
  staticComputeOwnerReport,
  staticOwnerChangePin,
  staticOwnerSetupPin,
  staticOwnerStatus,
  staticOwnerVerifyPin,
} from '../services/staticFallback';
import { formatDateTime, formatRupiah, getTodayDateInput } from '../utils/format';

interface OwnerAuthStatus {
  pinConfigured: boolean;
  needsSetup: boolean;
  managedByEnv: boolean;
}

export const OwnerReportsView: React.FC = () => {
  const { state, runtimeMode, ownerToken, setOwnerToken, notify } = usePos();

  const [authStatus, setAuthStatus] = useState<OwnerAuthStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Report controls
  const [period, setPeriod] = useState<ReportPeriod>('daily');
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [customEnd, setCustomEnd] = useState<string>(getTodayDateInput());

  const [report, setReport] = useState<OwnerReportResponse | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Change PIN modal
  const [showChangePinModal, setShowChangePinModal] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [changePinError, setChangePinError] = useState<string | null>(null);

  const loadAuthStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      if (runtimeMode === 'static') {
        const data = await staticOwnerStatus();
        setAuthStatus(data);
        return;
      }
      const res = await fetch('/api/owner/status');
      const contentType = res.headers.get('content-type') || '';
      if (res.status === 404 || !contentType.includes('application/json')) {
        const data = await staticOwnerStatus();
        setAuthStatus(data);
        return;
      }
      if (!res.ok) throw new Error('Gagal memeriksa status PIN');
      const data = (await res.json()) as OwnerAuthStatus;
      setAuthStatus(data);
    } catch {
      const data = await staticOwnerStatus();
      setAuthStatus(data);
    } finally {
      setStatusLoading(false);
    }
  }, [runtimeMode]);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  const fetchReport = useCallback(async () => {
    if (!ownerToken) return;
    setReportLoading(true);
    setReportError(null);
    try {
      if (runtimeMode === 'static') {
        setReport(staticComputeOwnerReport(state, period, customStart, customEnd));
        return;
      }
      const params = new URLSearchParams({ period });
      if (period === 'custom') {
        params.set('startDate', customStart);
        params.set('endDate', customEnd);
      }
      const res = await fetch(`/api/owner/report?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${ownerToken}`,
        },
      });
      if (res.status === 401) {
        setOwnerToken(null);
        setAuthError('Sesi Owner berakhir. Masukkan PIN kembali.');
        return;
      }
      const contentType = res.headers.get('content-type') || '';
      if (res.status === 404 || !contentType.includes('application/json')) {
        setReport(staticComputeOwnerReport(state, period, customStart, customEnd));
        return;
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Gagal memuat laporan Owner');
      }
      const data = (await res.json()) as { report: OwnerReportResponse };
      setReport(data.report);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Gagal memuat laporan');
    } finally {
      setReportLoading(false);
    }
  }, [ownerToken, runtimeMode, state, period, customStart, customEnd, setOwnerToken]);

  useEffect(() => {
    if (ownerToken) {
      void fetchReport();
    }
  }, [ownerToken, fetchReport]);

  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!/^\d{4,8}$/.test(pinInput.trim())) {
      setAuthError('PIN harus berupa 4 sampai 8 digit angka.');
      return;
    }
    if (pinInput.trim() !== confirmPinInput.trim()) {
      setAuthError('Konfirmasi PIN tidak cocok.');
      return;
    }
    setAuthSubmitting(true);
    try {
      let token: string;
      if (runtimeMode === 'static') {
        token = await staticOwnerSetupPin(pinInput.trim());
      } else {
        const res = await fetch('/api/owner/setup-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: pinInput.trim() }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || !contentType.includes('application/json')) {
          token = await staticOwnerSetupPin(pinInput.trim());
        } else {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.error || 'Gagal membuat PIN Owner');
          }
          token = data.token;
        }
      }
      setOwnerToken(token);
      setPinInput('');
      setConfirmPinInput('');
      await loadAuthStatus();
      notify('PIN Owner berhasil dibuat dan laporan dibuka');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal membuat PIN');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!pinInput.trim()) {
      setAuthError('Masukkan PIN Owner.');
      return;
    }
    setAuthSubmitting(true);
    try {
      let token: string;
      if (runtimeMode === 'static') {
        const verified = await staticOwnerVerifyPin(pinInput.trim());
        if (!verified) throw new Error('PIN Owner tidak cocok.');
        token = verified;
      } else {
        const res = await fetch('/api/owner/verify-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: pinInput.trim() }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || !contentType.includes('application/json')) {
          const verified = await staticOwnerVerifyPin(pinInput.trim());
          if (!verified) throw new Error('PIN Owner tidak cocok.');
          token = verified;
        } else {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.error || 'PIN tidak valid');
          }
          token = data.token;
        }
      }
      setOwnerToken(token);
      setPinInput('');
      notify('Akses Laporan Owner dibuka');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verifikasi PIN gagal');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleChangePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePinError(null);
    if (!/^\d{4,8}$/.test(newPin.trim())) {
      setChangePinError('PIN baru harus 4 sampai 8 digit angka.');
      return;
    }
    if (newPin.trim() !== confirmNewPin.trim()) {
      setChangePinError('Konfirmasi PIN baru tidak cocok.');
      return;
    }
    try {
      if (runtimeMode === 'static') {
        const ok = await staticOwnerChangePin(currentPin.trim(), newPin.trim());
        if (!ok) throw new Error('PIN lama tidak cocok.');
      } else {
        const res = await fetch('/api/owner/change-pin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ownerToken}`,
          },
          body: JSON.stringify({
            currentPin: currentPin.trim(),
            newPin: newPin.trim(),
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || !contentType.includes('application/json')) {
          const ok = await staticOwnerChangePin(currentPin.trim(), newPin.trim());
          if (!ok) throw new Error('PIN lama tidak cocok.');
        } else {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.error || 'Gagal mengubah PIN');
          }
        }
      }
      setShowChangePinModal(false);
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      notify('PIN Owner berhasil diperbarui');
    } catch (err) {
      setChangePinError(err instanceof Error ? err.message : 'Gagal mengubah PIN');
    }
  };

  const handleDownloadCsv = () => {
    if (!report) return;
    const rows: string[][] = [
      ['Laporan Keuangan Owner - Warung Wedangan Gareng Solo'],
      ['Periode', `${report.startDate} s/d ${report.endDate}`],
      [],
      ['Ringkasan Laba Bersih'],
      ['Total Omzet Penjualan', String(report.summary.grossRevenue)],
      ['Total Diskon', String(report.summary.totalDiscount)],
      ['Total Kulakan (Kas Laci + Kas Utama)', String(report.summary.totalPurchases)],
      ['Pengeluaran Operasional Kas', String(report.summary.operationalExpenses)],
      ['Laba Bersih', String(report.summary.netProfit)],
      ['Margin Laba (%)', `${report.summary.profitMarginPercent}%`],
      ['Jumlah Transaksi Lunas', String(report.summary.transactionCount)],
      [],
      ['Rekap Berkala'],
      ['Periode', 'Transaksi', 'Omzet', 'Kulakan', 'Operasional', 'Laba Bersih'],
      ...report.series.map((s) => [
        s.label,
        String(s.transactionCount),
        String(s.revenue),
        String(s.purchases),
        String(s.operationalExpenses),
        String(s.netProfit),
      ]),
      [],
      ['Menu Terlaris'],
      ['Menu', 'Kategori', 'Qty Terjual', 'Omzet', 'Kontribusi (%)'],
      ...report.topMenu.map((m) => [
        m.name,
        m.category,
        String(m.quantitySold),
        String(m.revenue),
        `${m.sharePercent}%`,
      ]),
    ];

    const csvContent =
      '\uFEFF' +
      rows
        .map((cols) =>
          cols.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
        )
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-owner-wedangan-gareng-${report.startDate}-${report.endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('File CSV laporan Owner berhasil diunduh');
  };

  const maxChartValue = useMemo(() => {
    if (!report || report.series.length === 0) return 100000;
    const max = Math.max(
      ...report.series.map((s) => Math.max(s.revenue, s.purchases + s.operationalExpenses))
    );
    return max > 0 ? max : 100000;
  }, [report]);

  // PIN Lock Gate
  if (!ownerToken) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-stone-900 text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-stone-900">
                {authStatus?.needsSetup ? 'Atur PIN Owner Pertama Kali' : 'Akses Laporan Owner'}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {authStatus?.needsSetup
                  ? 'Buat PIN 4–8 digit untuk mengunci laporan omzet & laba bersih'
                  : 'Masukkan PIN Owner untuk membuka laporan keuangan warung'}
              </p>
            </div>
          </div>

          {statusLoading ? (
            <div className="py-8 text-center text-sm text-stone-500">
              Memeriksa status keamanan...
            </div>
          ) : authStatus?.needsSetup ? (
            <form onSubmit={handleSetupPin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  PIN Owner Baru (4–8 digit angka)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,8}"
                  maxLength={8}
                  required
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Contoh: 123456"
                  className="w-full px-4 py-3 min-h-[48px] rounded-xl border border-stone-300 font-mono text-lg tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-amber-600"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Konfirmasi PIN Owner
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,8}"
                  maxLength={8}
                  required
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ulangi PIN"
                  className="w-full px-4 py-3 min-h-[48px] rounded-xl border border-stone-300 font-mono text-lg tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>

              {authError && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 min-h-[48px] rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
              >
                {authSubmitting ? 'Menyimpan PIN...' : 'Simpan PIN & Buka Laporan'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyPin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  PIN Owner
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={12}
                  required
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="••••••"
                  className="w-full px-4 py-3 min-h-[48px] rounded-xl border border-stone-300 font-mono text-xl tracking-[0.35em] text-center focus:outline-none focus:ring-2 focus:ring-amber-600"
                  autoFocus
                />
              </div>

              {authError && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[48px] rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>{authSubmitting ? 'Memverifikasi...' : 'Buka Laporan Owner'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Controls & Period Filter Toolbar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg border border-stone-200">
            {(
              [
                ['daily', 'Harian (14 Hari)'],
                ['weekly', 'Mingguan (8 Mg)'],
                ['monthly', 'Bulanan (6 Bln)'],
                ['custom', 'Rentang Tanggal'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setPeriod(val)}
                className={`px-3 py-2 min-h-[38px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  period === val
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {period === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-stone-300 font-mono text-xs"
              />
              <span className="text-stone-500">s/d</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-stone-300 font-mono text-xs"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchReport()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reportLoading ? 'animate-spin' : ''}`} />
            <span>Perbarui</span>
          </button>

          <button
            type="button"
            disabled={!report}
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh CSV</span>
          </button>

          {!authStatus?.managedByEnv && (
            <button
              type="button"
              onClick={() => {
                setChangePinError(null);
                setShowChangePinModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-800 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Ubah PIN</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOwnerToken(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-stone-300 bg-white hover:bg-red-50 hover:border-red-300 hover:text-red-700 text-xs font-semibold text-stone-700 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Kunci</span>
          </button>
        </div>
      </div>

      {reportError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-800 font-medium">
          {reportError}
        </div>
      )}

      {reportLoading && !report ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white border border-stone-200 rounded-xl p-5 h-28 animate-pulse" />
          ))}
        </div>
      ) : report ? (
        <>
          {/* 4 KPI Cards: Profit & Loss Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-stone-500">Total Omzet Penjualan</p>
                <BarChart3 className="w-4 h-4 text-amber-700" />
              </div>
              <p className="text-2xl font-mono font-extrabold text-stone-900 mt-1 tabular-nums">
                {formatRupiah(report.summary.grossRevenue)}
              </p>
              <p className="text-xs text-stone-500 mt-1 tabular-nums">
                {report.summary.transactionCount} transaksi · Rata-rata{' '}
                {formatRupiah(report.summary.averageOrderValue)}
              </p>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs font-medium text-stone-500">Total Belanja Kulakan</p>
              <p className="text-2xl font-mono font-bold text-stone-900 mt-1 tabular-nums">
                {formatRupiah(report.summary.totalPurchases)}
              </p>
              <p className="text-xs text-stone-500 mt-1 tabular-nums">
                Kas Laci {formatRupiah(report.summary.purchasesCashDrawer)} · Kas Utama{' '}
                {formatRupiah(report.summary.purchasesMainCash)}
              </p>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs font-medium text-stone-500">Beban Operasional Kas</p>
              <p className="text-2xl font-mono font-bold text-red-700 mt-1 tabular-nums">
                {formatRupiah(report.summary.operationalExpenses)}
              </p>
              <p className="text-xs text-stone-500 mt-1 tabular-nums">
                Pengeluaran kas manual non-kulakan
              </p>
            </div>

            <div className="bg-stone-900 text-white rounded-xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-stone-300">Laba Bersih (Net Profit)</p>
                {report.summary.netProfit >= 0 ? (
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-red-400" />
                )}
              </div>
              <p
                className={`text-2xl font-mono font-extrabold mt-1 tabular-nums ${
                  report.summary.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatRupiah(report.summary.netProfit)}
              </p>
              <p className="text-xs text-stone-300 mt-1 tabular-nums">
                Margin Laba: {report.summary.profitMarginPercent}% · {report.summary.totalItemsSold} item terjual
              </p>
            </div>
          </div>

          {/* Periodic Revenue vs Expense Chart + Table */}
          <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Rekap Omzet &amp; Laba Bersih Berkala
                </h3>
                <p className="text-xs text-stone-500 tabular-nums">
                  Periode {report.startDate} s/d {report.endDate}
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-stone-700">
                  <span className="w-3 h-3 rounded-sm bg-amber-700 inline-block" />
                  Omzet
                </span>
                <span className="inline-flex items-center gap-1.5 text-stone-700">
                  <span className="w-3 h-3 rounded-sm bg-stone-400 inline-block" />
                  Kulakan &amp; Beban
                </span>
              </div>
            </div>

            {/* Clean CSS Bar Chart */}
            <div className="p-5 border-b border-stone-200 overflow-x-auto">
              <div className="min-w-[540px] flex items-end gap-3 h-48 pt-4">
                {report.series.map((pt) => {
                  const revPct = Math.round((pt.revenue / maxChartValue) * 100);
                  const cost = pt.purchases + pt.operationalExpenses;
                  const costPct = Math.round((cost / maxChartValue) * 100);
                  return (
                    <div key={pt.key} className="flex-1 flex flex-col items-center gap-2 min-w-[44px]">
                      <div className="w-full h-36 flex items-end justify-center gap-1">
                        <div
                          title={`Omzet ${pt.label}: ${formatRupiah(pt.revenue)}`}
                          style={{ height: `${Math.max(pt.revenue > 0 ? 6 : 2, revPct)}%` }}
                          className="w-3.5 sm:w-4 rounded-t bg-amber-700 transition-all"
                        />
                        <div
                          title={`Beban ${pt.label}: ${formatRupiah(cost)}`}
                          style={{ height: `${Math.max(cost > 0 ? 6 : 2, costPct)}%` }}
                          className="w-3.5 sm:w-4 rounded-t bg-stone-300 transition-all"
                        />
                      </div>
                      <span className="text-[10px] font-mono text-stone-600 truncate max-w-full">
                        {pt.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tabular Breakdown */}
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-stone-50 border-b border-stone-200 text-[11px] font-bold text-stone-600">
                  <tr>
                    <th className="py-2.5 px-4">Periode</th>
                    <th className="py-2.5 px-4 text-right">Transaksi</th>
                    <th className="py-2.5 px-4 text-right">Omzet</th>
                    <th className="py-2.5 px-4 text-right">Kulakan</th>
                    <th className="py-2.5 px-4 text-right">Operasional</th>
                    <th className="py-2.5 px-4 text-right">Laba Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-xs">
                  {[...report.series].reverse().map((pt) => (
                    <tr key={pt.key} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-4 font-semibold text-stone-900">{pt.label}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-stone-700">
                        {pt.transactionCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-stone-900">
                        {formatRupiah(pt.revenue)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-stone-600">
                        {formatRupiah(pt.purchases)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-stone-600">
                        {formatRupiah(pt.operationalExpenses)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums ${
                          pt.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {formatRupiah(pt.netProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2-Column Split: Top Selling Menu & Payment Methods */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Menu Terlaris & Kategori */}
            <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-stone-900">Peringkat Menu Terlaris</h3>
                  <p className="text-xs text-stone-500">
                    Berdasarkan jumlah porsi/tusuk terjual pada periode terpilih
                  </p>
                </div>
                <Award className="w-5 h-5 text-amber-700" />
              </div>

              {report.topMenu.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-500">
                  Belum ada penjualan menu pada rentang tanggal ini.
                </div>
              ) : (
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold text-stone-600">
                        <th className="py-2.5 px-4 w-10">#</th>
                        <th className="py-2.5 px-4">Nama Menu</th>
                        <th className="py-2.5 px-4 text-right">Terjual</th>
                        <th className="py-2.5 px-4 text-right">Omzet</th>
                        <th className="py-2.5 px-4 text-right">Porsi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-xs">
                      {report.topMenu.slice(0, 12).map((item, idx) => (
                        <tr key={item.menuItemId} className="hover:bg-stone-50/70">
                          <td className="py-2.5 px-4 font-mono font-bold text-stone-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-bold text-stone-900">{item.name}</p>
                            <p className="text-[11px] text-stone-500">{item.category}</p>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-stone-900 tabular-nums">
                            {item.quantitySold}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-stone-900 tabular-nums">
                            {formatRupiah(item.revenue)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-stone-600 tabular-nums">
                            {item.sharePercent}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Category Summary Footer */}
              {report.categoryBreakdown.length > 0 && (
                <div className="p-4 border-t border-stone-200 bg-stone-50 space-y-2.5">
                  <p className="text-xs font-bold text-stone-700">Kontribusi per Kategori</p>
                  <div className="space-y-2">
                    {report.categoryBreakdown.map((cat) => (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-stone-800">
                            {cat.category} ({cat.quantitySold} terjual)
                          </span>
                          <span className="font-mono font-bold text-stone-900 tabular-nums">
                            {formatRupiah(cat.revenue)} · {cat.sharePercent}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-stone-200 overflow-hidden">
                          <div
                            className="h-full bg-amber-700 rounded-full"
                            style={{ width: `${Math.min(100, cat.sharePercent)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Right: Payment Methods & Recent Settled Bills */}
            <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-stone-200">
                <h3 className="text-base font-bold text-stone-900">Analisis Metode Pembayaran</h3>
                <p className="text-xs text-stone-500">
                  Komposisi Tunai, QRIS, dan Transfer / Debit
                </p>
              </div>

              <div className="p-5 space-y-4 border-b border-stone-200">
                {report.paymentBreakdown.map((pm) => (
                  <div key={pm.method} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-bold text-stone-900">
                        {pm.label} <span className="font-normal text-stone-500">({pm.count}x)</span>
                      </span>
                      <span className="font-mono font-bold text-stone-900 tabular-nums">
                        {formatRupiah(pm.amount)} · {pm.sharePercent}%
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-stone-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pm.method === 'cash'
                            ? 'bg-emerald-600'
                            : pm.method === 'qris'
                            ? 'bg-amber-700'
                            : 'bg-stone-800'
                        }`}
                        style={{ width: `${Math.min(100, pm.sharePercent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="px-5 py-3 bg-stone-50 border-b border-stone-200">
                <p className="text-xs font-bold text-stone-800">
                  Transaksi Lunas Terbaru ({report.recentTransactions.length})
                </p>
              </div>

              <div className="divide-y divide-stone-100 overflow-y-auto max-h-72 flex-1">
                {report.recentTransactions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-stone-500">
                    Belum ada transaksi pada periode ini.
                  </div>
                ) : (
                  report.recentTransactions.map((tx) => (
                    <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-stone-900 truncate">
                          {tx.receiptNumber} · {tx.tableLabel}
                        </p>
                        <p className="text-[11px] text-stone-500 truncate">
                          {tx.customerName} · {tx.methodLabel} · {formatDateTime(tx.paidAt)}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-stone-900 tabular-nums shrink-0">
                        {formatRupiah(tx.totalAmount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </>
      ) : null}

      {/* Change PIN Modal */}
      {showChangePinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4">
          <div className="bg-white border border-stone-200 rounded-xl w-full max-w-sm overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Ubah PIN Owner</h3>
              <button
                type="button"
                onClick={() => setShowChangePinModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePinSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">PIN Lama</label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-stone-300 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  PIN Baru (4–8 digit)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2.5 rounded-lg border border-stone-300 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Konfirmasi PIN Baru
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  required
                  value={confirmNewPin}
                  onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2.5 rounded-lg border border-stone-300 font-mono text-sm"
                />
              </div>
              {changePinError && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {changePinError}
                </p>
              )}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowChangePinModal(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer"
                >
                  Simpan PIN Baru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
