import crypto from 'node:crypto';

// ─────────────────────────────────────────────────────────────────────────────
// Single fixed demo account.
//
// This is the ONE source of truth for credentials — no SQLite / no database
// lookup anywhere in the login or auth-middleware flow. Override the defaults
// with env vars (DEMO_USER_EMAIL / DEMO_USER_PASSWORD / ...) so you can swap
// this for a real user database later without touching the routes.
// ─────────────────────────────────────────────────────────────────────────────
export const DEMO_ACCOUNT = {
  id: 1,
  fullName: (process.env.DEMO_USER_NAME || 'Omar Mansour').trim(),
  phone: (process.env.DEMO_USER_PHONE || '+201001234567').trim(),
  email: (process.env.DEMO_USER_EMAIL || 'demo@predictedge.io').trim().toLowerCase(),
  password: process.env.DEMO_USER_PASSWORD || 'Predict123!',
};

// Mutable, in-memory view of the demo user (lets the profile page edit
// name / phone / email / avatar / password for the running process).
const demoUser = {
  id: DEMO_ACCOUNT.id,
  full_name: DEMO_ACCOUNT.fullName,
  phone: DEMO_ACCOUNT.phone,
  email: DEMO_ACCOUNT.email,
  avatar_url: null,
  created_at: new Date().toISOString(),
};
let demoPassword = DEMO_ACCOUNT.password;

function safeEqual(a, b) {
  const aBuf = Buffer.from(String(a ?? ''));
  const bBuf = Buffer.from(String(b ?? ''));
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Validate login credentials against the single fixed demo account.
 * Returns a row-like user object on success, or null on mismatch.
 */
export function validateCredentials(identifier, password) {
  const id = String(identifier || '').trim();
  if (!id || !password) return null;

  const matchesEmail = id.toLowerCase() === String(demoUser.email).toLowerCase();
  const matchesPhone = id === demoUser.phone;
  if (!matchesEmail && !matchesPhone) return null;
  if (!safeEqual(password, demoPassword)) return null;

  return { ...demoUser };
}

export function getDemoUser() {
  return { ...demoUser };
}

export function updateDemoProfile({ fullName, email, phone, avatarUrl, newPassword }) {
  if (fullName !== undefined) demoUser.full_name = String(fullName).trim();
  if (email !== undefined) demoUser.email = String(email).trim().toLowerCase();
  if (phone !== undefined) demoUser.phone = String(phone).trim();
  if (avatarUrl !== undefined) demoUser.avatar_url = avatarUrl || null;
  if (newPassword) demoPassword = String(newPassword);
  return { ...demoUser };
}

// ── Stateless signed session tokens (no server-side session store / DB) ──────
function getAuthSecret() {
  return (
    process.env.AUTH_SECRET ||
    process.env.SUPABASE_ANON_KEY ||
    'predictedge-demo-secret'
  );
}

export function createSessionToken(user) {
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

function verifySessionToken(token) {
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

export function revokeToken(token) {
  if (token) revokedTokens.add(token);
}

function extractToken(req) {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
}

/**
 * Express middleware. Validates only the signed token — it never touches a
 * database or Supabase. Runs for every protected route.
 */
export function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
  }
  if (revokedTokens.has(token)) {
    return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Invalid or expired session' });
  }

  const claims = verifySessionToken(token);
  if (!claims?.email) {
    return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Invalid or expired session' });
  }

  req.user = { ...demoUser };
  req.sessionToken = token;
  next();
}
