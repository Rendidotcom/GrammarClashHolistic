import crypto from 'node:crypto';
import express from 'express';
import pg from 'pg';

const { Pool } = pg;

const WORLD_BASE_SIZE = 160;
const WORLD_EXPAND_STEP = 64;
const PLAYERS_PER_EXPANSION = 10;

const VALID_ERA_SET = new Set<string>([
  'kegelapan',
  'batu',
  'pertanian',
  'logam',
  'industri',
  'listrik',
  'digital',
  'mutakhir',
]);

const VALID_WEAPON_SET = new Set<string>([
  'tangan-kosong',
  'tongkat-batu',
  'pedang-tajam',
  'senapan-uap',
  'blaster-plasma',
  'senjata-laser',
]);

const VALID_ARMOR_SET = new Set<string>([
  'kain-lusuh',
  'pakaian-rami',
  'jubah-kulit',
  'zirah-baja',
  'armor-plasma',
  'exo-armor',
]);

const VALID_TOOL_SET = new Set<string>([
  'tangan',
  'obor',
  'pancing_bambu',
  'kapak_batu',
  'cangkul',
  'beliung_besi',
  'pancing_logam',
  'bor_uap',
  'pemindai_kuantum',
]);

const VALID_VEHICLE_SET = new Set<string>(['sepeda', 'kereta', 'mobil', 'pesawat']);

const VALID_ITEM_IDS = new Set<string>([
  'kayu',
  'batu',
  'serat',
  'tanah_liat',
  'bibit',
  'bijih_besi',
  'bijih_tembaga',
  'batu_bara',
  'pasir_silika',
  'kuarsa',
  'bijih_emas',
  'kulit',
  'taring_buas',
  'cakar_gunung',
  'daging',
  'padi',
  'ikan_lentera',
  'lele_kaca',
  'ikan_gergaji',
  'nautilus_pelangi',
  'belut_listrik',
  'koi_kristal',
  'arang',
  'bata',
  'besi_tempa',
  'tembaga_murni',
  'baja',
  'kaca_silikon',
  'mesin_kecil',
  'baterai',
  'chip',
  'panel_surya',
  'daging_bakar',
  'ikan_bakar',
  'sup_ikan_herbal',
  'nasi_hangat',
  ...VALID_TOOL_SET,
  ...VALID_WEAPON_SET,
  ...VALID_ARMOR_SET,
]);

const FALLBACK_QUESTION_COUNT = 28;

interface QuestionItem {
  id: string;
  deck: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correct: number;
  rationale: string;
  source?: string;
}

interface WorldMetrics {
  worldTier: number;
  worldSize: number;
  halfSize: number;
  worldPopulation: number;
  nextExpansionAt: number;
}

interface RegisteredAccount {
  personalId: string;
  playerName: string;
  secretHash: string;
  pinSalt: string | null;
  pinHash: string | null;
  profileSnapshot: Record<string, unknown>;
  updatedAt: string;
}

interface ActivePlayerState {
  socketId: string;
  personalId: string;
  playerName: string;
  x: number;
  y: number;
  status: 'idle' | 'dueling';
  wins: number;
  matches: number;
  era: string;
  level: number;
  equippedWeapon: string;
  equippedArmor: string;
  equippedTool: string;
  activeVehicle: string | null;
  homeTier: number;
  homePos: { x: number; z: number } | null;
  torchLit: boolean;
  resourceScore: number;
  lastSeen: number;
}

interface EconomyState {
  coins: number;
  inventory: Record<string, number>;
}

interface PlazaChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderEra?: string;
  channel: 'dunia' | 'bursa' | 'area';
  text: string;
  timestamp: string;
}

function computeWorldMetrics(effectivePlayers: number, activeCount = effectivePlayers): WorldMetrics {
  const safeCount = Math.max(1, Math.floor(effectivePlayers));
  const worldTier = Math.max(1, Math.ceil(safeCount / PLAYERS_PER_EXPANSION));
  const worldSize = WORLD_BASE_SIZE + (worldTier - 1) * WORLD_EXPAND_STEP;
  return {
    worldTier,
    worldSize,
    halfSize: worldSize / 2,
    worldPopulation: Math.max(1, Math.floor(activeCount)),
    nextExpansionAt: worldTier * PLAYERS_PER_EXPANSION + 1,
  };
}

function wrapCoord(value: number, worldSize = WORLD_BASE_SIZE): number {
  const half = worldSize / 2;
  let v = (value + half) % worldSize;
  if (v < 0) v += worldSize;
  return v - half;
}

function wrapDelta(target: number, origin: number, worldSize = WORLD_BASE_SIZE): number {
  let d = target - origin;
  const half = worldSize / 2;
  if (d > half) d -= Math.ceil((d - half) / worldSize) * worldSize;
  if (d < -half) d += Math.ceil((-d - half) / worldSize) * worldSize;
  return d;
}

function wrappedDistance(x1: number, z1: number, x2: number, z2: number, worldSize = WORLD_BASE_SIZE): number {
  return Math.hypot(wrapDelta(x1, x2, worldSize), wrapDelta(z1, z2, worldSize));
}

// --- Self-contained Serverless PostgreSQL layer (with clean memory fallback) ---
let pool: pg.Pool | null = null;
let databaseEnabled = false;

async function disablePool(reason: string): Promise<void> {
  const activePool = pool;
  pool = null;
  databaseEnabled = false;
  if (activePool) {
    try {
      await activePool.end();
    } catch {
      // ignore cleanup error
    }
  }
  console.info(`[TechOnline Vercel] ${reason}`);
}

async function initializeDatabase(): Promise<void> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    databaseEnabled = false;
    return;
  }

  try {
    pool = new Pool({
      connectionString,
      ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
      max: 3,
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 15000,
    });

    pool.on('error', () => {
      void disablePool('Koneksi PostgreSQL terputus, beralih ke penyimpanan lokal.');
    });

    await pool.query(`
      CREATE TABLE IF NOT EXISTS player_economies (
        personal_id TEXT PRIMARY KEY,
        player_name TEXT NOT NULL,
        coins BIGINT NOT NULL CHECK (coins >= 0),
        inventory JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS world_chat (
        id TEXT PRIMARY KEY,
        sender_id TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        text TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE IF NOT EXISTS player_accounts (
        personal_id TEXT PRIMARY KEY,
        player_name TEXT NOT NULL,
        secret_hash TEXT NOT NULL DEFAULT '',
        pin_salt TEXT,
        pin_hash TEXT,
        profile_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS secret_hash TEXT NOT NULL DEFAULT '';
      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS pin_salt TEXT;
      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS pin_hash TEXT;
      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS profile_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    `);

    databaseEnabled = true;
  } catch {
    await disablePool('PostgreSQL tidak terjangkau — menggunakan penyimpanan lokal in-memory.');
  }
}

async function loadChatHistory(limit = 40): Promise<PlazaChatMessage[]> {
  if (!pool) return [];
  try {
    const result = await pool.query<{
      id: string;
      sender_id: string;
      sender_name: string;
      text: string;
      created_at: Date;
    }>(
      `SELECT id, sender_id, sender_name, text, created_at FROM world_chat ORDER BY created_at DESC LIMIT $1`,
      [limit],
    );
    return result.rows.reverse().map((row) => ({
      id: row.id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      channel: 'dunia' as const,
      text: sanitizeChatDisplay(row.text),
      timestamp: row.created_at.toISOString(),
    }));
  } catch {
    await disablePool('Gagal membaca riwayat chat PostgreSQL — beralih ke in-memory.');
    return [];
  }
}

async function saveChatMessage(message: PlazaChatMessage): Promise<void> {
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO world_chat (id, sender_id, sender_name, text, created_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
      [message.id, message.senderId, message.senderName, message.text, message.timestamp],
    );
  } catch {
    await disablePool('Gagal menyimpan chat PostgreSQL — beralih ke in-memory.');
  }
}

async function loadEconomy(personalId: string): Promise<EconomyState | null> {
  if (!pool) return null;
  try {
    const result = await pool.query<{ coins: string; inventory: Record<string, number> }>(
      `SELECT coins, inventory FROM player_economies WHERE personal_id = $1`,
      [personalId],
    );
    if (result.rows.length === 0) return null;
    return {
      coins: Number(result.rows[0].coins),
      inventory: result.rows[0].inventory || {},
    };
  } catch {
    await disablePool('Gagal memuat ekonomi PostgreSQL — beralih ke in-memory.');
    return null;
  }
}

async function upsertEconomy(personalId: string, playerName: string, economy: EconomyState): Promise<void> {
  if (!pool) return;
  try {
    await pool.query(
      `
      INSERT INTO player_economies (personal_id, player_name, coins, inventory)
      VALUES ($1, $2, $3, $4::jsonb)
      ON CONFLICT (personal_id) DO UPDATE SET
        player_name = EXCLUDED.player_name,
        coins = EXCLUDED.coins,
        inventory = EXCLUDED.inventory,
        updated_at = NOW()
      `,
      [personalId, playerName, economy.coins, JSON.stringify(economy.inventory)],
    );
  } catch {
    await disablePool('Gagal menyimpan ekonomi PostgreSQL — beralih ke in-memory.');
  }
}

async function loadAccount(personalId: string): Promise<RegisteredAccount | null> {
  if (!pool) return null;
  try {
    const result = await pool.query<{
      personal_id: string;
      player_name: string;
      secret_hash: string;
      pin_salt: string | null;
      pin_hash: string | null;
      profile_snapshot: Record<string, unknown> | null;
    }>(
      `SELECT personal_id, player_name, secret_hash, pin_salt, pin_hash, profile_snapshot FROM player_accounts WHERE personal_id = $1`,
      [personalId],
    );
    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
      personalId: row.personal_id,
      playerName: row.player_name,
      secretHash: row.secret_hash,
      pinSalt: row.pin_salt,
      pinHash: row.pin_hash,
      profileSnapshot: row.profile_snapshot || {},
      updatedAt: new Date().toISOString(),
    };
  } catch {
    await disablePool('Gagal memuat akun PostgreSQL — beralih ke in-memory.');
    return null;
  }
}

async function upsertAccount(account: RegisteredAccount): Promise<void> {
  if (!pool) return;
  try {
    await pool.query(
      `
      INSERT INTO player_accounts (personal_id, player_name, secret_hash, pin_salt, pin_hash, profile_snapshot)
      VALUES ($1, $2, $3, $4, $5, $6::jsonb)
      ON CONFLICT (personal_id) DO UPDATE SET
        player_name = EXCLUDED.player_name,
        secret_hash = EXCLUDED.secret_hash,
        pin_salt = EXCLUDED.pin_salt,
        pin_hash = EXCLUDED.pin_hash,
        profile_snapshot = EXCLUDED.profile_snapshot,
        updated_at = NOW()
      `,
      [
        account.personalId,
        account.playerName,
        account.secretHash,
        account.pinSalt,
        account.pinHash,
        JSON.stringify(account.profileSnapshot || {}),
      ],
    );
  } catch {
    await disablePool('Gagal menyimpan akun PostgreSQL — beralih ke in-memory.');
  }
}

// --- Session & Auth helpers ---
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() ||
  process.env.WORLD_SESSION_SECRET?.trim() ||
  crypto.createHash('sha256').update(process.env.DATABASE_URL || 'techonline-vercel-default-secret').digest('hex');

const players = new Map<string, ActivePlayerState>();
const registeredAccounts = new Map<string, RegisteredAccount>();
const economies = new Map<string, EconomyState>();
const activeSessionTokens = new Map<string, { tokenHash: string; lastSeen: number }>();
const chatHistory: PlazaChatMessage[] = [];
let peakPopulation = 1;
let claimedAdminCredential: { salt: string; hash: string } | null = null;
let customQuestions: QuestionItem[] = [];
let dbInitPromise: Promise<void> | null = null;

const ACTIVE_TTL_MS = 12000;

async function ensureReady(): Promise<void> {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await initializeDatabase();
      if (databaseEnabled && chatHistory.length === 0) {
        const stored = await loadChatHistory(40);
        for (const msg of stored) {
          chatHistory.push(msg);
        }
      }
    })();
  }
  await dbInitPromise;
}

function normalizePersonalId(raw: unknown): string {
  return String(raw || '').trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 30);
}

function isValidPersonalId(personalId: string): boolean {
  return (
    personalId.length >= 3 &&
    personalId.length <= 30 &&
    !/[<>"'`\\\x00-\x1f\x7f]/.test(personalId)
  );
}

function hashSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

const V_PROFANITY_WORDS = new Set([
  'fuck', 'fucking', 'fucker', 'fucked', 'motherfucker', 'mf', 'shit', 'bullshit',
  'bitch', 'bitches', 'asshole', 'bastard', 'dick', 'cock', 'pussy', 'whore', 'slut',
  'cunt', 'porn', 'porno', 'hentai', 'bokep', 'ngentot', 'entot', 'ngentod', 'kentot',
  'kontol', 'kntl', 'memek', 'mmk', 'pepek', 'puki', 'pukimak', 'kimak', 'pantek',
  'panteq', 'jancok', 'jancuk', 'dancok', 'cok', 'cuk', 'jembut', 'itil', 'toket',
  'tetek', 'coli', 'colmek', 'ngaceng', 'sange', 'lonte', 'perek', 'pecun', 'jablay',
  'pelacur', 'anjing', 'anjir', 'anjrit', 'anjg', 'njir', 'njing', 'asu', 'asuu',
  'bangsat', 'bgst', 'bajingan', 'keparat', 'kampret', 'brengsek', 'tai', 'taik', 'tae',
  'goblok', 'gblk', 'tolol', 'tll', 'bego', 'idiot', 'dungu', 'bacot', 'bacod', 'bcot',
  'babi', 'monyet', 'kunyuk', 'setan', 'kys',
]);
const V_BULLYING_PHRASES = [
  'mati aja', 'mati aj', 'mati lo', 'mati lu', 'mati kau', 'bunuh diri',
  'kill yourself', 'go die', 'sampah masyarakat', 'anak haram', 'dasar bodoh',
  'dasar tolol', 'dasar goblok', 'dasar bego', 'dasar cupu', 'pecundang',
  'gak guna', 'ga guna', 'tidak berguna', 'muka jelek', 'bapak kau', 'emak kau', 'mak lo',
];
const V_COMPACT_BAD = [
  'fuck', 'shit', 'bitch', 'asshole', 'pussy', 'porno', 'bokep', 'ngentot',
  'ngentod', 'kontol', 'memek', 'pepek', 'pukimak', 'pantek', 'jancok', 'jancuk',
  'jembut', 'lonte', 'pelacur', 'bangsat', 'bajingan', 'goblok', 'anjing',
  'bunuhdiri', 'killyourself',
];
const V_LEET: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i',
};
const V_PROFANITY_SINGLE = new Set(Array.from(V_PROFANITY_WORDS).map((w) => w.replace(/(.)\1+/g, '$1')));

function detectUnsafeChat(rawText: string): 'profanity' | 'bullying' | null {
  const stripped = String(rawText || '').replace(/[\u200B-\u200D\uFEFF]/g, '').toLowerCase();
  let mapped = '';
  for (let i = 0; i < stripped.length; i += 1) {
    mapped += V_LEET[stripped[i]] ?? stripped[i];
  }
  const normalized = mapped.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return null;
  for (const phrase of V_BULLYING_PHRASES) {
    if (normalized.includes(phrase)) return 'bullying';
  }
  for (const w of normalized.split(' ').filter(Boolean)) {
    const c2 = w.replace(/(.)\1{2,}/g, '$1$1');
    const c1 = w.replace(/(.)\1+/g, '$1');
    if (V_PROFANITY_WORDS.has(w) || V_PROFANITY_WORDS.has(c2) || V_PROFANITY_SINGLE.has(c1)) {
      return 'profanity';
    }
    if (V_COMPACT_BAD.some((root) => w.includes(root) || c2.includes(root))) {
      return 'profanity';
    }
  }
  const rawTokens = stripped.split(/[^a-z0-9@$!]+/).filter(Boolean);
  let shortRun = '';
  for (let i = 0; i <= rawTokens.length; i += 1) {
    const tok = rawTokens[i] || '';
    if (tok.length > 0 && tok.length <= 2) {
      for (let j = 0; j < tok.length; j += 1) shortRun += V_LEET[tok[j]] ?? tok[j];
    } else {
      if (shortRun.length >= 3) {
        const s1 = shortRun.replace(/(.)\1+/g, '$1');
        if (V_COMPACT_BAD.some((bw) => shortRun.includes(bw) || s1.includes(bw.replace(/(.)\1+/g, '$1')))) {
          return 'profanity';
        }
      }
      shortRun = '';
    }
  }
  return null;
}

function moderateVercelChat(rawText: string): { allowed: boolean; cleanText: string; reason?: string } {
  const cleanText = String(rawText || '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!cleanText) return { allowed: false, cleanText: '', reason: 'Pesan masih kosong.' };
  const issue = detectUnsafeChat(cleanText);
  if (issue === 'bullying') {
    return {
      allowed: false,
      cleanText,
      reason: 'Pesan ditahan: Mari jaga adab, budaya saling menghormati, dan hindari perundungan.',
    };
  }
  if (issue === 'profanity') {
    return {
      allowed: false,
      cleanText,
      reason: 'Pesan ditahan: Mohon gunakan bahasa sopan dan ramah anak demi kenyamanan bersama.',
    };
  }
  return { allowed: true, cleanText };
}

function sanitizeChatDisplay(rawText: string): string {
  const t = String(rawText || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!t) return '';
  return detectUnsafeChat(t) ? '[Pesan disaring demi menjaga adab & kenyamanan anak]' : t;
}

function timingSafeCompareString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function createPinHash(pin: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPinHash(pin: string, salt: string | null, hash: string | null): boolean {
  if (!salt || !hash || !pin) return false;
  try {
    const derived = crypto.scryptSync(pin, salt, 64);
    const stored = Buffer.from(hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function issueSignedSessionToken(personalId: string, secretHash: string): string {
  const payload = {
    pid: personalId,
    sh: secretHash.slice(0, 16),
    exp: Date.now() + 24 * 60 * 60 * 1000,
    n: crypto.randomBytes(6).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const token = `${encoded}.${sig}`;
  activeSessionTokens.set(personalId, { tokenHash: hashSecret(token), lastSeen: Date.now() });
  return token;
}

function verifySignedSessionToken(token: string, personalId: string, secretHash: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!timingSafeCompareString(sig, expected)) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      pid?: string;
      sh?: string;
      exp?: number;
    };
    return (
      payload.pid === personalId &&
      payload.sh === secretHash.slice(0, 16) &&
      typeof payload.exp === 'number' &&
      Date.now() <= payload.exp
    );
  } catch {
    return false;
  }
}

function issueAdminToken(): string {
  const payload = { role: 'admin', exp: Date.now() + 8 * 60 * 60 * 1000, n: crypto.randomBytes(8).toString('hex') };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(token: string | null): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!timingSafeCompareString(sig, expected)) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as { role?: string; exp?: number };
    return payload.role === 'admin' && typeof payload.exp === 'number' && Date.now() <= payload.exp;
  } catch {
    return false;
  }
}

function sweepStalePlayers(now = Date.now()): void {
  for (const [id, plr] of players.entries()) {
    if (now - plr.lastSeen > ACTIVE_TTL_MS) {
      players.delete(id);
    }
  }
  for (const [pid, sess] of activeSessionTokens.entries()) {
    if (now - sess.lastSeen > ACTIVE_TTL_MS && !players.has(pid)) {
      activeSessionTokens.delete(pid);
    }
  }
}

function isAccountActive(personalId: string, token?: string): boolean {
  const now = Date.now();
  sweepStalePlayers(now);
  const plr = players.get(personalId);
  const sess = activeSessionTokens.get(personalId);
  const tokenHash = token ? hashSecret(token) : null;
  if (tokenHash && sess && sess.tokenHash === tokenHash) {
    return false;
  }
  if (plr && now - plr.lastSeen <= ACTIVE_TTL_MS) return true;
  if (sess && now - sess.lastSeen <= 3500) return true;
  return false;
}

function getWorldMetrics() {
  peakPopulation = Math.max(peakPopulation, players.size, registeredAccounts.size);
  return computeWorldMetrics(peakPopulation, players.size);
}

function sanitizeInventory(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const entries: Array<[string, number]> = [];
  for (const [key, count] of Object.entries(value)) {
    if (!VALID_ITEM_IDS.has(key)) continue;
    const num = Math.floor(Number(count));
    if (!Number.isFinite(num) || num <= 0) continue;
    entries.push([key, Math.min(50000, num)]);
  }
  return Object.fromEntries(entries);
}

function sanitizeProfileSnapshot(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (typeof obj.era === 'string' && VALID_ERA_SET.has(obj.era)) out.era = obj.era;
  if (Number.isFinite(Number(obj.level))) out.level = Math.max(1, Math.min(999, Math.floor(Number(obj.level))));
  if (Number.isFinite(Number(obj.xp))) out.xp = Math.max(0, Math.min(100000000, Math.floor(Number(obj.xp))));
  if (typeof obj.equippedWeapon === 'string' && VALID_WEAPON_SET.has(obj.equippedWeapon)) out.equippedWeapon = obj.equippedWeapon;
  if (typeof obj.equippedArmor === 'string' && VALID_ARMOR_SET.has(obj.equippedArmor)) out.equippedArmor = obj.equippedArmor;
  if (typeof obj.equippedTool === 'string' && VALID_TOOL_SET.has(obj.equippedTool)) out.equippedTool = obj.equippedTool;
  if (obj.activeVehicle === null || (typeof obj.activeVehicle === 'string' && VALID_VEHICLE_SET.has(obj.activeVehicle))) {
    out.activeVehicle = obj.activeVehicle;
  }
  if (Number.isFinite(Number(obj.homeTier))) out.homeTier = Math.max(0, Math.min(5, Math.floor(Number(obj.homeTier))));
  const hp = obj.homePos as { x?: unknown; z?: unknown } | null | undefined;
  if (hp && Number.isFinite(Number(hp.x)) && Number.isFinite(Number(hp.z))) {
    out.homePos = { x: Number(hp.x), z: Number(hp.z) };
  }
  if (typeof obj.torchLit === 'boolean') out.torchLit = obj.torchLit;
  if (Array.isArray(obj.unlockedTechs)) {
    out.unlockedTechs = obj.unlockedTechs.filter((t): t is string => typeof t === 'string').slice(0, 60);
  }
  if (Array.isArray(obj.discoveredExperiments)) {
    out.discoveredExperiments = obj.discoveredExperiments.filter((t): t is string => typeof t === 'string').slice(0, 60);
  }
  if (Array.isArray(obj.ownedVehicles)) {
    out.ownedVehicles = obj.ownedVehicles.filter((v): v is string => typeof v === 'string' && VALID_VEHICLE_SET.has(v)).slice(0, 20);
  }
  if (Array.isArray(obj.discoveredFish)) {
    out.discoveredFish = obj.discoveredFish.filter((f): f is string => typeof f === 'string').slice(0, 40);
  }
  if (Array.isArray(obj.discoveredBeasts)) {
    out.discoveredBeasts = obj.discoveredBeasts.filter((b): b is string => typeof b === 'string').slice(0, 40);
  }
  if (Number.isFinite(Number(obj.completedDiscoveries))) {
    out.completedDiscoveries = Math.max(0, Math.min(100000, Math.floor(Number(obj.completedDiscoveries))));
  }
  return out;
}

async function getAccount(personalId: string): Promise<RegisteredAccount | null> {
  const mem = registeredAccounts.get(personalId);
  if (mem) return mem;
  if (databaseEnabled) {
    const dbAcc = await loadAccount(personalId);
    if (dbAcc) {
      registeredAccounts.set(personalId, dbAcc);
      return dbAcc;
    }
  }
  return null;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get('/api/health', async (_req, res) => {
  await ensureReady();
  res.json({
    ok: true,
    runtime: 'vercel-serverless',
    database: databaseEnabled ? 'postgresql' : 'memory',
    onlinePlayers: players.size,
    worldMetrics: getWorldMetrics(),
    fallbackQuestions: FALLBACK_QUESTION_COUNT,
  });
});

app.get('/api/auth/accounts', async (_req, res) => {
  await ensureReady();
  sweepStalePlayers();
  res.json({
    onlinePlayers: Array.from(players.values()).map((p) => ({
      personalId: p.personalId,
      playerName: p.playerName,
      era: p.era,
      level: p.level,
    })),
    worldMetrics: getWorldMetrics(),
  });
});

app.get('/api/auth/check', async (req, res) => {
  await ensureReady();
  const personalId = normalizePersonalId(req.query.id);
  if (personalId.length < 3) {
    res.json({ personalId, registered: false, active: false, hasPin: false });
    return;
  }
  const account = await getAccount(personalId);
  res.json({
    personalId,
    registered: Boolean(account),
    active: isAccountActive(personalId),
    hasPin: Boolean(account?.pinHash),
    playerName: account?.playerName || null,
  });
});

app.post('/api/auth/enter', async (req, res) => {
  try {
    await ensureReady();
    const body = (req.body || {}) as Record<string, unknown>;
    const mode = body.mode === 'create' ? 'create' : body.mode === 'resume' ? 'resume' : 'login';
    const personalId = normalizePersonalId(body.personalId);
    const rawName = String(body.playerName || '').trim().slice(0, 40);
    const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

    if (!isValidPersonalId(personalId)) {
      res.status(400).json({ error: 'ID Perintis harus 3–30 karakter dan tidak boleh berisi simbol < > " \' \\.' });
      return;
    }
    if (accountSecret.length < 16) {
      res.status(400).json({ error: 'Kredensial sesi perangkat tidak valid.' });
      return;
    }

    const secretHash = hashSecret(accountSecret);
    const existing = await getAccount(personalId);

    if (mode === 'create') {
      if (isAccountActive(personalId)) {
        res.status(409).json({ error: `Akun ${personalId} sedang dipakai bermain di perangkat lain.` });
        return;
      }
      if (existing) {
        res.status(409).json({ error: `ID Perintis ${personalId} sudah terdaftar. Gunakan tab Masuk Akun.` });
        return;
      }
      const pinData = pin.length >= 4 ? createPinHash(pin) : { salt: null, hash: null };
      const created: RegisteredAccount = {
        personalId,
        playerName: rawName.length >= 2 ? rawName : personalId,
        secretHash,
        pinSalt: pinData.salt,
        pinHash: pinData.hash,
        profileSnapshot: sanitizeProfileSnapshot(body.profileSnapshot),
        updatedAt: new Date().toISOString(),
      };
      registeredAccounts.set(personalId, created);
      if (databaseEnabled) await upsertAccount(created);
      const sessionToken = issueSignedSessionToken(personalId, secretHash);
      const economy = economies.get(personalId) || (await loadEconomy(personalId)) || { coins: 0, inventory: {} };
      res.status(201).json({
        ok: true,
        personalId,
        playerName: created.playerName,
        sessionToken,
        hasPin: Boolean(created.pinHash),
        economy,
        profileSnapshot: created.profileSnapshot,
        worldMetrics: getWorldMetrics(),
      });
      return;
    }

    if (!existing) {
      const pinData = pin.length >= 4 ? createPinHash(pin) : { salt: null, hash: null };
      const restored: RegisteredAccount = {
        personalId,
        playerName: rawName.length >= 2 ? rawName : personalId,
        secretHash,
        pinSalt: pinData.salt,
        pinHash: pinData.hash,
        profileSnapshot: sanitizeProfileSnapshot(body.profileSnapshot),
        updatedAt: new Date().toISOString(),
      };
      registeredAccounts.set(personalId, restored);
      if (databaseEnabled) await upsertAccount(restored);
      const sessionToken = issueSignedSessionToken(personalId, secretHash);
      const economy = economies.get(personalId) || (await loadEconomy(personalId));
      res.json({
        ok: true,
        restored: true,
        personalId,
        playerName: restored.playerName,
        sessionToken,
        hasPin: Boolean(restored.pinHash),
        economy: economy || null,
        profileSnapshot: restored.profileSnapshot,
        worldMetrics: getWorldMetrics(),
      });
      return;
    }

    const secretMatches = existing.secretHash ? timingSafeCompareString(existing.secretHash, secretHash) : false;
    const pinMatches = pin ? verifyPinHash(pin, existing.pinSalt, existing.pinHash) : false;
    if (existing.pinHash && !secretMatches && !pinMatches) {
      res.status(403).json({ error: 'PIN Pemulihan salah untuk ID Perintis ini.' });
      return;
    }
    if (isAccountActive(personalId) && !secretMatches) {
      res.status(409).json({ error: `Akun ${personalId} sedang dipakai di perangkat atau tab lain.` });
      return;
    }
    if (!existing.pinHash || (!secretMatches && pinMatches)) {
      existing.secretHash = secretHash;
    }
    existing.updatedAt = new Date().toISOString();
    registeredAccounts.set(personalId, existing);
    if (databaseEnabled) await upsertAccount(existing);
    const sessionToken = issueSignedSessionToken(personalId, secretHash);
    const economy = economies.get(personalId) || (await loadEconomy(personalId));
    res.json({
      ok: true,
      personalId,
      playerName: existing.playerName,
      sessionToken,
      hasPin: Boolean(existing.pinHash),
      economy: economy || null,
      profileSnapshot: existing.profileSnapshot || {},
      worldMetrics: getWorldMetrics(),
    });
  } catch (err) {
    console.error('[Vercel Auth] enter failed:', err);
    res.status(500).json({ error: 'Terjadi kesalahan server saat masuk.' });
  }
});

app.post('/api/auth/pin', async (req, res) => {
  await ensureReady();
  const body = (req.body || {}) as Record<string, unknown>;
  const personalId = normalizePersonalId(body.personalId);
  const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
  if (!personalId || accountSecret.length < 16 || pin.length < 4 || pin.length > 32) {
    res.status(400).json({ error: 'PIN minimal 4 karakter.' });
    return;
  }
  const secretHash = hashSecret(accountSecret);
  const account = await getAccount(personalId);
  if (account && account.secretHash && !timingSafeCompareString(account.secretHash, secretHash)) {
    res.status(403).json({ error: 'Sesi akun tidak valid.' });
    return;
  }
  const pinData = createPinHash(pin);
  const target: RegisteredAccount = account || {
    personalId,
    playerName: personalId,
    secretHash,
    pinSalt: null,
    pinHash: null,
    profileSnapshot: {},
    updatedAt: new Date().toISOString(),
  };
  target.secretHash = secretHash;
  target.pinSalt = pinData.salt;
  target.pinHash = pinData.hash;
  target.updatedAt = new Date().toISOString();
  registeredAccounts.set(personalId, target);
  if (databaseEnabled) await upsertAccount(target);
  res.json({ ok: true, hasPin: true });
});

app.post('/api/auth/logout', async (req, res) => {
  await ensureReady();
  const body = (req.body || {}) as Record<string, unknown>;
  const personalId = normalizePersonalId(body.personalId);
  if (personalId) {
    players.delete(personalId);
    activeSessionTokens.delete(personalId);
  }
  res.json({ ok: true });
});

app.post('/api/world/sync', async (req, res) => {
  try {
    await ensureReady();
    const body = (req.body || {}) as Record<string, unknown>;
    const personalId = normalizePersonalId(body.personalId);
    const playerName = String(body.playerName || personalId).trim().slice(0, 50);
    const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
    const sessionToken = typeof body.sessionToken === 'string' ? body.sessionToken.trim() : '';
    if (!personalId || accountSecret.length < 16) {
      res.status(400).json({ error: 'Sesi akun tidak valid.' });
      return;
    }

    const secretHash = hashSecret(accountSecret);
    if (sessionToken && !verifySignedSessionToken(sessionToken, personalId, secretHash)) {
      res.status(403).json({ error: 'Token sesi kedaluwarsa. Muat ulang halaman.' });
      return;
    }

    const worldMetrics = getWorldMetrics();
    const rawEra = String(body.era || 'kegelapan').slice(0, 24);
    const rawWeapon = String(body.equippedWeapon || 'tangan-kosong').slice(0, 32);
    const rawArmor = String(body.equippedArmor || 'kain-lusuh').slice(0, 32);
    const rawTool = String(body.equippedTool || 'tangan').slice(0, 32);
    const rawVehicle = body.activeVehicle ? String(body.activeVehicle).slice(0, 32) : null;
    const rawHomePos = body.homePos as { x?: unknown; z?: unknown } | null | undefined;
    const homePos =
      rawHomePos && Number.isFinite(Number(rawHomePos.x)) && Number.isFinite(Number(rawHomePos.z))
        ? {
            x: Number(wrapCoord(Number(rawHomePos.x), worldMetrics.worldSize).toFixed(2)),
            z: Number(wrapCoord(Number(rawHomePos.z), worldMetrics.worldSize).toFixed(2)),
          }
        : null;

    players.set(personalId, {
      socketId: `http_${personalId}`,
      personalId,
      playerName: playerName || personalId,
      x: Number.isFinite(Number(body.x)) ? Number(wrapCoord(Number(body.x), worldMetrics.worldSize).toFixed(2)) : 0,
      y: Number.isFinite(Number(body.y)) ? Number(wrapCoord(Number(body.y), worldMetrics.worldSize).toFixed(2)) : 0,
      status: 'idle',
      wins: 0,
      matches: 0,
      era: VALID_ERA_SET.has(rawEra) ? rawEra : 'kegelapan',
      level: Math.max(1, Math.min(999, Math.floor(Number(body.level) || 1))),
      equippedWeapon: VALID_WEAPON_SET.has(rawWeapon) ? rawWeapon : 'tangan-kosong',
      equippedArmor: VALID_ARMOR_SET.has(rawArmor) ? rawArmor : 'kain-lusuh',
      equippedTool: VALID_TOOL_SET.has(rawTool) ? rawTool : 'tangan',
      activeVehicle: rawVehicle && VALID_VEHICLE_SET.has(rawVehicle) ? rawVehicle : null,
      homeTier: Math.max(0, Math.min(5, Math.floor(Number(body.homeTier) || 0))),
      homePos,
      torchLit: Boolean(body.torchLit),
      resourceScore: Math.max(0, Math.min(10000000, Math.floor(Number(body.resourceScore) || 0))),
      lastSeen: Date.now(),
    });
    if (sessionToken) {
      activeSessionTokens.set(personalId, { tokenHash: hashSecret(sessionToken), lastSeen: Date.now() });
    }

    const incomingInv = sanitizeInventory(body.inventory);
    const storedEconomy = economies.get(personalId) || (await loadEconomy(personalId));
    const economy: EconomyState = storedEconomy || { coins: 0, inventory: incomingInv };
    if (body.inventory && typeof body.inventory === 'object') {
      economy.inventory = incomingInv;
    }
    economies.set(personalId, economy);
    if (databaseEnabled) {
      await upsertEconomy(personalId, playerName || personalId, economy);
    }

    if (body.profileSnapshot) {
      const existingAcc = await getAccount(personalId);
      const snapshot = sanitizeProfileSnapshot(body.profileSnapshot);
      const updatedAcc: RegisteredAccount = existingAcc
        ? { ...existingAcc, profileSnapshot: snapshot, updatedAt: new Date().toISOString() }
        : {
            personalId,
            playerName: playerName || personalId,
            secretHash,
            pinSalt: null,
            pinHash: null,
            profileSnapshot: snapshot,
            updatedAt: new Date().toISOString(),
          };
      registeredAccounts.set(personalId, updatedAcc);
      if (databaseEnabled) await upsertAccount(updatedAcc);
    }

    sweepStalePlayers();
    res.json({
      ok: true,
      players: Array.from(players.values()),
      chatHistory: chatHistory.slice(-40),
      marketListings: [],
      economy,
      worldMetrics: getWorldMetrics(),
    });
  } catch (err) {
    console.error('[Vercel World] sync failed:', err);
    res.status(500).json({ error: 'Gagal menyinkronkan dunia.' });
  }
});

app.post('/api/world/chat', async (req, res) => {
  try {
    await ensureReady();
    const body = (req.body || {}) as Record<string, unknown>;
    const personalId = normalizePersonalId(body.personalId);
    const playerName = String(body.playerName || personalId).trim().slice(0, 50);
    const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
    const sessionToken = typeof body.sessionToken === 'string' ? body.sessionToken.trim() : '';
    const rawText = String(body.text || '').trim().slice(0, 160);
    const rawChannel = String(body.channel || 'dunia');
    const channel: 'dunia' | 'bursa' | 'area' =
      rawChannel === 'bursa' ? 'bursa' : rawChannel === 'area' ? 'area' : 'dunia';

    if (!personalId || accountSecret.length < 16 || !rawText) {
      res.status(400).json({ error: 'Pesan atau sesi tidak valid.' });
      return;
    }
    const mod = moderateVercelChat(rawText);
    if (!mod.allowed) {
      res.status(400).json({ error: mod.reason || 'Mohon gunakan bahasa sopan dan ramah anak.' });
      return;
    }
    const text = mod.cleanText;
    const secretHash = hashSecret(accountSecret);
    if (sessionToken && !verifySignedSessionToken(sessionToken, personalId, secretHash)) {
      res.status(403).json({ error: 'Sesi chat kedaluwarsa. Muat ulang halaman.' });
      return;
    }

    const sender = players.get(personalId);
    if (sender) sender.lastSeen = Date.now();

    const chatMsg: PlazaChatMessage = {
      id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      senderId: personalId,
      senderName: sender?.playerName || playerName || personalId,
      senderEra: sender?.era || 'kegelapan',
      channel,
      text,
      timestamp: new Date().toISOString(),
    };
    chatHistory.push(chatMsg);
    if (chatHistory.length > 60) chatHistory.shift();
    if (databaseEnabled) await saveChatMessage(chatMsg);

    if (channel === 'area' && sender) {
      const worldSize = getWorldMetrics().worldSize;
      wrappedDistance(sender.x, sender.y, sender.x, sender.y, worldSize);
    }

    res.json({ ok: true, message: chatMsg });
  } catch (err) {
    console.error('[Vercel World] chat failed:', err);
    res.status(500).json({ error: 'Gagal mengirim pesan.' });
  }
});

app.get('/api/admin/status', (req, res) => {
  const envCode = (process.env.ADMIN_INPUT_CODE || '').trim();
  const configured = envCode.length > 0 || claimedAdminCredential !== null;
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  res.json({
    configured,
    needsClaim: !configured,
    usingEnvSecret: envCode.length > 0,
    authenticated: verifyAdminToken(token),
  });
});

app.post('/api/admin/claim', (req, res) => {
  const envCode = (process.env.ADMIN_INPUT_CODE || '').trim();
  if (envCode.length > 0 || claimedAdminCredential !== null) {
    res.status(409).json({ error: 'Kode masuk guru sudah dikonfigurasi.' });
    return;
  }
  const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (rawCode.length < 4 || rawCode.length > 64) {
    res.status(400).json({ error: 'Kode masuk guru harus 4 hingga 64 karakter.' });
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(rawCode, salt, 64).toString('hex');
  claimedAdminCredential = { salt, hash };
  res.status(201).json({ token: issueAdminToken(), authenticated: true });
});

app.post('/api/admin/login', (req, res) => {
  const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const envCode = (process.env.ADMIN_INPUT_CODE || '').trim();
  let valid = false;
  if (envCode.length > 0) {
    valid = timingSafeCompareString(rawCode, envCode);
  } else if (claimedAdminCredential) {
    const derived = crypto.scryptSync(rawCode, claimedAdminCredential.salt, 64);
    const stored = Buffer.from(claimedAdminCredential.hash, 'hex');
    valid = derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
  }
  if (!valid) {
    res.status(401).json({ error: 'Kode masuk guru salah.' });
    return;
  }
  res.json({ token: issueAdminToken(), authenticated: true });
});

app.get('/api/admin/verify', (req, res) => {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  if (!verifyAdminToken(token)) {
    res.status(401).json({ authenticated: false, error: 'Sesi guru berakhir.' });
    return;
  }
  res.json({ authenticated: true });
});

app.post('/api/arena/questions', (req, res) => {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Hanya Admin terverifikasi yang dapat memperbarui soal.' });
    return;
  }
  const rawList = Array.isArray(req.body?.questions) ? (req.body.questions as unknown[]).slice(0, 500) : [];
  customQuestions = rawList.filter((q: unknown): q is QuestionItem =>
    Boolean(q && typeof (q as { prompt?: unknown }).prompt === 'string'),
  );
  res.json({ ok: true, count: customQuestions.length });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ code: 'API_NOT_FOUND', error: 'Endpoint server game tidak ditemukan.' });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Vercel API] unhandled error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Terjadi kesalahan internal server.' });
  }
});

export default app;
