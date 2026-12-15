import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import { db, ensurePrimaryFactoryForUser, hashPassword, verifyPassword } from './db.js';
import { evaluateTelemetry } from './telemetry.js';
import {
  fetchLatestMachineSummaries,
  fetchMachineChartSeries,
  getLatestSampleTelemetry,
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

  let rows = db
    .prepare('SELECT * FROM machines WHERE factory_id = ? ORDER BY id ASC')
    .all(factory.id);

  // If this is the primary Supabase-linked factory, auto-register any new machine from Supabase
  if (factory.connection_code === 'PE-SUPABASE-LIVE' && summaries.length > 0) {
    const existingKeys = new Set(
      rows.map((r) => String(r.supabase_machine || r.name).trim().toLowerCase())
    );
    for (const s of summaries) {
      const mKey = String(s.machine || '').trim().toLowerCase();
      if (mKey && !existingKeys.has(mKey)) {
        db.prepare(
          `INSERT INTO machines (factory_id, name, device_id, supabase_machine, temperature, vibration, current, profile)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          factory.id,
          s.machine,
          String(s.device_id || ''),
          s.machine,
          Number(s.temperature || 0),
          Number(s.vibration || 0),
          Number(s.current || 0),
          'supabase'
        );
      }
    }
    rows = db
      .prepare('SELECT * FROM machines WHERE factory_id = ? ORDER BY id ASC')
      .all(factory.id);
  }

  const updateStmt = db.prepare(
    `UPDATE machines
     SET device_id = ?, supabase_machine = ?, temperature = ?, vibration = ?, current = ?, updated_at = ?
     WHERE id = ?`
  );

  return rows.map((row) => {
    const supaRow = matchSupabaseRow(row, summaries);
    const effectiveRow = supaRow || getLatestSampleTelemetry(row.supabase_machine || row.name);
    if (supaRow) {
      updateStmt.run(
        String(supaRow.device_id || row.device_id),
        supaRow.machine || row.supabase_machine,
        Number(supaRow.temperature || 0),
        Number(supaRow.vibration || 0),
        Number(supaRow.current || 0),
        supaRow.created_at || new Date().toISOString(),
        row.id
      );
    }
    return formatMachine(row, effectiveRow);
  });
}

function getAuthSecret() {
  return (
    process.env.AUTH_SECRET ||
    process.env.SUPABASE_ANON_KEY ||
    'predictedge-local-dev-secret'
  );
}

function createSessionToken(user) {
  const payload = Buffer.from(
    JSON.stringify({
      uid: user.id,
      email: user.email,
      iat: Date.now(),
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyStatelessToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getAuthSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

const revokedTokens = new Set();

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
  }
  if (revokedTokens.has(token)) {
    return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Invalid or expired session' });
  }

  let sessionUser = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);

  if (!sessionUser) {
    const claims = verifyStatelessToken(token);
    if (claims?.email) {
      sessionUser = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
        .get(claims.email);
    }
  }

  if (!sessionUser) {
    return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Invalid or expired session' });
  }

  req.user = sessionUser;
  req.sessionToken = token;
  next();
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'PredictEdge API' });
});

// Brand Logo Settings (persisted globally so logo stays visible across auth/app)
app.get('/api/brand', (_req, res) => {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'brand_logo'").get();
  res.json({ logoUrl: row?.value || null });
});

app.put('/api/brand/logo', (req, res) => {
  const { logoUrl } = req.body || {};
  if (!logoUrl) {
    db.prepare("DELETE FROM app_settings WHERE key = 'brand_logo'").run();
    return res.json({ logoUrl: null });
  }
  if (typeof logoUrl !== 'string' || (!logoUrl.startsWith('data:image/') && !logoUrl.startsWith('/'))) {
    return res.status(400).json({ code: 'INVALID_IMAGE', message: 'Invalid image format' });
  }
  db.prepare(
    `INSERT INTO app_settings (key, value) VALUES ('brand_logo', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(logoUrl);
  res.json({ logoUrl });
});

// Auth Endpoints
app.post('/api/auth/signup', (req, res) => {
  const fullName = String(req.body?.fullName || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const avatarUrl = req.body?.avatarUrl ? String(req.body.avatarUrl) : null;

  if (!fullName || !phone || !email || password.length < 6) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Please fill all required fields (password minimum 6 characters).',
    });
  }

  const existingEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
  if (existingEmail) {
    return res.status(409).json({ code: 'EMAIL_EXISTS', message: 'Email is already registered.' });
  }

  const existingPhone = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
  if (existingPhone) {
    return res.status(409).json({ code: 'PHONE_EXISTS', message: 'Phone number is already registered.' });
  }

  const result = db
    .prepare(
      'INSERT INTO users (full_name, phone, email, password_hash, avatar_url) VALUES (?, ?, ?, ?, ?)'
    )
    .run(fullName, phone, email, hashPassword(password), avatarUrl);

  const userId = Number(result.lastInsertRowid);
  ensurePrimaryFactoryForUser(userId);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const token = createSessionToken(user);
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);

  res.status(201).json({ token, user: sanitizeUser(user) });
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

  const user = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR phone = ?')
    .get(identifier, identifier);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email/phone or password.',
    });
  }

  const token = createSessionToken(user);
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, user.id);

  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  revokedTokens.add(req.sessionToken);
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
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

  const emailTaken = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
    .get(email, req.user.id);
  if (emailTaken) {
    return res.status(409).json({ code: 'EMAIL_EXISTS', message: 'Email is already in use.' });
  }

  const phoneTaken = db
    .prepare('SELECT id FROM users WHERE phone = ? AND id != ?')
    .get(phone, req.user.id);
  if (phoneTaken) {
    return res.status(409).json({ code: 'PHONE_EXISTS', message: 'Phone number is already in use.' });
  }

  if (newPassword && newPassword.length < 6) {
    return res.status(400).json({
      code: 'WEAK_PASSWORD',
      message: 'New password must be at least 6 characters.',
    });
  }

  const passwordHash = newPassword ? hashPassword(newPassword) : req.user.password_hash;

  db.prepare(
    `UPDATE users
     SET full_name = ?, email = ?, phone = ?, avatar_url = ?, password_hash = ?
     WHERE id = ?`
  ).run(fullName, email, phone, avatarUrl, passwordHash, req.user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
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
app.get('/api/factories', requireAuth, async (req, res) => {
  ensurePrimaryFactoryForUser(req.user.id);
  const factories = db
    .prepare('SELECT * FROM factories WHERE user_id = ? ORDER BY created_at DESC, id DESC')
    .all(req.user.id);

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

  const result = db
    .prepare(
      `INSERT INTO factories (user_id, name, location, description, logo_url, connection_code, webhook_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(req.user.id, name, location, description, logoUrl, connectionCode, webhookUrl);

  const factory = db.prepare('SELECT * FROM factories WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({
    factory: formatFactory(factory, {
      machineCount: 0,
      onlineCount: 0,
      warningCount: 0,
      criticalCount: 0,
    }),
  });
});

app.post('/api/factories/sample', requireAuth, async (req, res) => {
  const result = db
    .prepare(
      'INSERT INTO factories (user_id, name, location, description, connection_code, webhook_url) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      req.user.id,
      'PredictEdge Main Factory',
      'Supabase Live Telemetry',
      'Connected directly to primary industrial sensor database (machine_events).',
      'PE-SUPABASE-LIVE',
      ''
    );
  const factoryId = Number(result.lastInsertRowid);
  const factory = db.prepare('SELECT * FROM factories WHERE id = ?').get(factoryId);
  await syncFactoryMachines(factory);

  res.status(201).json({ ok: true, factoryId });
});

app.put('/api/factories/:id', requireAuth, (req, res) => {
  const factoryId = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM factories WHERE id = ? AND user_id = ?')
    .get(factoryId, req.user.id);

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

  db.prepare(
    `UPDATE factories
     SET name = ?, location = ?, description = ?, logo_url = ?, connection_code = ?, webhook_url = ?
     WHERE id = ?`
  ).run(name, location, description, logoUrl, connectionCode, webhookUrl, factoryId);

  const updated = db.prepare('SELECT * FROM factories WHERE id = ?').get(factoryId);
  res.json({
    factory: formatFactory(updated),
  });
});

app.delete('/api/factories/:id', requireAuth, (req, res) => {
  const factoryId = Number(req.params.id);
  const info = db
    .prepare('DELETE FROM factories WHERE id = ? AND user_id = ?')
    .run(factoryId, req.user.id);
  if (info.changes === 0) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Factory not found.' });
  }
  res.json({ ok: true });
});

// Machines & Telemetry Endpoints
app.get('/api/factories/:id/machines', requireAuth, async (req, res) => {
  const factoryId = Number(req.params.id);
  const factory = db
    .prepare('SELECT * FROM factories WHERE id = ? AND user_id = ?')
    .get(factoryId, req.user.id);

  if (!factory) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Factory not found.' });
  }

  const machines = await syncFactoryMachines(factory);

  res.json({
    factory: formatFactory(factory),
    machines,
  });
});

app.post('/api/factories/:id/machines', requireAuth, async (req, res) => {
  const factoryId = Number(req.params.id);
  const factory = db
    .prepare('SELECT * FROM factories WHERE id = ? AND user_id = ?')
    .get(factoryId, req.user.id);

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

  const result = db
    .prepare(
      `INSERT INTO machines (factory_id, name, device_id, supabase_machine, temperature, vibration, current, profile)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      factoryId,
      name,
      matched ? String(matched.device_id) : deviceId,
      matched ? matched.machine : name,
      matched ? Number(matched.temperature || 0) : 0,
      matched ? Number(matched.vibration || 0) : 0,
      matched ? Number(matched.current || 0) : 0,
      matched ? 'supabase' : 'awaiting'
    );

  const created = db.prepare('SELECT * FROM machines WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ machine: formatMachine(created, matched) });
});

app.put('/api/machines/:id', requireAuth, (req, res) => {
  const machineId = Number(req.params.id);
  const machine = db
    .prepare(
      `SELECT m.* FROM machines m
       JOIN factories f ON f.id = m.factory_id
       WHERE m.id = ? AND f.user_id = ?`
    )
    .get(machineId, req.user.id);

  if (!machine) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Machine not found.' });
  }

  const name = String(req.body?.name ?? machine.name).trim();
  const deviceId = String(req.body?.deviceId ?? machine.device_id).trim();

  if (!name) {
    return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Machine name cannot be empty.' });
  }

  db.prepare(
    'UPDATE machines SET name = ?, device_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ).run(name, deviceId, machineId);

  const updated = db.prepare('SELECT * FROM machines WHERE id = ?').get(machineId);
  res.json({ machine: formatMachine(updated) });
});

app.delete('/api/machines/:id', requireAuth, (req, res) => {
  const machineId = Number(req.params.id);
  const machine = db
    .prepare(
      `SELECT m.id FROM machines m
       JOIN factories f ON f.id = m.factory_id
       WHERE m.id = ? AND f.user_id = ?`
    )
    .get(machineId, req.user.id);

  if (!machine) {
    return res.status(404).json({ code: 'NOT_FOUND', message: 'Machine not found.' });
  }

  db.prepare('DELETE FROM machines WHERE id = ?').run(machineId);
  res.json({ ok: true });
});

app.post('/api/factories/:id/telemetry/tick', requireAuth, async (req, res) => {
  const factoryId = Number(req.params.id);
  const factory = db
    .prepare('SELECT * FROM factories WHERE id = ? AND user_id = ?')
    .get(factoryId, req.user.id);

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
