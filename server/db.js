import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

function createInMemoryDb() {
  const state = {
    users: [],
    sessions: new Map(),
    app_settings: new Map(),
    factories: [],
    machines: [],
    seq: { users: 0, factories: 0, machines: 0 },
  };

  const nowIso = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

  return {
    exec() {},
    prepare(rawSql) {
      const sql = rawSql.replace(/\s+/g, ' ').trim();
      return {
        get(...args) {
          if (sql === "SELECT value FROM app_settings WHERE key = 'brand_logo'") {
            const v = state.app_settings.get('brand_logo');
            return v === undefined ? undefined : { value: v };
          }
          if (sql === 'SELECT id FROM users WHERE LOWER(email) = ?') {
            return state.users.find((u) => u.email.toLowerCase() === String(args[0]).toLowerCase());
          }
          if (sql === 'SELECT id FROM users WHERE phone = ?') {
            return state.users.find((u) => u.phone === args[0]);
          }
          if (sql === 'SELECT * FROM users WHERE id = ?') {
            return state.users.find((u) => u.id === Number(args[0]));
          }
          if (sql === 'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR phone = ?') {
            const email = String(args[0]).toLowerCase();
            return state.users.find((u) => u.email.toLowerCase() === email || u.phone === args[1]);
          }
          if (sql === 'SELECT * FROM users WHERE LOWER(email) = LOWER(?)') {
            const email = String(args[0]).toLowerCase();
            return state.users.find((u) => u.email.toLowerCase() === email);
          }
          if (sql === 'SELECT id FROM users WHERE LOWER(email) = ? AND id != ?') {
            const email = String(args[0]).toLowerCase();
            return state.users.find((u) => u.email.toLowerCase() === email && u.id !== Number(args[1]));
          }
          if (sql === 'SELECT id FROM users WHERE phone = ? AND id != ?') {
            return state.users.find((u) => u.phone === args[0] && u.id !== Number(args[1]));
          }
          if (sql.startsWith('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?')) {
            const uid = state.sessions.get(args[0]);
            return uid ? state.users.find((u) => u.id === uid) : undefined;
          }
          if (sql === 'SELECT COUNT(*) AS count FROM factories WHERE user_id = ?') {
            return { count: state.factories.filter((f) => f.user_id === Number(args[0])).length };
          }
          if (sql === 'SELECT * FROM factories WHERE id = ?') {
            return state.factories.find((f) => f.id === Number(args[0]));
          }
          if (sql === 'SELECT * FROM factories WHERE id = ? AND user_id = ?') {
            return state.factories.find((f) => f.id === Number(args[0]) && f.user_id === Number(args[1]));
          }
          if (sql === 'SELECT * FROM machines WHERE id = ?') {
            return state.machines.find((m) => m.id === Number(args[0]));
          }
          if (
            sql ===
            'SELECT m.* FROM machines m JOIN factories f ON f.id = m.factory_id WHERE m.id = ? AND f.user_id = ?'
          ) {
            const m = state.machines.find((x) => x.id === Number(args[0]));
            const f = m && state.factories.find((x) => x.id === m.factory_id && x.user_id === Number(args[1]));
            return f ? m : undefined;
          }
          if (
            sql ===
            'SELECT m.id FROM machines m JOIN factories f ON f.id = m.factory_id WHERE m.id = ? AND f.user_id = ?'
          ) {
            const m = state.machines.find((x) => x.id === Number(args[0]));
            const f = m && state.factories.find((x) => x.id === m.factory_id && x.user_id === Number(args[1]));
            return f ? { id: m.id } : undefined;
          }
          return undefined;
        },
        all(...args) {
          if (sql === 'PRAGMA table_info(factories)') {
            return [{ name: 'logo_url' }, { name: 'connection_code' }, { name: 'webhook_url' }];
          }
          if (sql === 'PRAGMA table_info(machines)') {
            return [{ name: 'supabase_machine' }];
          }
          if (sql === 'SELECT id FROM users') {
            return state.users.map((u) => ({ id: u.id }));
          }
          if (sql === 'SELECT * FROM factories WHERE user_id = ? ORDER BY created_at DESC, id DESC') {
            return state.factories
              .filter((f) => f.user_id === Number(args[0]))
              .sort((a, b) => b.id - a.id);
          }
          if (sql === 'SELECT * FROM machines WHERE factory_id = ? ORDER BY id ASC') {
            return state.machines
              .filter((m) => m.factory_id === Number(args[0]))
              .sort((a, b) => a.id - b.id);
          }
          return [];
        },
        run(...args) {
          if (sql === "DELETE FROM app_settings WHERE key = 'brand_logo'") {
            state.app_settings.delete('brand_logo');
            return { changes: 1 };
          }
          if (sql.startsWith("INSERT INTO app_settings (key, value) VALUES ('brand_logo', ?)")) {
            state.app_settings.set('brand_logo', args[0]);
            return { changes: 1 };
          }
          if (sql.startsWith('INSERT INTO users (')) {
            const id = ++state.seq.users;
            state.users.push({
              id,
              full_name: args[0],
              phone: args[1],
              email: args[2],
              password_hash: args[3],
              avatar_url: args[4] ?? null,
              created_at: nowIso(),
            });
            return { lastInsertRowid: id, changes: 1 };
          }
          if (sql === 'UPDATE users SET password_hash = ? WHERE id = ?') {
            const u = state.users.find((x) => x.id === Number(args[1]));
            if (u) u.password_hash = args[0];
            return { changes: u ? 1 : 0 };
          }
          if (
            sql ===
            'UPDATE users SET full_name = ?, email = ?, phone = ?, avatar_url = ?, password_hash = ? WHERE id = ?'
          ) {
            const u = state.users.find((x) => x.id === Number(args[5]));
            if (u) {
              u.full_name = args[0];
              u.email = args[1];
              u.phone = args[2];
              u.avatar_url = args[3];
              u.password_hash = args[4];
            }
            return { changes: u ? 1 : 0 };
          }
          if (sql === 'INSERT INTO sessions (token, user_id) VALUES (?, ?)') {
            state.sessions.set(args[0], Number(args[1]));
            return { changes: 1 };
          }
          if (sql === 'DELETE FROM sessions WHERE token = ?') {
            const existed = state.sessions.delete(args[0]);
            return { changes: existed ? 1 : 0 };
          }
          if (
            sql ===
            'INSERT INTO factories (user_id, name, location, description, connection_code, webhook_url) VALUES (?, ?, ?, ?, ?, ?)'
          ) {
            const id = ++state.seq.factories;
            state.factories.push({
              id,
              user_id: Number(args[0]),
              name: args[1],
              location: args[2],
              description: args[3],
              logo_url: null,
              connection_code: args[4],
              webhook_url: args[5],
              created_at: nowIso(),
            });
            return { lastInsertRowid: id, changes: 1 };
          }
          if (
            sql ===
            'INSERT INTO factories (user_id, name, location, description, logo_url, connection_code, webhook_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ) {
            const id = ++state.seq.factories;
            state.factories.push({
              id,
              user_id: Number(args[0]),
              name: args[1],
              location: args[2],
              description: args[3],
              logo_url: args[4],
              connection_code: args[5],
              webhook_url: args[6],
              created_at: nowIso(),
            });
            return { lastInsertRowid: id, changes: 1 };
          }
          if (
            sql ===
            'UPDATE factories SET name = ?, location = ?, description = ?, logo_url = ?, connection_code = ?, webhook_url = ? WHERE id = ?'
          ) {
            const f = state.factories.find((x) => x.id === Number(args[6]));
            if (f) {
              f.name = args[0];
              f.location = args[1];
              f.description = args[2];
              f.logo_url = args[3];
              f.connection_code = args[4];
              f.webhook_url = args[5];
            }
            return { changes: f ? 1 : 0 };
          }
          if (sql === 'DELETE FROM factories WHERE id = ? AND user_id = ?') {
            const before = state.factories.length;
            state.factories = state.factories.filter(
              (f) => !(f.id === Number(args[0]) && f.user_id === Number(args[1]))
            );
            state.machines = state.machines.filter((m) => m.factory_id !== Number(args[0]));
            return { changes: before - state.factories.length };
          }
          if (
            sql ===
            'INSERT INTO machines (factory_id, name, device_id, supabase_machine, temperature, vibration, current, profile) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          ) {
            const id = ++state.seq.machines;
            state.machines.push({
              id,
              factory_id: Number(args[0]),
              name: args[1],
              device_id: args[2],
              supabase_machine: args[3],
              temperature: args[4],
              vibration: args[5],
              current: args[6],
              profile: args[7],
              updated_at: nowIso(),
            });
            return { lastInsertRowid: id, changes: 1 };
          }
          if (
            sql ===
            'UPDATE machines SET device_id = ?, supabase_machine = ?, temperature = ?, vibration = ?, current = ?, updated_at = ? WHERE id = ?'
          ) {
            const m = state.machines.find((x) => x.id === Number(args[6]));
            if (m) {
              m.device_id = args[0];
              m.supabase_machine = args[1];
              m.temperature = args[2];
              m.vibration = args[3];
              m.current = args[4];
              m.updated_at = args[5];
            }
            return { changes: m ? 1 : 0 };
          }
          if (sql === 'UPDATE machines SET name = ?, device_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?') {
            const m = state.machines.find((x) => x.id === Number(args[2]));
            if (m) {
              m.name = args[0];
              m.device_id = args[1];
              m.updated_at = nowIso();
            }
            return { changes: m ? 1 : 0 };
          }
          if (sql === 'DELETE FROM machines WHERE id = ?') {
            const before = state.machines.length;
            state.machines = state.machines.filter((m) => m.id !== Number(args[0]));
            return { changes: before - state.machines.length };
          }
          return { changes: 0 };
        },
      };
    },
  };
}

let dbInstance;
if (process.env.USE_MEMORY_DB === '1') {
  dbInstance = createInMemoryDb();
} else {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const defaultDataDir = path.resolve(import.meta.dirname, '..', 'data');
    const dataDir = process.env.VERCEL
      ? path.join(os.tmpdir(), 'predictedge-data')
      : defaultDataDir;
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, 'predictedge.db');
    dbInstance = new DatabaseSync(dbPath);
  } catch {
    dbInstance = createInMemoryDb();
  }
}

export const db = dbInstance;

db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    avatar_url TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS factories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    location TEXT DEFAULT '',
    description TEXT DEFAULT '',
    logo_url TEXT,
    connection_code TEXT NOT NULL DEFAULT '',
    webhook_url TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS machines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    factory_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    device_id TEXT NOT NULL,
    supabase_machine TEXT DEFAULT '',
    temperature REAL NOT NULL DEFAULT 0,
    vibration REAL NOT NULL DEFAULT 0,
    current REAL NOT NULL DEFAULT 0,
    profile TEXT DEFAULT 'normal',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (factory_id) REFERENCES factories(id) ON DELETE CASCADE
  );
`);

// Safe migrations for existing databases
const factoryCols = db.prepare('PRAGMA table_info(factories)').all().map((c) => c.name);
if (!factoryCols.includes('logo_url')) {
  db.exec('ALTER TABLE factories ADD COLUMN logo_url TEXT;');
}
if (!factoryCols.includes('connection_code')) {
  db.exec("ALTER TABLE factories ADD COLUMN connection_code TEXT NOT NULL DEFAULT '';");
}
if (!factoryCols.includes('webhook_url')) {
  db.exec("ALTER TABLE factories ADD COLUMN webhook_url TEXT DEFAULT '';");
}
db.exec(
  "UPDATE factories SET connection_code = 'PE-UNIT-' || printf('%04d', id) WHERE connection_code = '' OR connection_code IS NULL;"
);

const machineCols = db.prepare('PRAGMA table_info(machines)').all().map((c) => c.name);
if (!machineCols.includes('supabase_machine')) {
  db.exec("ALTER TABLE machines ADD COLUMN supabase_machine TEXT DEFAULT '';");
}

// Remove legacy dummy/fake seeded factories & machines
db.exec(`
  DELETE FROM factories
  WHERE name IN ('Cairo Precision Plant', 'Alexandria Turbine Hub', 'Smart Edge Plant 01')
    AND connection_code IN ('PE-UNIT-0001', 'PE-UNIT-0002', 'PE-UNIT-0007', 'PE-FAC-CAIRO-01', 'PE-FAC-ALEX-02', 'PE-UNIT-0101');
`);

export function ensurePrimaryFactoryForUser(userId) {
  const count = db.prepare('SELECT COUNT(*) AS count FROM factories WHERE user_id = ?').get(userId);
  if (count.count > 0) return;

  const fac = db
    .prepare(
      'INSERT INTO factories (user_id, name, location, description, connection_code, webhook_url) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      userId,
      'PredictEdge Main Factory',
      'Supabase Live Telemetry',
      'Connected directly to primary industrial sensor database (machine_events).',
      'PE-SUPABASE-LIVE',
      ''
    );

  const factoryId = Number(fac.lastInsertRowid);
  db.prepare(
    `INSERT INTO machines (factory_id, name, device_id, supabase_machine, temperature, vibration, current, profile)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(factoryId, 'Motor_01', '3817774180', 'Motor_01', 0, 0, 0, 'normal');
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function seedDemoAccountIfEmpty() {
  const demoEmail = String(process.env.DEMO_USER_EMAIL || 'demo@predictedge.io')
    .trim()
    .toLowerCase();
  const demoPassword = String(process.env.DEMO_USER_PASSWORD || 'Predict123!');
  const demoPhone = '+201001234567';

  const existingDemo = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
    .get(demoEmail);

  if (!existingDemo) {
    const phoneInUse = db.prepare('SELECT id FROM users WHERE phone = ?').get(demoPhone);
    const assignedPhone = phoneInUse ? `+20100${Date.now().toString().slice(-7)}` : demoPhone;

    const demoUser = db
      .prepare(
        'INSERT INTO users (full_name, phone, email, password_hash, avatar_url) VALUES (?, ?, ?, ?, ?)'
      )
      .run('Omar Mansour', assignedPhone, demoEmail, hashPassword(demoPassword), null);

    ensurePrimaryFactoryForUser(Number(demoUser.lastInsertRowid));
  } else if (!verifyPassword(demoPassword, existingDemo.password_hash)) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(demoPassword),
      existingDemo.id
    );
  }

  // Ensure existing users have the real Supabase-linked factory if their dummy factories were removed
  const users = db.prepare('SELECT id FROM users').all();
  for (const u of users) {
    ensurePrimaryFactoryForUser(u.id);
  }
}

seedDemoAccountIfEmpty();
