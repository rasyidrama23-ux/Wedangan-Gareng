import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { PosState } from './src/types/pos.ts';
import { computeOwnerReport, type ReportPeriod } from './server/analytics.ts';
import {
  hashPin,
  issueOwnerToken,
  requireOwnerAuth,
  verifyPinAgainstHash,
  verifyPinAgainstPlaintext,
} from './server/auth.ts';
import { posStore } from './server/store.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

// Health & Supabase setup status
app.get('/api/health', async (_req, res) => {
  try {
    const health = await posStore.getHealth();
    res.json(health);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    res.status(500).json({ error: message });
  }
});

// Load full POS state from Supabase (or preview fallback)
app.get('/api/state', async (_req, res) => {
  try {
    const data = await posStore.getState();
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memuat data POS';
    res.status(500).json({ error: message });
  }
});

// Persist POS state snapshot to Supabase
app.put('/api/state', async (req, res) => {
  try {
    const body = req.body as Partial<PosState> | undefined;
    if (
      !body ||
      !Array.isArray(body.tables) ||
      !Array.isArray(body.menu) ||
      !Array.isArray(body.orders) ||
      !Array.isArray(body.purchases) ||
      !Array.isArray(body.cashFlows) ||
      typeof body.openingCash !== 'number'
    ) {
      res.status(400).json({ error: 'Format payload state POS tidak valid.' });
      return;
    }

    const normalized: PosState = {
      tables: body.tables,
      menu: body.menu,
      orders: body.orders,
      purchases: body.purchases,
      cashFlows: body.cashFlows,
      openingCash: body.openingCash,
      shiftClosings: Array.isArray(body.shiftClosings) ? body.shiftClosings : [],
    };

    await posStore.saveFullSnapshot(normalized);
    const health = await posStore.getHealth();
    res.json({ ok: true, health });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan data ke cloud';
    res.status(500).json({ error: message });
  }
});

// Reset demo data cleanly in Supabase
app.post('/api/reset-demo', async (_req, res) => {
  try {
    const data = await posStore.resetDemo();
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mereset data demo';
    res.status(500).json({ error: message });
  }
});

// Owner PIN Auth Status
app.get('/api/owner/status', async (_req, res) => {
  try {
    const envPin = process.env.OWNER_PIN?.trim();
    if (envPin) {
      res.json({
        pinConfigured: true,
        needsSetup: false,
        managedByEnv: true,
      });
      return;
    }
    const storedHash = await posStore.getSetting('owner_pin_hash');
    res.json({
      pinConfigured: Boolean(storedHash),
      needsSetup: !storedHash,
      managedByEnv: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memeriksa status PIN Owner';
    res.status(500).json({ error: message });
  }
});

// One-time inline Owner PIN Setup (only when OWNER_PIN env is unset and no hash exists)
app.post('/api/owner/setup-pin', async (req, res) => {
  try {
    const envPin = process.env.OWNER_PIN?.trim();
    if (envPin) {
      res.status(403).json({
        error: 'PIN Owner sudah diatur melalui variabel lingkungan server.',
      });
      return;
    }
    const existingHash = await posStore.getSetting('owner_pin_hash');
    if (existingHash) {
      res.status(403).json({
        error: 'PIN Owner sudah diklaim sebelumnya. Silakan masukkan PIN untuk masuk.',
      });
      return;
    }

    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^\d{4,8}$/.test(pin)) {
      res.status(400).json({ error: 'PIN harus berupa 4 hingga 8 digit angka.' });
      return;
    }

    const hashed = hashPin(pin);
    await posStore.setSetting('owner_pin_hash', hashed);
    const session = issueOwnerToken();
    res.json({ ok: true, ...session });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan PIN Owner';
    res.status(500).json({ error: message });
  }
});

// Verify Owner PIN and issue in-memory Bearer token
app.post('/api/owner/verify-pin', async (req, res) => {
  try {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!pin) {
      res.status(400).json({ error: 'Masukkan PIN Owner terlebih dahulu.' });
      return;
    }

    const envPin = process.env.OWNER_PIN?.trim();
    if (envPin) {
      if (!verifyPinAgainstPlaintext(pin, envPin)) {
        res.status(401).json({ error: 'PIN Owner tidak sesuai.' });
        return;
      }
      const session = issueOwnerToken();
      res.json({ ok: true, ...session });
      return;
    }

    const storedHash = await posStore.getSetting('owner_pin_hash');
    if (!storedHash) {
      res.status(400).json({ error: 'PIN Owner belum dibuat. Buat PIN terlebih dahulu.' });
      return;
    }

    if (!verifyPinAgainstHash(pin, storedHash)) {
      res.status(401).json({ error: 'PIN Owner tidak sesuai.' });
      return;
    }

    const session = issueOwnerToken();
    res.json({ ok: true, ...session });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memverifikasi PIN';
    res.status(500).json({ error: message });
  }
});

// Change Owner PIN (protected)
app.post('/api/owner/change-pin', requireOwnerAuth, async (req, res) => {
  try {
    const envPin = process.env.OWNER_PIN?.trim();
    if (envPin) {
      res.status(403).json({
        error: 'PIN dikelola melalui Secrets server (OWNER_PIN) dan tidak dapat diubah dari UI.',
      });
      return;
    }

    const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
    if (!/^\d{4,8}$/.test(newPin)) {
      res.status(400).json({ error: 'PIN baru harus 4 hingga 8 digit angka.' });
      return;
    }

    const storedHash = await posStore.getSetting('owner_pin_hash');
    if (!storedHash || !verifyPinAgainstHash(currentPin, storedHash)) {
      res.status(401).json({ error: 'PIN lama tidak sesuai.' });
      return;
    }

    await posStore.setSetting('owner_pin_hash', hashPin(newPin));
    res.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengubah PIN Owner';
    res.status(500).json({ error: message });
  }
});

// Owner Analytics Report (protected by Bearer token)
app.get('/api/owner/report', requireOwnerAuth, async (req, res) => {
  try {
    const rawPeriod = String(req.query.period || 'daily');
    const period: ReportPeriod =
      rawPeriod === 'weekly' || rawPeriod === 'monthly' || rawPeriod === 'custom'
        ? rawPeriod
        : 'daily';

    const startDate =
      typeof req.query.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.startDate)
        ? req.query.startDate
        : undefined;
    const endDate =
      typeof req.query.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.endDate)
        ? req.query.endDate
        : undefined;

    const { state, health } = await posStore.getState();
    const report = computeOwnerReport(state, period, startDate, endDate);
    res.json({ report, health });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menyusun laporan Owner';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server Warung Wedangan Gareng berjalan di port ${port}`);
  });
}

startServer();
