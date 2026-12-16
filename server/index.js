import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import {
  createSessionToken,
  requireAuth,
  revokeToken,
  updateDemoProfile,
  validateCredentials,
} from './auth.js';
import * as store from './store.js';
import { evaluateTelemetry } from './telemetry.js';
import {
  fetchLatestMachineSummaries,
  fetchMachineChartSeries,
} from './supabase.js';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');

const app = express();
app.use((req, _res, next) => {
  if (req.body !== undefined && req._body === undefined) {
    req._body = true;
  }
  next();
});
app.use(express.json({ limit: '10mb' }));

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    avatarUrl: row.avatar_url || null,
    createdAt: row.created_at,
  };
}

function formatMachine(row, supaRow = null) {
  const temperature = supaRow ? Number(supaRow.temperature ?? row.temperature ?? 0) : Number(row.temperature ?? 0);
  const vibration = supaRow ? Number(supaRow.vibration ?? row.vibration ?? 0) : Number(row.vibration ?? 0);
  const current = supaRow ? Number(supaRow.current ?? row.current ?? 0) : Number(row.current ?? 0);
  const mode = supaRow?.mode || null;
  const riskScore = supaRow?.risk_score != null ? Number(supaRow.risk_score) : null;

  const evaluation = evaluateTelemetry({
    temperature,
    vibration,
    current,
    mode,
    riskScore,
  });

  return {
    id: row.id,
    factoryId: row.factory_id,
    name: row.name,
    deviceId: supaRow ? String(supaRow.device_id) : row.device_id,
    supabaseMachine: row.supabase_machine || supaRow?.machine || '',
    temperature,
    vibration,
    current,
    mode,
    riskScore,
    lastEventAt: supaRow?.created_at || row.updated_at,
    updatedAt: supaRow?.created_at || row.updated_at,
    ...evaluation,
  };
}

function matchSupabaseRow(machineRow, summaries) {
  const targetMachine = String(machineRow.supabase_machine || machineRow.name || '').trim().toLowerCase();
  const targetDevice = String(machineRow.device_id || '').trim().toLowerCase();

  return (
    summaries.find((s) => String(s.machine || '').trim().toLowerCase() === targetMachine) ||
    summaries.find((s) => String(s.device_id || '').trim().toLowerCase() === targetDevice) ||
    null
  );
}

async function syncFactoryMachines(factory) {
  let summaries = [];
  try {
    summaries = await fetchLatestMachineSummaries();
  } catch (err) {
    console.error('[Supabase] syncFactoryMachines failed:', err.message);
    summaries = [];
  }

  let rows = store.listMachines(factory.id);

  // If this is the primary Supabase-linked factory, auto-register any new machine from Supabase
  if (factory.connection_code === 'PE-SUPABASE-LIVE' && summaries.length > 0) {
    const existingKeys = new Set(
      rows.map((r) => String(r.supabase_machine || r.name).trim().toLowerCase())
    );
    for (const s of summaries) {
      const mKey = String(s.machine || '').trim().toLowerCase();
      if (mKey && !existingKeys.has(mKey)) {
        store.createMachine(factory.id, {
          name: s.machine,
          deviceId: String(s.device_id || ''),
          supabaseMachine: s.machine,
          temperature: Number(s.temperature || 0),
          vibration: Number(s.vibration || 0),
          current: Number(s.current || 0),
          profile: 'supabase',
        });
      }
    }
    rows = store.listMachines(factory.id);
  }

  // Real data only — a machine with no matching Supabase row reports its stored
  // values (no fabricated/sample telemetry).
  return rows.map((row) => {
    const supaRow = matchSupabaseRow(row, summaries);
    if (supaRow) {
      store.updateMachineTelemetry(row.id, {
        deviceId: String(supaRow.device_id || row.device_id),
        supabaseMachine: supaRow.machine || row.supabase_machine,
        temperature: Number(supaRow.temperature || 0),
        vibration: Number(supaRow.vibration || 0),
        current: Number(supaRow.current || 0),
        updatedAt: supaRow.created_at || new Date().toISOString(),
      });
    }
    return formatMachine(row, supaRow);
  });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'PredictEdge API' });
});

// Brand Logo Settings (in-memory, no database)
app.get('/api/brand', (_req, res) => {
  res.json({ logoUrl: store.getBrandLogo() });
});

app.put('/api/brand/logo', (req, res) => {
  const { logoUrl } = req.body || {};
  if (!logoUrl) {
    return res.json({ logoUrl: store.setBrandLogo(null) });
  }
  if (typeof logoUrl !== 'string' || (!logoUrl.startsWith('data:image/') && !logoUrl.startsWith('/'))) {
    return res.status(400).json({ code: 'INVALID_IMAGE', message: 'Invalid image format' });
  }
  res.json({ logoUrl: store.setBrandLogo(logoUrl) });
});

// Auth Endpoints
app.post('/api/auth/signup', (_req, res) => {
  res.status(403).json({
    code: 'SIGNUP_DISABLED',
    message: 'Account creation is disabled in demo mode. Please sign in with the demo account.',
  });
});

app.post('/api/auth/login', (req, res) => {
  const identifier = String(
    req.body?.identifier || req.body?.email || req.body?.phone || ''
  ).trim();
  const password = String(req.body?.password || '');

  if (!identifier || !password) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Email/phone and password are required.',
    });
  }

  const user = validateCredentials(identifier, password);
  if (!user) {
    return res.status(401).json({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email/phone or password.',
    });
  }

  const token = createSessionToken(user);
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  revokeToken(req.sessionToken);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

app.put('/api/auth/profile', requireAuth, (req, res) => {
  const fullName = String(req.body?.fullName || req.user.full_name).trim();
  const email = String(req.body?.email || req.user.email).trim().toLowerCase();
  const phone = String(req.body?.phone || req.user.phone).trim();
  const avatarUrl =
    req.body?.avatarUrl === undefined ? req.user.avatar_url : req.body.avatarUrl || null;
  const newPassword = req.body?.newPassword ? String(req.body.newPassword) : '';

  if (!fullName || !email || !phone) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Name, email, and phone are required.',
    });
  }

  if (newPassword && newPassword.length < 6) {
    return res.status(400).json({
      code: 'WEAK_PASSWORD',
      message: 'New password must be at least 6 characters.',
    });
  }

  const updated = updateDemoProfile({ fullName, email, phone, avatarUrl, newPassword });
  res.json({ user: sanitizeUser(updated) });
});

function formatFactory(f, stats = null) {
  return {
    id: f.id,
    name: f.name,
    location: f.location || '',
    description: f.description || '',
    logoUrl: f.logo_url || null,
    connectionCode: f.connection_code || '',
    webhookUrl: f.webhook_url || '',
    createdAt: f.created_at,
    ...(stats || {}),
  };
}

// Factory Endpoints
app.get('/api/factories', requireAuth, async (_req, res) => {
  store.ensurePrimaryFactory();
  const factories = store.listFactories();

  const enriched = [];
  for (const f of factories) {
    const machines = await syncFactoryMachines(f);
    const onlineCount = machines.filter((m) => m.overallStatus === 'Online / Running').length;
    const warningCount = machines.filter((m) => m.overallStatus === 'Warning').length;
    const criticalCount = machines.filter((m) => m.overallStatus === 'Critical').length;

    enriched.push(
      formatFactory(f, {
        machineCount: machines.length,
        onlineCount,
        warningCount,
        criticalCount,
      })
    );
  }

  res.json({ factories: enriched });
});

app.post('/api/factories', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const location = String(req.body?.location || '').trim();
  const description = String(req.body?.description || '').trim();
  const logoUrl = req.body?.logoUrl ? String(req.body.logoUrl) : null;
  const connectionCode = String(req.body?.connectionCode || '').trim();
  const webhookUrl = String(req.body?.webhookUrl || '').trim();

  if (!name || !connectionCode) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Factory name and device connection link/code are required.',
    });
  }

  if (logoUrl && !logoUrl.startsWith('data:image/')) {
    return res.status(400).json({ code: 'INVALID_IMAGE', message: 'Invalid factory logo image.' });
  }

  if (webhookUrl && !/^https?:\/\//i.test(webhookUrl)) {
    return res.status(400).json({
      code: 'INVALID_WEBHOOK',
      message: 'Webhook URL must start with http:// or https://',
    });
  }

  const factory = store.createFactory({
    name,
    location,
    description,
    logoUrl,
    connectionCode,
    webhookUrl,
  });

  res.status(201).json({
    factory: formatFactory(factory, {
      machineCount: 0,
      onlineCount: 0,
      warningCount: 0,
      criticalCount: 0,
    }),
  });
});

app.post('/api/factories/sample', requireAuth, async (_req, res) => {
  const factory = store.ensurePrimaryFactory();
  await syncFactoryMachines(factory);
  res.status(201).json({ ok: true, factoryId: factory.id });
});

app.put('/api/factories/:id', requireAuth, (req, res) => {
  const factoryId = Number(req.params.id);
  const existing = store.getFactory(factoryId);
  if (!existing) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Factory not found.' });
  }

  const name = String(req.body?.name ?? existing.name).trim();
  const location = String(req.body?.location ?? existing.location).trim();
  const description = String(req.body?.description ?? existing.description).trim();
  const logoUrl =
    req.body?.logoUrl === undefined ? existing.logo_url : req.body.logoUrl || null;
  const connectionCode = String(req.body?.connectionCode ?? existing.connection_code).trim();
  const webhookUrl = String(req.body?.webhookUrl ?? existing.webhook_url ?? '').trim();

  if (!name || !connectionCode) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Factory name and device connection link/code are required.',
    });
  }

  if (logoUrl && !logoUrl.startsWith('data:image/')) {
    return res.status(400).json({ code: 'INVALID_IMAGE', message: 'Invalid factory logo image.' });
  }

  if (webhookUrl && !/^https?:\/\//i.test(webhookUrl)) {
    return res.status(400).json({
      code: 'INVALID_WEBHOOK',
      message: 'Webhook URL must start with http:// or https://',
    });
  }

  const updated = store.updateFactory(factoryId, {
    name,
    location,
    description,
    logoUrl,
    connectionCode,
    webhookUrl,
  });
  res.json({ factory: formatFactory(updated) });
});

app.delete('/api/factories/:id', requireAuth, (req, res) => {
  const factoryId = Number(req.params.id);
  const removed = store.deleteFactory(factoryId);
  if (!removed) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Factory not found.' });
  }
  res.json({ ok: true });
});

// Machines & Telemetry Endpoints
app.get('/api/factories/:id/machines', requireAuth, async (req, res) => {
  const factoryId = Number(req.params.id);
  const factory = store.getFactory(factoryId);
  if (!factory) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Factory not found.' });
  }

  const machines = await syncFactoryMachines(factory);
  res.json({ factory: formatFactory(factory), machines });
});

app.post('/api/factories/:id/machines', requireAuth, async (req, res) => {
  const factoryId = Number(req.params.id);
  const factory = store.getFactory(factoryId);
  if (!factory) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Factory not found.' });
  }

  const name = String(req.body?.name || '').trim();
  const deviceId =
    String(req.body?.deviceLink || req.body?.deviceId || '').trim() ||
    `PE-SENS-${Math.floor(1000 + Math.random() * 9000)}`;

  if (!name) {
    return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Machine name is required.' });
  }

  // Match real telemetry from Supabase if this machine or device exists in machine_events
  let summaries = [];
  try {
    summaries = await fetchLatestMachineSummaries();
  } catch {
    summaries = [];
  }

  const matched = matchSupabaseRow({ name, device_id: deviceId, supabase_machine: name }, summaries);

  const created = store.createMachine(factoryId, {
    name,
    deviceId: matched ? String(matched.device_id) : deviceId,
    supabaseMachine: matched ? matched.machine : name,
    temperature: matched ? Number(matched.temperature || 0) : 0,
    vibration: matched ? Number(matched.vibration || 0) : 0,
    current: matched ? Number(matched.current || 0) : 0,
    profile: matched ? 'supabase' : 'awaiting',
  });

  res.status(201).json({ machine: formatMachine(created, matched) });
});

app.put('/api/machines/:id', requireAuth, (req, res) => {
  const machineId = Number(req.params.id);
  const machine = store.getMachine(machineId);
  if (!machine) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Machine not found.' });
  }

  const name = String(req.body?.name ?? machine.name).trim();
  const deviceId = String(req.body?.deviceId ?? machine.device_id).trim();

  if (!name) {
    return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Machine name cannot be empty.' });
  }

  const updated = store.updateMachine(machineId, { name, deviceId });
  res.json({ machine: formatMachine(updated) });
});

app.delete('/api/machines/:id', requireAuth, (req, res) => {
  const machineId = Number(req.params.id);
  const removed = store.deleteMachine(machineId);
  if (!removed) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Machine not found.' });
  }
  res.json({ ok: true });
});

app.post('/api/factories/:id/telemetry/tick', requireAuth, async (req, res) => {
  const factoryId = Number(req.params.id);
  const factory = store.getFactory(factoryId);
  if (!factory) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Factory not found.' });
  }

  const updatedRows = await syncFactoryMachines(factory);

  if (factory.webhook_url && /^https?:\/\//i.test(factory.webhook_url)) {
    fetch(factory.webhook_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        factoryId: factory.id,
        factoryName: factory.name,
        connectionCode: factory.connection_code,
        timestamp: new Date().toISOString(),
        machines: updatedRows,
      }),
      signal: AbortSignal.timeout(1500),
    }).catch(() => {});
  }

  res.json({ machines: updatedRows });
});

app.get('/api/telemetry/history', requireAuth, async (req, res) => {
  const machine = String(req.query?.machine || 'Motor_01').trim();
  const range = String(req.query?.range || '24h').trim();
  const validRange = ['24h', '1m', '3m'].includes(range) ? range : '24h';

  try {
    const data = await fetchMachineChartSeries(machine, validRange);
    res.json(data);
  } catch (err) {
    res.status(502).json({
      code: 'SUPABASE_ERROR',
      message: err.message || 'Failed to load Supabase history',
    });
  }
});

const rootDir = path.resolve(import.meta.dirname, '..');

app.use('/api', (_req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: 'API endpoint not found.' });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: rootDir,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`PredictEdge server running at http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export { app };
export default app;
