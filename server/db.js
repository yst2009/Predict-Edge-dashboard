import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(import.meta.dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'predictedge.db');
export const db = new DatabaseSync(dbPath);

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
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (countRow.count === 0) {
    const demoUser = db
      .prepare(
        'INSERT INTO users (full_name, phone, email, password_hash, avatar_url) VALUES (?, ?, ?, ?, ?)'
      )
      .run(
        'Omar Mansour',
        '+201001234567',
        'demo@predictedge.io',
        hashPassword('Predict123!'),
        null
      );

    ensurePrimaryFactoryForUser(Number(demoUser.lastInsertRowid));
    return;
  }

  // Ensure existing users have the real Supabase-linked factory if their dummy factories were removed
  const users = db.prepare('SELECT id FROM users').all();
  for (const u of users) {
    ensurePrimaryFactoryForUser(u.id);
  }
}

seedDemoAccountIfEmpty();
