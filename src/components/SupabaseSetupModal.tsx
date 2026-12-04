import React, { useState } from 'react';
import { Check, Copy, Database, RefreshCw, X } from 'lucide-react';
import { usePos } from '../context/PosContext';

interface SupabaseSetupModalProps {
  open: boolean;
  onClose: () => void;
}

export const SupabaseSetupModal: React.FC<SupabaseSetupModalProps> = ({ open, onClose }) => {
  const { cloudHealth, runtimeMode, refreshCloudState, notify } = usePos();
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);

  if (!open || !cloudHealth) return null;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(cloudHealth.sqlSchema);
      setCopied(true);
      notify('Skrip SQL Supabase disalin ke clipboard');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      notify('Gagal menyalin otomatis, silakan blok teks SQL secara manual', 'warning');
    }
  };

  const handleRecheck = async () => {
    setChecking(true);
    await refreshCloudState();
    setChecking(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4">
      <div className="bg-white border border-stone-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50 shrink-0">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-amber-700" />
            <div>
              <h3 className="text-base font-bold text-stone-900">
                Hubungkan Proyek Supabase Anda
              </h3>
              <p className="text-xs text-stone-500">
                Status saat ini:{' '}
                {cloudHealth.storageMode === 'supabase'
                  ? 'Terhubung'
                  : runtimeMode === 'static'
                  ? 'Hosting Statis (Browser LocalStorage)'
                  : 'Mode Preview Sementara'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 leading-relaxed">
            {cloudHealth.message}
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-bold text-stone-800">
              {runtimeMode === 'static'
                ? 'Langkah 1 — Konfigurasi GitHub Secrets (Opsional untuk GitHub Pages)'
                : 'Langkah 1 — Tambahkan Secrets di Panel Pengaturan AI Studio'}
            </h4>
            {runtimeMode === 'static' ? (
              <>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Pada hosting statis <strong>GitHub Pages</strong>, data otomatis tersimpan aman di browser ini. Jika ingin sinkronisasi antar perangkat lewat Supabase, buka repositori GitHub Anda →{' '}
                  <strong>Settings → Secrets and variables → Actions</strong> lalu tambahkan:
                </p>
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 font-mono text-xs space-y-1 text-stone-800">
                  <p>VITE_SUPABASE_URL=https://kodeproyek.supabase.co</p>
                  <p>VITE_SUPABASE_ANON_KEY=eyJ... (Anon / Publishable Key dari Project Settings → API)</p>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Buka <strong>Project Settings → Data API / API Keys</strong> di Supabase, lalu salin{' '}
                  <strong>Project URL</strong> (berformat <code className="font-mono">https://xxxx.supabase.co</code>,{' '}
                  bukan link <code className="font-mono">supabase.com/dashboard/...</code>) dan{' '}
                  <strong>service_role</strong> key.
                </p>
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 font-mono text-xs space-y-1 text-stone-800">
                  <p>SUPABASE_URL=https://kodeproyek.supabase.co</p>
                  <p>SUPABASE_SERVICE_ROLE_KEY=eyJ... (Service Role Key dari Project Settings → API)</p>
                  <p className="text-stone-500">OWNER_PIN=123456 (opsional, atau buat langsung di tab Laporan Owner)</p>
                </div>
              </>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-stone-800">
                Langkah 2 — Jalankan Skrip SQL di Supabase SQL Editor
              </h4>
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin Skrip SQL'}</span>
              </button>
            </div>
            <pre className="bg-stone-900 text-stone-100 rounded-xl p-4 font-mono text-[11px] overflow-x-auto max-h-64 leading-relaxed">
              {cloudHealth.sqlSchema}
            </pre>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[42px] rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={checking}
            onClick={handleRecheck}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Memeriksa...' : 'Cek & Sinkronkan Supabase'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
