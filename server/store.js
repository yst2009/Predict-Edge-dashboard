// ─────────────────────────────────────────────────────────────────────────────
// In-memory demo data store.
//
// Replaces the previous SQLite (node:sqlite) layer entirely. Holds the single
// demo factory + machine and the brand logo for the running process. This
// module is intentionally NOT imported by the auth layer, keeping auth fully
// decoupled from both this store and the Supabase telemetry queries.
// ─────────────────────────────────────────────────────────────────────────────

const settings = new Map();

const DEMO_FACTORY_SEED = {
  name: 'PredictEdge Main Factory',
  location: 'Supabase Live Telemetry',
  description: 'Connected directly to primary industrial sensor database (machine_events).',
  connection_code: 'PE-SUPABASE-LIVE',
  webhook_url: '',
};

const DEMO_MACHINE_SEED = {
  name: 'Motor_01',
  device_id: '3817774180',
  supabase_machine: 'Motor_01',
};

const seq = { factory: 0, machine: 0 };
let factories = [];
let machines = [];

const nowIso = () => new Date().toISOString();

// ── App settings ────────────────────────────────────────────────────────────
export function getBrandLogo() {
  return settings.get('brand_logo') ?? null;
}

export function setBrandLogo(logoUrl) {
  if (!logoUrl) settings.delete('brand_logo');
  else settings.set('brand_logo', logoUrl);
  return getBrandLogo();
}

// ── Factories ───────────────────────────────────────────────────────────────
export function ensurePrimaryFactory() {
  if (factories.length > 0) return factories[0];

  const factory = {
    id: ++seq.factory,
    user_id: 1,
    name: DEMO_FACTORY_SEED.name,
    location: DEMO_FACTORY_SEED.location,
    description: DEMO_FACTORY_SEED.description,
    logo_url: null,
    connection_code: DEMO_FACTORY_SEED.connection_code,
    webhook_url: DEMO_FACTORY_SEED.webhook_url,
    created_at: nowIso(),
  };
  factories.push(factory);

  machines.push({
    id: ++seq.machine,
    factory_id: factory.id,
    name: DEMO_MACHINE_SEED.name,
    device_id: DEMO_MACHINE_SEED.device_id,
    supabase_machine: DEMO_MACHINE_SEED.supabase_machine,
    temperature: 0,
    vibration: 0,
    current: 0,
    profile: 'normal',
    updated_at: nowIso(),
  });

  return factory;
}

export function listFactories() {
  return [...factories].sort((a, b) => b.id - a.id);
}

export function getFactory(id) {
  return factories.find((f) => f.id === Number(id)) || null;
}

export function createFactory({ name, location, description, logoUrl, connectionCode, webhookUrl }) {
  const factory = {
    id: ++seq.factory,
    user_id: 1,
    name,
    location: location || '',
    description: description || '',
    logo_url: logoUrl || null,
    connection_code: connectionCode,
    webhook_url: webhookUrl || '',
    created_at: nowIso(),
  };
  factories.push(factory);
  return factory;
}

export function updateFactory(id, patch) {
  const factory = getFactory(id);
  if (!factory) return null;
  factory.name = patch.name ?? factory.name;
  factory.location = patch.location ?? factory.location;
  factory.description = patch.description ?? factory.description;
  factory.logo_url = patch.logoUrl === undefined ? factory.logo_url : patch.logoUrl || null;
  factory.connection_code = patch.connectionCode ?? factory.connection_code;
  factory.webhook_url = patch.webhookUrl ?? factory.webhook_url;
  return factory;
}

export function deleteFactory(id) {
  const fid = Number(id);
  const before = factories.length;
  factories = factories.filter((f) => f.id !== fid);
  machines = machines.filter((m) => m.factory_id !== fid);
  return before !== factories.length;
}

// ── Machines ────────────────────────────────────────────────────────────────
export function listMachines(factoryId) {
  return machines.filter((m) => m.factory_id === Number(factoryId)).sort((a, b) => a.id - b.id);
}

export function getMachine(id) {
  return machines.find((m) => m.id === Number(id)) || null;
}

export function createMachine(
  factoryId,
  { name, deviceId, supabaseMachine, temperature, vibration, current, profile }
) {
  const machine = {
    id: ++seq.machine,
    factory_id: Number(factoryId),
    name,
    device_id: deviceId,
    supabase_machine: supabaseMachine ?? '',
    temperature: Number(temperature || 0),
    vibration: Number(vibration || 0),
    current: Number(current || 0),
    profile: profile || 'normal',
    updated_at: nowIso(),
  };
  machines.push(machine);
  return machine;
}

export function updateMachine(id, { name, deviceId }) {
  const machine = getMachine(id);
  if (!machine) return null;
  if (name !== undefined) machine.name = name;
  if (deviceId !== undefined) machine.device_id = deviceId;
  machine.updated_at = nowIso();
  return machine;
}

export function updateMachineTelemetry(
  id,
  { deviceId, supabaseMachine, temperature, vibration, current, updatedAt }
) {
  const machine = getMachine(id);
  if (!machine) return null;
  if (deviceId !== undefined) machine.device_id = deviceId;
  if (supabaseMachine !== undefined) machine.supabase_machine = supabaseMachine;
  machine.temperature = Number(temperature ?? machine.temperature);
  machine.vibration = Number(vibration ?? machine.vibration);
  machine.current = Number(current ?? machine.current);
  machine.updated_at = updatedAt || nowIso();
  return machine;
}

export function deleteMachine(id) {
  const mid = Number(id);
  const before = machines.length;
  machines = machines.filter((m) => m.id !== mid);
  return before !== machines.length;
}
