import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import {
  FALLBACK_QUESTIONS,
} from '../src/data/questions';
import {
  ARMORS,
  ERA_ORDER,
  ITEMS,
  TOOL_ORDER,
  VEHICLE_BLUEPRINTS,
  WEAPONS,
} from '../src/gameData';
import type { QuestionItem } from '../src/types/game';
import {
  databaseEnabled,
  initializeDatabase,
  loadAccount,
  loadChatHistory,
  loadEconomy,
  saveChatMessage,
  upsertAccount,
  upsertEconomy,
} from '../src/server/database';
import {
  computeWorldMetrics,
  wrapCoord,
  wrappedDistance,
} from '../src/utils/worldMath';

dotenv.config();

const VALID_ITEM_IDS = new Set<string>([
  ...Object.keys(ITEMS),
  ...WEAPONS.map((w) => w.id),
  ...ARMORS.map((a) => a.id),
]);
const VALID_ERA_SET = new Set<string>(ERA_ORDER);
const VALID_WEAPON_SET = new Set<string>(WEAPONS.map((w) => w.id));
const VALID_ARMOR_SET = new Set<string>(ARMORS.map((a) => a.id));
const VALID_TOOL_SET = new Set<string>(TOOL_ORDER);
const VALID_VEHICLE_SET = new Set<string>(VEHICLE_BLUEPRINTS.map((v) => v.id));

const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() ||
  process.env.WORLD_SESSION_SECRET?.trim() ||
  crypto.createHash('sha256').update(process.env.DATABASE_URL || 'techonline-vercel-default-secret').digest('hex');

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
          chatHistory.push({
            id: msg.id,
            senderId: msg.senderId,
            senderName: msg.senderName,
            senderEra: msg.senderEra,
            channel: msg.channel || 'dunia',
            text: msg.text,
            timestamp: msg.timestamp,
          });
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
      const loaded: RegisteredAccount = {
        personalId: dbAcc.personalId,
        playerName: dbAcc.playerName,
        secretHash: dbAcc.secretHash,
        pinSalt: dbAcc.pinSalt,
        pinHash: dbAcc.pinHash,
        profileSnapshot: dbAcc.profileSnapshot || {},
        updatedAt: new Date().toISOString(),
      };
      registeredAccounts.set(personalId, loaded);
      return loaded;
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
    fallbackQuestions: FALLBACK_QUESTIONS.length,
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
    const text = String(body.text || '').trim().slice(0, 160);
    const rawChannel = String(body.channel || 'dunia');
    const channel: 'dunia' | 'bursa' | 'area' =
      rawChannel === 'bursa' ? 'bursa' : rawChannel === 'area' ? 'area' : 'dunia';

    if (!personalId || accountSecret.length < 16 || !text) {
      res.status(400).json({ error: 'Pesan atau sesi tidak valid.' });
      return;
    }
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

export default app;
