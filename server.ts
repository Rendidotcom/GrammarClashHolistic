import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  FALLBACK_QUESTIONS,
  prepareQuestionWithShuffledOptions,
  shuffleArray,
} from './src/data/questions.ts';
import {
  ACCESSORIES,
  ARMORS,
  ERA_ORDER,
  getCaveBossSpec,
  ITEMS,
  TECHNOLOGIES,
  TOOL_ORDER,
  VEHICLE_BLUEPRINTS,
  WEAPONS,
} from './src/gameData.ts';
import type { QuestionItem } from './src/types/game.ts';
import {
  claimParcel,
  createParcel,
  databaseEnabled,
  getServerSigningSecret,
  initializeDatabase,
  loadAccount,
  loadAllDiskAccounts,
  loadAllDiskEconomies,
  loadChatHistory,
  loadDiskMarketListings,
  loadEconomy,
  loadFishAuctions,
  loadFishExhibits,
  loadPendingParcels,
  saveChatMessage,
  saveDiskMarketListings,
  saveFishAuctions,
  saveFishExhibits,
  type StoredFishAuction,
  type StoredFishExhibit,
  upsertAccount,
  upsertEconomy,
} from './src/server/database.ts';
import {
  computeWorldMetrics,
  wrapCoord,
  wrappedDistance,
} from './src/utils/worldMath.ts';
import { moderateChatMessage, sanitizeDisplayChatText } from './src/utils/chatModeration.ts';

dotenv.config();

const VALID_ACCESSORY_SET = new Set<string>(ACCESSORIES.map((a) => a.id));
const VALID_CAVE_SET = new Set<string>(['gua_teras', 'gua_pintu', 'gua_pawon', 'gua_pindul', 'gua_atap']);
const VALID_ITEM_IDS = new Set<string>([
  ...Object.keys(ITEMS),
  ...WEAPONS.map((w) => w.id),
  ...ARMORS.map((a) => a.id),
  ...VALID_ACCESSORY_SET,
]);
const VALID_ERA_SET = new Set<string>(ERA_ORDER);
const VALID_WEAPON_SET = new Set<string>(WEAPONS.map((w) => w.id));
const VALID_ARMOR_SET = new Set<string>(ARMORS.map((a) => a.id));
const VALID_TOOL_SET = new Set<string>(TOOL_ORDER);
const VALID_VEHICLE_SET = new Set<string>(VEHICLE_BLUEPRINTS.map((v) => v.id));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
let economySigningSecret =
  process.env.WORLD_SESSION_SECRET?.trim() ||
  process.env.ADMIN_SESSION_SECRET?.trim() ||
  SESSION_SECRET;

interface ClaimedAdminCredential {
  salt: string;
  hash: string;
}

let claimedAdminCredential: ClaimedAdminCredential | null = null;
// Server-side synced teacher/admin questions for online MMORPG duels
let serverCustomQuestions: QuestionItem[] = [];

function getEnvAdminCode(): string {
  return (process.env.ADMIN_INPUT_CODE || '').trim();
}

function timingSafeCompareString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyClaimedCode(code: string, cred: ClaimedAdminCredential): boolean {
  const derived = crypto.scryptSync(code, cred.salt, 64);
  const stored = Buffer.from(cred.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function issueAdminToken(): string {
  const payload = {
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 8 * 60 * 60 * 1000,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(token: string | undefined | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (payload.role !== 'admin') return false;
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) return false;
    return true;
  } catch {
    return false;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return null;
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

/* ============================================================
   MMORPG ARENA LOBBY & SERVER-AUTHORITATIVE 2P DUEL ENGINE
   ============================================================ */
interface OnlinePlayer {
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
  equippedAccessory: string;
  equippedTool: string;
  activeVehicle: string | null;
  activeCaveId: string | null;
  homeTier: number;
  homePos: { x: number; z: number } | null;
  torchLit: boolean;
  resourceScore: number;
  roomId: string | null;
  lastSeen: number;
  sessionTokenHash?: string;
  ws?: WebSocket;
}

interface EconomyState {
  coins: number;
  inventory: Record<string, number>;
}

interface TradeOffer {
  id: string;
  fromSocketId: string;
  fromPersonalId: string;
  fromName: string;
  toPersonalId: string;
  toName: string;
  item: string;
  quantity: number;
  price: number;
  createdAt: string;
}

interface MarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerEra: string;
  item: string;
  quantity: number;
  pricePerUnit: number;
  createdAt: string;
}

interface Parcel {
  id: string;
  fromName: string;
  item: string;
  quantity: number;
  message: string;
  sentAt: string;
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

interface PendingChallenge {
  challengeId: string;
  fromSocketId: string;
  toSocketId: string;
  deck: string;
  createdAt: number;
}

interface ServerDuelRoom {
  roomId: string;
  p1SocketId: string;
  p2SocketId: string;
  p1PersonalId: string;
  p2PersonalId: string;
  p1Name: string;
  p2Name: string;
  deck: string;
  questions: QuestionItem[];
  qIndex: number;
  roundNumber: number;
  maxRounds: number;
  p1Hp: number;
  p2Hp: number;
  p1Combo: number;
  p2Combo: number;
  p1Score: number;
  p2Score: number;
  timeLeft: number;
  isTransitioning: boolean;
  matchEnded: boolean;
  tickTimer: NodeJS.Timeout | null;
  nextTimer: NodeJS.Timeout | null;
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

interface ActiveSession {
  personalId: string;
  tokenHash: string;
  issuedAt: number;
  lastSeen: number;
}

const players = new Map<string, OnlinePlayer>();
const registeredAccounts = new Map<string, RegisteredAccount>();
const activeSessions = new Map<string, ActiveSession>();
const accountSecretHashes = new Map<string, string>();
const economies = new Map<string, EconomyState>();
const syncRateWindow = new Map<string, { windowStart: number; gained: number }>();
const adminAuthAttempts = new Map<string, { count: number; resetAt: number }>();
const pendingHttpNotices = new Map<string, string[]>();
const claimedMilestones = new Map<string, Set<string>>();
const tradeOffers = new Map<string, TradeOffer>();
const marketListings = new Map<string, MarketListing>();
const fishExhibits = new Map<string, StoredFishExhibit>();
const fishAuctions = new Map<string, StoredFishAuction>();
interface PendingBossLoot {
  id: string;
  bossId: string;
  bossName: string;
  bossLevel: number;
  itemId: string;
  itemName: string;
  quantity: number;
  approvals: string[];
  createdAt: string;
}

interface PartyState {
  id: string;
  name: string;
  leaderId: string;
  memberIds: string[];
  members: Array<{ personalId: string; playerName: string }>;
  lootMode: 'auto' | 'approval';
  raidLevel: number;
  pendingLoot: PendingBossLoot[];
  createdAt: string;
}

interface RaidBossState {
  key: string;
  caveId: 'gua_pindul' | 'gua_atap';
  bossId: string;
  bossName: string;
  bossLevel: number;
  hp: number;
  maxHp: number;
  defeated: boolean;
  defeatedAt: number | null;
  updatedAt: number;
}

const parcels = new Map<string, Parcel[]>();
const parties = new Map<string, PartyState>();
const raidBosses = new Map<string, RaidBossState>();
const pendingChallenges = new Map<string, PendingChallenge>();
const duelRooms = new Map<string, ServerDuelRoom>();
const chatHistory: PlazaChatMessage[] = [];
const WORLD_ZONE = 'bumi-nusantara';
const WORLD_CAPACITY = 200;
const HTTP_ACTIVE_TTL_MS = 65000;
const WS_STALE_TTL_MS = 75000;
const AUTH_GRACE_TTL_MS = 12000;
let peakWorldPopulation = 1;
let quickMatchWaiterId: string | null = null;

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

function getCurrentWorldMetrics() {
  peakWorldPopulation = Math.max(
    peakWorldPopulation,
    players.size,
    accountSecretHashes.size,
    registeredAccounts.size,
  );
  return computeWorldMetrics(peakWorldPopulation, players.size);
}

function hashSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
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

function sweepStaleSessions(now = Date.now()): boolean {
  let removedAny = false;
  for (const [key, plr] of players.entries()) {
    if (!plr.ws) {
      if (now - plr.lastSeen > HTTP_ACTIVE_TTL_MS) {
        players.delete(key);
        removedAny = true;
      }
      continue;
    }
    if (plr.ws.readyState !== WebSocket.OPEN || now - plr.lastSeen > WS_STALE_TTL_MS) {
      try {
        plr.ws.terminate();
      } catch {
        // ignore
      }
      players.delete(key);
      removedAny = true;
    }
  }
  for (const [pid, sess] of activeSessions.entries()) {
    const hasOpenWs = Array.from(players.values()).some(
      (p) =>
        p.personalId === pid &&
        p.ws &&
        p.ws.readyState === WebSocket.OPEN &&
        now - p.lastSeen <= WS_STALE_TTL_MS,
    );
    const hasFreshHttp = Array.from(players.values()).some(
      (p) => p.personalId === pid && !p.ws && now - p.lastSeen < HTTP_ACTIVE_TTL_MS,
    );
    const inGrace = now - sess.lastSeen < AUTH_GRACE_TTL_MS;
    if (!hasOpenWs && !hasFreshHttp && !inGrace) {
      activeSessions.delete(pid);
    }
  }
  return removedAny;
}

function isAccountCurrentlyActive(personalId: string, excludeTokenHash?: string | null): boolean {
  const now = Date.now();
  sweepStaleSessions(now);
  const existingSession = activeSessions.get(personalId);
  if (excludeTokenHash && existingSession && existingSession.tokenHash === excludeTokenHash) {
    return false;
  }
  if (existingSession && excludeTokenHash && existingSession.tokenHash !== excludeTokenHash) {
    return true;
  }
  for (const plr of players.values()) {
    if (plr.personalId !== personalId) continue;
    if (excludeTokenHash && plr.sessionTokenHash && plr.sessionTokenHash === excludeTokenHash) {
      continue;
    }
    if (plr.ws && plr.ws.readyState === WebSocket.OPEN && now - plr.lastSeen <= WS_STALE_TTL_MS) {
      return true;
    }
    if (!plr.ws && now - plr.lastSeen < HTTP_ACTIVE_TTL_MS) return true;
  }
  if (existingSession && now - existingSession.lastSeen < AUTH_GRACE_TTL_MS) {
    return true;
  }
  return false;
}

function issuePlayerSession(personalId: string): string {
  const token = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  activeSessions.set(personalId, {
    personalId,
    tokenHash: hashSecret(token),
    issuedAt: now,
    lastSeen: now,
  });
  return token;
}

function releaseAccountSession(personalId: string, reason: string, closeCode = 1000, silent = false): void {
  activeSessions.delete(personalId);
  let removed = false;
  for (const [key, player] of players.entries()) {
    if (player.personalId !== personalId) continue;
    players.delete(key);
    removed = true;
    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
      try {
        player.ws.close(closeCode, reason);
      } catch {
        // ignore
      }
    }
  }
  if (removed && !silent) {
    broadcastLobbyPositions();
  }
}

function sanitizeProfileSnapshot(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (typeof obj.era === 'string' && VALID_ERA_SET.has(obj.era)) out.era = obj.era;
  if (Number.isFinite(Number(obj.level))) out.level = Math.max(1, Math.min(999, Math.floor(Number(obj.level))));
  if (Number.isFinite(Number(obj.xp))) out.xp = Math.max(0, Math.min(100000000, Math.floor(Number(obj.xp))));
  if (typeof obj.equippedWeapon === 'string' && VALID_WEAPON_SET.has(obj.equippedWeapon)) {
    out.equippedWeapon = obj.equippedWeapon;
  }
  if (typeof obj.equippedArmor === 'string' && VALID_ARMOR_SET.has(obj.equippedArmor)) {
    out.equippedArmor = obj.equippedArmor;
  }
  if (typeof obj.equippedAccessory === 'string' && VALID_ACCESSORY_SET.has(obj.equippedAccessory)) {
    out.equippedAccessory = obj.equippedAccessory;
  }
  if (typeof obj.equippedTool === 'string' && VALID_TOOL_SET.has(obj.equippedTool)) {
    out.equippedTool = obj.equippedTool;
  }
  if (Number.isFinite(Number(obj.maxHealth))) {
    out.maxHealth = Math.max(100, Math.min(2000, Math.floor(Number(obj.maxHealth))));
  }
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
    out.unlockedTechs = obj.unlockedTechs
      .filter((t): t is string => typeof t === 'string')
      .slice(0, 60);
  }
  if (Array.isArray(obj.discoveredExperiments)) {
    out.discoveredExperiments = obj.discoveredExperiments
      .filter((t): t is string => typeof t === 'string')
      .slice(0, 60);
  }
  if (Array.isArray(obj.ownedVehicles)) {
    out.ownedVehicles = obj.ownedVehicles
      .filter((v): v is string => typeof v === 'string' && VALID_VEHICLE_SET.has(v))
      .slice(0, 20);
  }
  if (Array.isArray(obj.discoveredFish)) {
    out.discoveredFish = obj.discoveredFish
      .filter((f): f is string => typeof f === 'string')
      .slice(0, 40);
  }
  if (Array.isArray(obj.discoveredBeasts)) {
    out.discoveredBeasts = obj.discoveredBeasts
      .filter((b): b is string => typeof b === 'string')
      .slice(0, 40);
  }
  if (Number.isFinite(Number(obj.miningLevel))) {
    out.miningLevel = Math.max(1, Math.min(10, Math.floor(Number(obj.miningLevel))));
  }
  if (Number.isFinite(Number(obj.miningXp))) {
    out.miningXp = Math.max(0, Math.min(100000000, Math.floor(Number(obj.miningXp))));
  }
  if (Array.isArray(obj.discoveredOres)) {
    out.discoveredOres = obj.discoveredOres
      .filter((o): o is string => typeof o === 'string')
      .slice(0, 40);
  }
  if (Array.isArray(obj.completedStories)) {
    out.completedStories = obj.completedStories
      .filter((s): s is string => typeof s === 'string')
      .slice(0, 40);
  }
  if (Number.isFinite(Number(obj.completedDiscoveries))) {
    out.completedDiscoveries = Math.max(0, Math.min(100000, Math.floor(Number(obj.completedDiscoveries))));
  }
  if (obj.accessoryRolls && typeof obj.accessoryRolls === 'object' && !Array.isArray(obj.accessoryRolls)) {
    const cleanRolls: Record<string, { hpBonus: number; defenseBonus: number; attackBonus: number; focus: string; rarity: string }> = {};
    for (const [accId, rawRoll] of Object.entries(obj.accessoryRolls as Record<string, unknown>)) {
      if (!VALID_ACCESSORY_SET.has(accId) || accId === 'tanpa-asesoris') continue;
      if (!rawRoll || typeof rawRoll !== 'object' || Array.isArray(rawRoll)) continue;
      const r = rawRoll as Record<string, unknown>;
      const hpBonus = Math.max(0, Math.min(400, Math.floor(Number(r.hpBonus) || 0)));
      const defenseBonus = Math.max(0, Math.min(80, Math.floor(Number(r.defenseBonus) || 0)));
      const attackBonus = Math.max(0, Math.min(80, Math.floor(Number(r.attackBonus) || 0)));
      const focus =
        r.focus === 'hp' || r.focus === 'def' || r.focus === 'atk' || r.focus === 'hybrid'
          ? r.focus
          : 'hybrid';
      const rarity =
        r.rarity === 'Epik' || r.rarity === 'Langka' || r.rarity === 'Bagus' || r.rarity === 'Biasa'
          ? r.rarity
          : 'Biasa';
      cleanRolls[accId] = { hpBonus, defenseBonus, attackBonus, focus, rarity };
    }
    out.accessoryRolls = cleanRolls;
  }
  return out;
}

async function getRegisteredAccount(personalId: string): Promise<RegisteredAccount | null> {
  const mem = registeredAccounts.get(personalId);
  if (mem) return mem;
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
    if (loaded.secretHash) {
      accountSecretHashes.set(personalId, loaded.secretHash);
    }
    const savedMilestones = loaded.profileSnapshot?._claimedMilestones;
    if (Array.isArray(savedMilestones)) {
      claimedMilestones.set(
        personalId,
        new Set(savedMilestones.filter((id): id is string => typeof id === 'string')),
      );
    }
    return loaded;
  }
  const legacySecretHash = accountSecretHashes.get(personalId);
  if (legacySecretHash) {
    const legacy: RegisteredAccount = {
      personalId,
      playerName: personalId,
      secretHash: legacySecretHash,
      pinSalt: null,
      pinHash: null,
      profileSnapshot: {},
      updatedAt: new Date().toISOString(),
    };
    registeredAccounts.set(personalId, legacy);
    return legacy;
  }
  const legacyEconomy = economies.get(personalId) || (await loadEconomy(personalId));
  if (legacyEconomy) {
    economies.set(personalId, legacyEconomy);
    return {
      personalId,
      playerName: personalId,
      secretHash: '',
      pinSalt: null,
      pinHash: null,
      profileSnapshot: {},
      updatedAt: new Date().toISOString(),
    };
  }
  return null;
}

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function checkAdminRateLimit(req: express.Request): boolean {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = adminAuthAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    adminAuthAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 8) {
    return false;
  }
  entry.count += 1;
  return true;
}

function clearAdminRateLimit(req: express.Request): void {
  adminAuthAttempts.delete(getClientIp(req));
}

function sendWs(ws: WebSocket | undefined, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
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

function pushHttpNotice(personalId: string, text: string): void {
  const list = pendingHttpNotices.get(personalId) || [];
  list.push(text);
  if (list.length > 15) list.shift();
  pendingHttpNotices.set(personalId, list);
}

function drainHttpNotices(personalId: string): string[] {
  const list = pendingHttpNotices.get(personalId) || [];
  pendingHttpNotices.delete(personalId);
  return list;
}

const COIN_EXCHANGE_MAP: Record<string, { label: string; requirements: Record<string, number>; coins: number }> = {
  kayu_pack: { label: 'Setor Kayu Hutan', requirements: { kayu: 4 }, coins: 8 },
  batu_pack: { label: 'Setor Batu Kali', requirements: { batu: 4 }, coins: 10 },
  arang_pack: { label: 'Setor Arang Kayu', requirements: { arang: 2 }, coins: 14 },
  bata_pack: { label: 'Setor Bata Bakar', requirements: { bata: 2 }, coins: 18 },
  ikan_bakar_1: { label: 'Sajian Ikan Panggang', requirements: { ikan_bakar: 1 }, coins: 24 },
  daging_bakar_1: { label: 'Sajian Daging Panggang', requirements: { daging_bakar: 1 }, coins: 26 },
  sup_ikan_1: { label: 'Sup Ikan Nutrisi', requirements: { sup_ikan_herbal: 1 }, coins: 40 },
  ikan_lentera_1: { label: 'Ikan Lentera Kolam', requirements: { ikan_lentera: 1 }, coins: 24 },
  lele_kaca_1: { label: 'Lele Kaca Transparan', requirements: { lele_kaca: 1 }, coins: 28 },
  ikan_gergaji_1: { label: 'Ikan Gergaji Mini', requirements: { ikan_gergaji: 1 }, coins: 42 },
  nautilus_1: { label: 'Nautilus Pelangi', requirements: { nautilus_pelangi: 1 }, coins: 68 },
  belut_1: { label: 'Belut Voltase', requirements: { belut_listrik: 1 }, coins: 78 },
  koi_1: { label: 'Koi Kristal Legendaris', requirements: { koi_kristal: 1 }, coins: 95 },
  taring_buas_1: { label: 'Taring Hewan Buas', requirements: { taring_buas: 1 }, coins: 36 },
  cakar_gunung_1: { label: 'Cakar Predator Gunung', requirements: { cakar_gunung: 1 }, coins: 60 },
  perak_1: { label: 'Tukar Perak Gua Tambang', requirements: { perak: 1 }, coins: 58 },
  berlian_1: { label: 'Sertifikasi Berlian Kristal', requirements: { berlian: 1 }, coins: 195 },
  mint_emas: { label: 'Cetak Koin Emas Murni', requirements: { bijih_emas: 1, batu_bara: 1 }, coins: 120 },
};

const FISH_CURATOR_BASE_COINS: Record<string, number> = {
  ikan_lentera: 28,
  lele_kaca: 34,
  ikan_gergaji: 52,
  nautilus_pelangi: 85,
  belut_listrik: 98,
  koi_kristal: 145,
};
const VALID_FISH_IDS = new Set<string>(Object.keys(FISH_CURATOR_BASE_COINS));

const COIN_MILESTONE_MAP: Record<string, { title: string; coins: number; minLevel?: number; requiredTech?: string }> = {
  starter_perintis: { title: 'Modal Awal Perintis (Lv.1+)', coins: 30, minLevel: 1 },
  capai_lv3: { title: 'Penjelajah Tangguh (Lv.3)', coins: 40, minLevel: 3 },
  capai_lv5: { title: 'Perintis Ahli (Lv.5)', coins: 60, minLevel: 5 },
  capai_lv8: { title: 'Penjaga Nusantara (Lv.8)', coins: 100, minLevel: 8 },
  ilmu_api: { title: 'Penemuan Pengendalian Api', coins: 35, requiredTech: 'api' },
  ilmu_pertanian: { title: 'Penemuan Pertanian & Cangkul', coins: 45, requiredTech: 'pertanian' },
  ilmu_metalurgi: { title: 'Penemuan Metalurgi & Tungku', coins: 70, requiredTech: 'metalurgi' },
};

function getClaimedMilestoneSet(personalId: string): Set<string> {
  let set = claimedMilestones.get(personalId);
  if (!set) {
    const acc = registeredAccounts.get(personalId);
    const saved = acc?.profileSnapshot?._claimedMilestones;
    set = new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []);
    claimedMilestones.set(personalId, set);
  }
  return set;
}

function signEconomyProof(personalId: string, coins: number, milestones: Iterable<string>): string {
  const safeCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const sortedMilestones = Array.from(new Set(milestones))
    .filter((id): id is string => typeof id === 'string' && Boolean(COIN_MILESTONE_MAP[id]))
    .sort()
    .join(',');
  return crypto
    .createHmac('sha256', economySigningSecret)
    .update(`${personalId}|${safeCoins}|${sortedMilestones}`)
    .digest('hex');
}

function tryRestoreVerifiedEconomy(
  personalId: string,
  rawRestore: unknown,
): { coins: number; claimedMilestones: string[] } | null {
  if (!rawRestore || typeof rawRestore !== 'object' || Array.isArray(rawRestore)) return null;
  const obj = rawRestore as Record<string, unknown>;
  const coins = Math.floor(Number(obj.coins));
  const proof = typeof obj.economyProof === 'string' ? obj.economyProof.trim() : '';
  if (!Number.isFinite(coins) || coins < 0 || coins > 100000000 || proof.length !== 64) {
    return null;
  }
  const claimed = Array.isArray(obj.claimedMilestones)
    ? Array.from(
        new Set(
          obj.claimedMilestones.filter(
            (id): id is string => typeof id === 'string' && Boolean(COIN_MILESTONE_MAP[id]),
          ),
        ),
      ).sort()
    : [];
  const expected = signEconomyProof(personalId, coins, claimed);
  if (!timingSafeCompareString(expected, proof)) {
    return null;
  }
  return { coins, claimedMilestones: claimed };
}

async function markMilestoneClaimed(personalId: string, milestoneId: string): Promise<string[]> {
  const set = getClaimedMilestoneSet(personalId);
  set.add(milestoneId);
  const arr = Array.from(set);
  const acc = await getRegisteredAccount(personalId);
  if (acc) {
    acc.profileSnapshot = { ...acc.profileSnapshot, _claimedMilestones: arr };
    acc.updatedAt = new Date().toISOString();
    await upsertAccount(acc);
  }
  return arr;
}

function sendWsToPersonalId(personalId: string, payload: unknown): boolean {
  let delivered = false;
  const serialized = JSON.stringify(payload);
  for (const p of players.values()) {
    if (p.personalId === personalId && p.ws && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(serialized);
      delivered = true;
    }
  }
  return delivered;
}

function sendEconomyStateToPersonalId(personalId: string): boolean {
  const economy = economies.get(personalId);
  if (!economy) return false;
  const claimed = Array.from(getClaimedMilestoneSet(personalId));
  return sendWsToPersonalId(personalId, {
    type: 'economy:state',
    ...economy,
    claimedMilestones: claimed,
    economyProof: signEconomyProof(personalId, economy.coins, claimed),
  });
}

function sendTradeOffersSyncToPersonalId(personalId: string): boolean {
  const incoming = Array.from(tradeOffers.values()).filter((o) => o.toPersonalId === personalId);
  const outgoing = Array.from(tradeOffers.values()).filter((o) => o.fromPersonalId === personalId);
  return sendWsToPersonalId(personalId, {
    type: 'trade:offers_sync',
    incoming,
    outgoing,
  });
}

function deliverRealtimeNotice(personalId: string, text: string): void {
  const delivered = sendWsToPersonalId(personalId, { type: 'economy:notice', text });
  if (!delivered) {
    pushHttpNotice(personalId, text);
  }
}

function sendEconomyState(player: OnlinePlayer): void {
  sendEconomyStateToPersonalId(player.personalId);
}

function sendEconomyNotice(player: OnlinePlayer, text: string): void {
  deliverRealtimeNotice(player.personalId, text);
}

function findPartyByPersonalId(personalId: string): PartyState | null {
  for (const party of parties.values()) {
    if (party.memberIds.includes(personalId)) return party;
  }
  return null;
}

function resolveRaidBossKey(personalId: string, caveId: 'gua_pindul' | 'gua_atap', bossLevel: number): string {
  const party = findPartyByPersonalId(personalId);
  return party ? `party:${party.id}:${caveId}:${bossLevel}` : `solo:${personalId}:${caveId}:${bossLevel}`;
}

function getOrInitRaidBoss(personalId: string, caveId: 'gua_pindul' | 'gua_atap', bossLevel: number): RaidBossState | null {
  const safeLevel = caveId === 'gua_atap' ? Math.max(1, Math.min(10, Math.floor(bossLevel || 1))) : 1;
  const spec = getCaveBossSpec(caveId, safeLevel);
  if (!spec) return null;
  const key = resolveRaidBossKey(personalId, caveId, safeLevel);
  const existing = raidBosses.get(key);
  const now = Date.now();
  if (existing && (!existing.defeated || !existing.defeatedAt || now - existing.defeatedAt < 18000)) {
    return existing;
  }
  const fresh: RaidBossState = {
    key,
    caveId,
    bossId: spec.id,
    bossName: spec.name,
    bossLevel: spec.level,
    hp: spec.maxHealth,
    maxHp: spec.maxHealth,
    defeated: false,
    defeatedAt: null,
    updatedAt: now,
  };
  raidBosses.set(key, fresh);
  return fresh;
}

function serializeAllParties(): PartyState[] {
  return Array.from(parties.values()).map((p) => ({
    ...p,
    members: p.memberIds.map((pid) => {
      const online = findPlayerByPersonalId(pid);
      const cached = p.members.find((m) => m.personalId === pid);
      return { personalId: pid, playerName: online?.playerName || cached?.playerName || pid };
    }),
  }));
}

function getActiveRaidBossForPlayer(personalId: string): RaidBossState | null {
  const plr = findPlayerByPersonalId(personalId);
  const caveId = plr?.activeCaveId;
  const party = findPartyByPersonalId(personalId);
  if (caveId === 'gua_pindul') {
    return getOrInitRaidBoss(personalId, 'gua_pindul', 1);
  }
  if (caveId === 'gua_atap') {
    return getOrInitRaidBoss(personalId, 'gua_atap', party?.raidLevel || 1);
  }
  if (party) {
    return getOrInitRaidBoss(personalId, 'gua_atap', party.raidLevel);
  }
  return null;
}

function broadcastPartyState(): void {
  const allParties = serializeAllParties();
  for (const plr of players.values()) {
    const myParty = allParties.find((pt) => pt.memberIds.includes(plr.personalId)) || null;
    sendWs(plr.ws, {
      type: 'party:state',
      party: myParty,
      allParties,
      raidBoss: getActiveRaidBossForPlayer(plr.personalId),
    });
  }
}

function findPlayerByPersonalId(personalId: string): OnlinePlayer | undefined {
  let fallback: OnlinePlayer | undefined;
  for (const p of players.values()) {
    if (p.personalId !== personalId) continue;
    if (p.ws && p.ws.readyState === WebSocket.OPEN) return p;
    fallback = p;
  }
  return fallback;
}

function applyInventorySync(personalId: string, rawInventory: unknown): boolean {
  if (!rawInventory || typeof rawInventory !== 'object' || Array.isArray(rawInventory)) return false;
  const currentEconomy = economies.get(personalId);
  if (!currentEconomy) return false;
  const incomingInv = sanitizeInventory(rawInventory);
  const now = Date.now();
  let rate = syncRateWindow.get(personalId);
  if (!rate || now - rate.windowStart > 10000) {
    rate = { windowStart: now, gained: 0 };
  }

  let changed = false;
  const nextInventory: Record<string, number> = {};
  for (const itemId of VALID_ITEM_IDS) {
    const prevQty = currentEconomy.inventory[itemId] || 0;
    const nextQty = incomingInv[itemId] || 0;
    if (nextQty <= 0) {
      if (prevQty > 0) changed = true;
      continue;
    }
    if (nextQty > prevQty) {
      const delta = Math.min(24, nextQty - prevQty);
      if (rate.gained + delta <= 120) {
        nextInventory[itemId] = prevQty + delta;
        rate.gained += delta;
        changed = true;
      } else {
        nextInventory[itemId] = prevQty;
      }
    } else {
      if (nextQty !== prevQty) changed = true;
      nextInventory[itemId] = nextQty;
    }
  }
  syncRateWindow.set(personalId, rate);
  currentEconomy.inventory = nextInventory;
  return changed;
}

function serializePlayers() {
  const byPersonalId = new Map<string, OnlinePlayer>();
  for (const p of players.values()) {
    const existing = byPersonalId.get(p.personalId);
    if (!existing || (p.ws && p.ws.readyState === WebSocket.OPEN && (!existing.ws || existing.ws.readyState !== WebSocket.OPEN))) {
      byPersonalId.set(p.personalId, p);
    }
  }
  return Array.from(byPersonalId.values()).map((p) => {
    const eco = economies.get(p.personalId);
    return {
      socketId: p.socketId,
      personalId: p.personalId,
      playerName: p.playerName,
      x: p.x,
      y: p.y,
      status: p.status,
      wins: p.wins,
      matches: p.matches,
      era: p.era,
      level: p.level,
      equippedWeapon: p.equippedWeapon,
      equippedArmor: p.equippedArmor,
      equippedAccessory: p.equippedAccessory,
      equippedTool: p.equippedTool,
      activeVehicle: p.activeVehicle,
      activeCaveId: p.activeCaveId,
      homeTier: p.homeTier,
      homePos: p.homePos,
      torchLit: p.torchLit,
      resourceScore: p.resourceScore,
      coins: eco?.coins ?? 0,
      inventory: eco?.inventory ?? {},
    };
  });
}

function serializeMarket() {
  return Array.from(marketListings.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function serializeFishExhibits(): StoredFishExhibit[] {
  return Array.from(fishExhibits.values()).sort(
    (a, b) =>
      b.likes.length + b.donationsTotal / 20 - (a.likes.length + a.donationsTotal / 20) ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function serializeFishAuctions(): StoredFishAuction[] {
  return Array.from(fishAuctions.values()).sort((a, b) => a.endsAt - b.endsAt);
}

function getZonePlayerCount(): number {
  return players.size;
}

function broadcastLobbyState(): void {
  const worldMetrics = getCurrentWorldMetrics();
  const allParties = serializeAllParties();
  const basePayload = {
    type: 'lobby:state',
    players: serializePlayers(),
    chatHistory: chatHistory.slice(-40),
    marketListings: serializeMarket(),
    fishExhibits: serializeFishExhibits(),
    fishAuctions: serializeFishAuctions(),
    allParties,
    worldMetrics,
    quickMatchWaiting: Boolean(quickMatchWaiterId && players.has(quickMatchWaiterId)),
  };
  for (const p of players.values()) {
    const myParty = allParties.find((pt) => pt.memberIds.includes(p.personalId)) || null;
    sendWs(p.ws, {
      ...basePayload,
      party: myParty,
      raidBoss: getActiveRaidBossForPlayer(p.personalId),
    });
  }
}

function broadcastLobbyPositions(): void {
  const payload = {
    type: 'lobby:positions',
    players: serializePlayers(),
    worldMetrics: getCurrentWorldMetrics(),
  };
  for (const p of players.values()) {
    sendWs(p.ws, payload);
  }
}

function broadcastMarketState(): void {
  const payload = {
    type: 'market:state',
    listings: serializeMarket(),
  };
  for (const p of players.values()) {
    sendWs(p.ws, payload);
  }
}

function broadcastGalleryState(): void {
  const payload = {
    type: 'gallery:state',
    exhibits: serializeFishExhibits(),
    auctions: serializeFishAuctions(),
  };
  for (const p of players.values()) {
    sendWs(p.ws, payload);
  }
}

function sanitizeQuestionForClient(q: QuestionItem) {
  return {
    id: q.id,
    deck: q.deck,
    topic: q.topic,
    prompt: q.prompt,
    options: q.options,
    source: q.source || 'local',
  };
}

function buildServerDuelPool(deckKey: string): QuestionItem[] {
  const combined = [...serverCustomQuestions, ...FALLBACK_QUESTIONS];
  let filtered: QuestionItem[];
  if (deckKey === 'custom' && serverCustomQuestions.length > 0) {
    filtered = serverCustomQuestions;
  } else if (deckKey && deckKey !== 'all' && deckKey !== 'custom') {
    filtered = combined.filter((q) => q.deck === deckKey);
  } else {
    filtered = combined;
  }
  const base = filtered.length > 0 ? filtered : FALLBACK_QUESTIONS;
  return shuffleArray(base).map(prepareQuestionWithShuffledOptions);
}

function clearRoomTimers(room: ServerDuelRoom): void {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  if (room.nextTimer) {
    clearTimeout(room.nextTimer);
    room.nextTimer = null;
  }
}

function finishDuelRoom(room: ServerDuelRoom, reason?: string): void {
  if (room.matchEnded) return;
  room.matchEnded = true;
  clearRoomTimers(room);

  const p1 = players.get(room.p1SocketId);
  const p2 = players.get(room.p2SocketId);

  let winner: 0 | 1 | 2 = 0;
  let winnerText = 'SERI! DOUBLE K.O.';
  if (room.p1Hp > room.p2Hp || (room.p1Hp === room.p2Hp && room.p1Score > room.p2Score)) {
    winner = 1;
    winnerText = `K.O.! ${room.p1Name} (P1) MENANG!`;
    if (p1) p1.wins += 1;
  } else if (room.p2Hp > room.p1Hp || (room.p2Hp === room.p1Hp && room.p2Score > room.p1Score)) {
    winner = 2;
    winnerText = `K.O.! ${room.p2Name} (P2) MENANG!`;
    if (p2) p2.wins += 1;
  }

  if (p1) {
    p1.matches += 1;
    p1.status = 'idle';
    p1.roomId = null;
  }
  if (p2) {
    p2.matches += 1;
    p2.status = 'idle';
    p2.roomId = null;
  }

  const summary = {
    type: 'duel:match_over',
    roomId: room.roomId,
    winner,
    winnerText,
    reason: reason || 'Pertandingan selesai',
    p1Hp: room.p1Hp,
    p2Hp: room.p2Hp,
    p1Score: room.p1Score,
    p2Score: room.p2Score,
  };

  sendWs(p1?.ws, summary);
  sendWs(p2?.ws, summary);
  duelRooms.delete(room.roomId);
  broadcastLobbyState();
}

function startRoomRoundTimer(room: ServerDuelRoom): void {
  clearRoomTimers(room);
  room.tickTimer = setInterval(() => {
    if (room.matchEnded || room.isTransitioning) return;
    room.timeLeft -= 1;

    const p1 = players.get(room.p1SocketId);
    const p2 = players.get(room.p2SocketId);
    const tickPayload = {
      type: 'duel:tick',
      roomId: room.roomId,
      timeLeft: Math.max(0, room.timeLeft),
    };
    sendWs(p1?.ws, tickPayload);
    sendWs(p2?.ws, tickPayload);

    if (room.timeLeft <= 0) {
      handleServerTimeOut(room);
    }
  }, 1000);
}

function scheduleRoomNextRound(room: ServerDuelRoom): void {
  const someoneKo = room.p1Hp <= 0 || room.p2Hp <= 0;
  const reachedEnd = room.roundNumber >= room.maxRounds;

  room.nextTimer = setTimeout(() => {
    if (room.matchEnded) return;
    if (someoneKo || reachedEnd) {
      finishDuelRoom(room);
      return;
    }

    room.roundNumber += 1;
    room.qIndex = room.qIndex + 1 >= room.questions.length ? 0 : room.qIndex + 1;
    room.timeLeft = 15;
    room.isTransitioning = false;

    const nextQ = room.questions[room.qIndex];
    const p1 = players.get(room.p1SocketId);
    const p2 = players.get(room.p2SocketId);

    const payload = {
      type: 'duel:next_round',
      roomId: room.roomId,
      roundNumber: room.roundNumber,
      maxRounds: room.maxRounds,
      timeLeft: room.timeLeft,
      question: sanitizeQuestionForClient(nextQ),
    };
    sendWs(p1?.ws, payload);
    sendWs(p2?.ws, payload);
    startRoomRoundTimer(room);
  }, 1300);
}

function handleServerTimeOut(room: ServerDuelRoom): void {
  if (room.isTransitioning || room.matchEnded) return;
  room.isTransitioning = true;
  clearRoomTimers(room);
  room.p1Combo = 0;
  room.p2Combo = 0;

  const q = room.questions[room.qIndex];
  const p1 = players.get(room.p1SocketId);
  const p2 = players.get(room.p2SocketId);

  const payload = {
    type: 'duel:round_result',
    roomId: room.roomId,
    roundNumber: room.roundNumber,
    timedOut: true,
    attackerPlayerNum: 0,
    attackerName: 'DRAW',
    chosenIdx: -1,
    correctIdx: q.correct,
    isCorrect: false,
    damage: 0,
    moveTitle: 'WAKTU HABIS!',
    detail: 'Kedua petarung seri pada soal ini. Lanjut ronde berikut!',
    rationale: q.rationale,
    p1Hp: room.p1Hp,
    p2Hp: room.p2Hp,
    p1Combo: room.p1Combo,
    p2Combo: room.p2Combo,
    p1Score: room.p1Score,
    p2Score: room.p2Score,
    correctText: q.options[q.correct],
    chosenText: 'Waktu Habis',
    prompt: q.prompt,
  };

  sendWs(p1?.ws, payload);
  sendWs(p2?.ws, payload);
  scheduleRoomNextRound(room);
}

function createAndStartDuel(p1: OnlinePlayer, p2: OnlinePlayer, deck: string): void {
  const roomId = `room_${crypto.randomBytes(4).toString('hex')}`;
  const questions = buildServerDuelPool(deck);

  p1.status = 'dueling';
  p1.roomId = roomId;
  p2.status = 'dueling';
  p2.roomId = roomId;

  if (quickMatchWaiterId === p1.socketId || quickMatchWaiterId === p2.socketId) {
    quickMatchWaiterId = null;
  }

  const room: ServerDuelRoom = {
    roomId,
    p1SocketId: p1.socketId,
    p2SocketId: p2.socketId,
    p1PersonalId: p1.personalId,
    p2PersonalId: p2.personalId,
    p1Name: p1.playerName,
    p2Name: p2.playerName,
    deck,
    questions,
    qIndex: 0,
    roundNumber: 1,
    maxRounds: 12,
    p1Hp: 100,
    p2Hp: 100,
    p1Combo: 0,
    p2Combo: 0,
    p1Score: 0,
    p2Score: 0,
    timeLeft: 15,
    isTransitioning: false,
    matchEnded: false,
    tickTimer: null,
    nextTimer: null,
  };

  duelRooms.set(roomId, room);

  const firstQ = sanitizeQuestionForClient(questions[0]);
  const baseStart = {
    type: 'duel:start',
    roomId,
    deck,
    roundNumber: 1,
    maxRounds: 12,
    timeLeft: 15,
    p1: { socketId: p1.socketId, personalId: p1.personalId, playerName: p1.playerName },
    p2: { socketId: p2.socketId, personalId: p2.personalId, playerName: p2.playerName },
    question: firstQ,
  };

  sendWs(p1.ws, { ...baseStart, yourPlayerNum: 1 });
  sendWs(p2.ws, { ...baseStart, yourPlayerNum: 2 });
  broadcastLobbyState();
  startRoomRoundTimer(room);
}

async function startServer() {
  await initializeDatabase();
  economySigningSecret =
    process.env.WORLD_SESSION_SECRET?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    getServerSigningSecret();
  const storedChat = await loadChatHistory();
  chatHistory.push(...storedChat.map((item) => ({
    ...item,
    text: sanitizeDisplayChatText(item.text),
    channel: item.channel || 'dunia',
  })));
  if (!databaseEnabled) {
    const diskAccounts = loadAllDiskAccounts();
    for (const [pid, acc] of Object.entries(diskAccounts)) {
      registeredAccounts.set(pid, {
        ...acc,
        updatedAt: new Date().toISOString(),
      });
      if (acc.secretHash) {
        accountSecretHashes.set(pid, acc.secretHash);
      }
      const savedMilestones = acc.profileSnapshot?._claimedMilestones;
      if (Array.isArray(savedMilestones)) {
        claimedMilestones.set(
          pid,
          new Set(savedMilestones.filter((id): id is string => typeof id === 'string')),
        );
      }
    }
    const diskEconomies = loadAllDiskEconomies();
    for (const [pid, eco] of Object.entries(diskEconomies)) {
      economies.set(pid, eco);
    }
    const diskListings = loadDiskMarketListings();
    for (const item of diskListings) {
      marketListings.set(item.id, item);
    }
  }
  const storedExhibits = await loadFishExhibits();
  for (const item of storedExhibits) {
    fishExhibits.set(item.id, item);
  }
  const storedAuctions = await loadFishAuctions();
  for (const item of storedAuctions) {
    fishAuctions.set(item.id, item);
  }
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    const worldMetrics = getCurrentWorldMetrics();
    res.json({
      ok: true,
      database: databaseEnabled ? 'postgresql' : 'local-disk',
      onlinePlayers: players.size,
      activeRooms: duelRooms.size,
      worldMetrics,
    });
  });

  app.get('/api/admin/status', (req, res) => {
    const envCode = getEnvAdminCode();
    const configured = envCode.length > 0 || claimedAdminCredential !== null;
    const token = extractBearerToken(req);
    const authenticated = verifyAdminToken(token);
    res.json({
      configured,
      needsClaim: !configured,
      usingEnvSecret: envCode.length > 0,
      authenticated,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    if (!checkAdminRateLimit(req)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan. Tunggu beberapa menit sebelum mencoba lagi.',
      });
      return;
    }
    const envCode = getEnvAdminCode();
    if (envCode.length > 0 || claimedAdminCredential !== null) {
      res.status(409).json({
        error: 'Kode masuk guru sudah dikonfigurasi. Silakan masukkan kode yang berlaku.',
      });
      return;
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (rawCode.length < 4 || rawCode.length > 64) {
      res.status(400).json({
        error: 'Kode masuk guru harus terdiri dari 4 hingga 64 karakter.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(rawCode, salt, 64).toString('hex');
    claimedAdminCredential = { salt, hash };
    clearAdminRateLimit(req);

    const token = issueAdminToken();
    res.status(201).json({ token, authenticated: true });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!checkAdminRateLimit(req)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan kode masuk. Tunggu beberapa menit.',
      });
      return;
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!rawCode) {
      res.status(400).json({ error: 'Kode masuk tidak boleh kosong.' });
      return;
    }

    const envCode = getEnvAdminCode();
    let valid = false;
    if (envCode.length > 0) {
      valid = timingSafeCompareString(rawCode, envCode);
    } else if (claimedAdminCredential) {
      valid = verifyClaimedCode(rawCode, claimedAdminCredential);
    } else {
      res.status(400).json({
        error: 'Kode masuk belum dibuat. Silakan buat kode masuk pertama kali terlebih dahulu.',
      });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Kode masuk guru salah.' });
      return;
    }

    clearAdminRateLimit(req);
    const token = issueAdminToken();
    res.json({ token, authenticated: true });
  });

  app.get('/api/admin/verify', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ authenticated: false, error: 'Sesi guru tidak valid atau berakhir.' });
      return;
    }
    res.json({ authenticated: true });
  });

  // Sync admin/Drive questions into the authoritative MMORPG server question pool
  app.post('/api/arena/questions', (req, res) => {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Hanya Admin terverifikasi yang dapat memperbarui bank soal arena.' });
      return;
    }
    const rawList = Array.isArray(req.body?.questions) ? req.body.questions.slice(0, 500) : [];
    const validated: QuestionItem[] = [];
    for (const item of rawList) {
      if (
        item &&
        typeof item.prompt === 'string' &&
        Array.isArray(item.options) &&
        item.options.length === 4 &&
        typeof item.correct === 'number' &&
        Number.isInteger(item.correct) &&
        item.correct >= 0 &&
        item.correct <= 3
      ) {
        validated.push({
          id: String(item.id || `srv_${validated.length + 1}`).slice(0, 48),
          deck: String(item.deck || 'custom').slice(0, 32),
          topic: String(item.topic || 'ENGLISH GRADE SEVEN').slice(0, 80),
          prompt: item.prompt.trim().slice(0, 500),
          options: [
            String(item.options[0]).slice(0, 240),
            String(item.options[1]).slice(0, 240),
            String(item.options[2]).slice(0, 240),
            String(item.options[3]).slice(0, 240),
          ],
          correct: item.correct,
          rationale: String(item.rationale || 'Jawaban sesuai kaidah tata bahasa.').slice(0, 500),
          source: 'drive',
        });
      }
    }
    serverCustomQuestions = validated;
    res.json({ ok: true, count: serverCustomQuestions.length });
  });

  app.get('/api/auth/accounts', (_req, res) => {
    sweepStaleSessions();
    const seen = new Set<string>();
    const onlinePlayers: Array<{ personalId: string; playerName: string; era: string; level: number }> = [];
    for (const plr of players.values()) {
      if (seen.has(plr.personalId)) continue;
      seen.add(plr.personalId);
      onlinePlayers.push({
        personalId: plr.personalId,
        playerName: plr.playerName,
        era: plr.era,
        level: plr.level,
      });
    }
    res.json({
      onlinePlayers,
      worldMetrics: getCurrentWorldMetrics(),
    });
  });

  app.get('/api/auth/check', async (req, res) => {
    try {
      const personalId = normalizePersonalId(req.query.id);
      if (personalId.length < 3) {
        res.json({ personalId, registered: false, active: false, hasPin: false });
        return;
      }
      const account = await getRegisteredAccount(personalId);
      const active = isAccountCurrentlyActive(personalId);
      res.json({
        personalId,
        registered: Boolean(account),
        active,
        hasPin: Boolean(account?.pinHash),
        playerName: account?.playerName || null,
      });
    } catch (err) {
      console.error('[Auth] check failed:', err);
      res.status(500).json({ error: 'Gagal memeriksa status ID di server.' });
    }
  });

  app.post('/api/auth/enter', async (req, res) => {
    try {
    const body = (req.body || {}) as Record<string, unknown>;
    const mode = body.mode === 'create' ? 'create' : body.mode === 'resume' ? 'resume' : 'login';
    const forceTakeover = Boolean(body.forceTakeover);
    const personalId = normalizePersonalId(body.personalId);
    const rawName = String(body.playerName || '').trim().slice(0, 40);
    const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
    const previousSessionToken = typeof body.previousSessionToken === 'string' ? body.previousSessionToken.trim() : '';
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

    if (!isValidPersonalId(personalId)) {
      res.status(400).json({
        code: 'INVALID_ID',
        error: 'ID Perintis harus 3–30 karakter dan tidak boleh berisi simbol < > " \' \\.',
      });
      return;
    }
    if (accountSecret.length < 16) {
      res.status(400).json({ code: 'INVALID_SECRET', error: 'Kredensial sesi perangkat tidak valid.' });
      return;
    }
    if (pin && (pin.length < 4 || pin.length > 32)) {
      res.status(400).json({ code: 'INVALID_PIN', error: 'PIN Pemulihan minimal 4 karakter.' });
      return;
    }

    const secretHash = hashSecret(accountSecret);
    const prevTokenHash = previousSessionToken ? hashSecret(previousSessionToken) : null;
    const existing = await getRegisteredAccount(personalId);

    if (mode === 'create') {
      if (isAccountCurrentlyActive(personalId)) {
        res.status(409).json({
          code: 'ACCOUNT_ACTIVE',
          canTakeover: false,
          error: `Akun ${personalId} sedang dipakai bermain di perangkat atau tab lain. Tidak bisa masuk bersamaan.`,
        });
        return;
      }
      if (existing) {
        res.status(409).json({
          code: 'ID_TAKEN',
          error: `ID Perintis ${personalId} sudah terdaftar. Gunakan ID lain atau pilih Masuk Akun.`,
        });
        return;
      }
      if (rawName.length < 2) {
        res.status(400).json({ code: 'INVALID_NAME', error: 'Nama karakter minimal 2 karakter.' });
        return;
      }
      const pinData = pin ? createPinHash(pin) : { salt: null, hash: null };
      const snapshot = sanitizeProfileSnapshot(body.profileSnapshot);
      const created: RegisteredAccount = {
        personalId,
        playerName: rawName,
        secretHash,
        pinSalt: pinData.salt,
        pinHash: pinData.hash,
        profileSnapshot: snapshot,
        updatedAt: new Date().toISOString(),
      };
      registeredAccounts.set(personalId, created);
      accountSecretHashes.set(personalId, secretHash);
      await upsertAccount(created);
      const sessionToken = issuePlayerSession(personalId);
      const storedEconomy = economies.get(personalId) || (await loadEconomy(personalId));
      const initialEconomy = storedEconomy || { coins: 0, inventory: {} };
      economies.set(personalId, initialEconomy);
      await upsertEconomy(personalId, created.playerName, initialEconomy);
      const claimedList = Array.from(getClaimedMilestoneSet(personalId));
      res.status(201).json({
        ok: true,
        personalId,
        playerName: created.playerName,
        sessionToken,
        hasPin: Boolean(created.pinHash),
        economy: initialEconomy,
        claimedMilestones: claimedList,
        economyProof: signEconomyProof(personalId, initialEconomy.coins, claimedList),
        profileSnapshot: created.profileSnapshot,
        worldMetrics: getCurrentWorldMetrics(),
      });
      return;
    }

    // Login or Resume existing/legacy account
    if (!existing) {
      if (isAccountCurrentlyActive(personalId, prevTokenHash) && !forceTakeover) {
        res.status(409).json({
          code: 'ACCOUNT_ACTIVE',
          canTakeover: mode !== 'resume',
          error: `Akun ${personalId} sedang dipakai bermain di perangkat atau tab lain. Tidak bisa masuk bersamaan.`,
        });
        return;
      }
      if (forceTakeover) {
        releaseAccountSession(personalId, 'Replaced by account re-login', 4001, true);
      }
      // Restore or initialize legacy player cleanly when server restarted or migrating from earlier version
      const pinData = pin ? createPinHash(pin) : { salt: null, hash: null };
      const verifiedRestore = tryRestoreVerifiedEconomy(personalId, body.economyRestore);
      const snapshot = {
        ...sanitizeProfileSnapshot(body.profileSnapshot),
        ...(verifiedRestore ? { _claimedMilestones: verifiedRestore.claimedMilestones } : {}),
      };
      const restored: RegisteredAccount = {
        personalId,
        playerName: rawName.length >= 2 ? rawName : personalId,
        secretHash,
        pinSalt: pinData.salt,
        pinHash: pinData.hash,
        profileSnapshot: snapshot,
        updatedAt: new Date().toISOString(),
      };
      registeredAccounts.set(personalId, restored);
      accountSecretHashes.set(personalId, secretHash);
      await upsertAccount(restored);
      let storedEconomy = economies.get(personalId) || (await loadEconomy(personalId));
      if (!storedEconomy && verifiedRestore) {
        storedEconomy = { coins: verifiedRestore.coins, inventory: {} };
        economies.set(personalId, storedEconomy);
        claimedMilestones.set(personalId, new Set(verifiedRestore.claimedMilestones));
        await upsertEconomy(personalId, restored.playerName, storedEconomy);
      }
      const claimedList = Array.from(getClaimedMilestoneSet(personalId));
      const sessionToken = issuePlayerSession(personalId);
      res.json({
        ok: true,
        restored: true,
        personalId,
        playerName: restored.playerName,
        sessionToken,
        hasPin: Boolean(restored.pinHash),
        economy: storedEconomy || null,
        claimedMilestones: claimedList,
        economyProof: storedEconomy
          ? signEconomyProof(personalId, storedEconomy.coins, claimedList)
          : undefined,
        profileSnapshot: restored.profileSnapshot,
        worldMetrics: getCurrentWorldMetrics(),
      });
      return;
    }

    const isUnpinnedAccount = !existing.pinHash;
    const secretMatches = existing.secretHash ? timingSafeCompareString(existing.secretHash, secretHash) : false;
    const pinMatches = pin ? verifyPinHash(pin, existing.pinSalt, existing.pinHash) : false;

    if (!isUnpinnedAccount && !secretMatches && !pinMatches) {
      res.status(403).json({
        code: 'AUTH_FAILED',
        error: 'PIN Pemulihan salah untuk ID Perintis ini.',
      });
      return;
    }

    // Auto-resume from a different/older device that lost ownership must NEVER silently steal secretHash
    if (mode === 'resume' && !secretMatches && !pinMatches) {
      res.status(409).json({
        code: 'STALE_DEVICE_SESSION',
        canTakeover: isUnpinnedAccount,
        error: `Akun ${personalId} terakhir masuk dari perangkat lain. Klik Masuk atau Ambil Alih Sesi untuk melanjutkan di sini.`,
      });
      return;
    }

    const existingSess = activeSessions.get(personalId);
    const sameTabRefresh = Boolean(
      mode === 'resume' &&
        secretMatches &&
        prevTokenHash &&
        existingSess &&
        existingSess.tokenHash === prevTokenHash,
    );
    const accountIsActive = isAccountCurrentlyActive(personalId, sameTabRefresh ? prevTokenHash : null);
    if (accountIsActive && !forceTakeover && !sameTabRefresh) {
      res.status(409).json({
        code: 'ACCOUNT_ACTIVE',
        canTakeover: mode !== 'resume' && (secretMatches || pinMatches || isUnpinnedAccount),
        error: `Akun ${personalId} sedang aktif di perangkat atau tab lain. Tutup sesi lama atau klik Ambil Alih Sesi.`,
      });
      return;
    }
    if (accountIsActive || sameTabRefresh) {
      releaseAccountSession(
        personalId,
        sameTabRefresh ? 'Replaced by own reconnect' : 'Replaced by account re-login',
        sameTabRefresh ? 1000 : 4001,
        true,
      );
    }

    // Bind device secret on explicit legacy/unpinned login or valid PIN login
    if ((isUnpinnedAccount && mode !== 'resume') || (!secretMatches && pinMatches)) {
      existing.secretHash = secretHash;
      accountSecretHashes.set(personalId, secretHash);
      registeredAccounts.set(personalId, existing);
      if (rawName.length >= 2 && existing.playerName === personalId) {
        existing.playerName = rawName;
      }
    }
    if (pin && !existing.pinHash) {
      const pinData = createPinHash(pin);
      existing.pinSalt = pinData.salt;
      existing.pinHash = pinData.hash;
    }
    const incomingSnapshot = sanitizeProfileSnapshot(body.profileSnapshot);
    if (Object.keys(incomingSnapshot).length > 0 && Object.keys(existing.profileSnapshot || {}).length === 0) {
      existing.profileSnapshot = incomingSnapshot;
    }
    existing.updatedAt = new Date().toISOString();
    await upsertAccount(existing);

    const sessionToken = issuePlayerSession(personalId);
    let storedEconomy = economies.get(personalId) || (await loadEconomy(personalId));
    if (!storedEconomy) {
      const verifiedRestore = tryRestoreVerifiedEconomy(personalId, body.economyRestore);
      if (verifiedRestore) {
        storedEconomy = { coins: verifiedRestore.coins, inventory: {} };
        economies.set(personalId, storedEconomy);
        claimedMilestones.set(personalId, new Set(verifiedRestore.claimedMilestones));
        existing.profileSnapshot = {
          ...existing.profileSnapshot,
          _claimedMilestones: verifiedRestore.claimedMilestones,
        };
        await upsertAccount(existing);
        await upsertEconomy(personalId, existing.playerName, storedEconomy);
      }
    }
    const claimedList = Array.from(getClaimedMilestoneSet(personalId));
    res.json({
      ok: true,
      personalId,
      playerName: existing.playerName,
      sessionToken,
      hasPin: Boolean(existing.pinHash),
      economy: storedEconomy || null,
      claimedMilestones: claimedList,
      economyProof: storedEconomy
        ? signEconomyProof(personalId, storedEconomy.coins, claimedList)
        : undefined,
      profileSnapshot: existing.profileSnapshot || {},
      worldMetrics: getCurrentWorldMetrics(),
    });
    } catch (err) {
      console.error('[Auth] enter failed:', err);
      res.status(500).json({ error: 'Terjadi kesalahan server saat memverifikasi akun. Coba lagi.' });
    }
  });

  app.post('/api/auth/pin', async (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const personalId = normalizePersonalId(body.personalId);
      const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
      const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
      if (!personalId || accountSecret.length < 16 || pin.length < 4 || pin.length > 32) {
        res.status(400).json({ error: 'PIN minimal 4 karakter.' });
        return;
      }
      const account = await getRegisteredAccount(personalId);
      if (
        !account ||
        !account.secretHash ||
        !timingSafeCompareString(account.secretHash, hashSecret(accountSecret))
      ) {
        res.status(403).json({ error: 'Sesi akun tidak valid.' });
        return;
      }
      const pinData = createPinHash(pin);
      account.pinSalt = pinData.salt;
      account.pinHash = pinData.hash;
      account.updatedAt = new Date().toISOString();
      await upsertAccount(account);
      res.json({ ok: true, hasPin: true });
    } catch (err) {
      console.error('[Auth] pin failed:', err);
      res.status(500).json({ error: 'Gagal menyimpan PIN pemulihan.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const personalId = normalizePersonalId(body.personalId);
    const sessionToken = typeof body.sessionToken === 'string' ? body.sessionToken.trim() : '';
    const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
    if (!personalId) {
      res.json({ ok: true });
      return;
    }
    const sess = activeSessions.get(personalId);
    const acc = registeredAccounts.get(personalId);
    const tokenOk = Boolean(sess && sessionToken && timingSafeCompareString(sess.tokenHash, hashSecret(sessionToken)));
    const secretOk = Boolean(acc && accountSecret && timingSafeCompareString(acc.secretHash, hashSecret(accountSecret)));
    if (tokenOk || (!sess && secretOk)) {
      releaseAccountSession(personalId, 'Logged out');
    }
    res.json({ ok: true });
  });

  // HTTP REST multiplayer fallback for environments where WebSocket upgrades drop or are blocked
  app.post('/api/world/sync', async (req, res) => {
    try {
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
    const tokenHash = sessionToken ? hashSecret(sessionToken) : null;
    const registeredHash = accountSecretHashes.get(personalId);
    if (registeredHash && !timingSafeCompareString(registeredHash, secretHash)) {
      res.status(403).json({ error: 'ID akun ini dilindungi sesi perangkat terbaru. Masuk ulang untuk mengambil alih.' });
      return;
    }
    const existingSess = activeSessions.get(personalId);
    if (existingSess && (!tokenHash || existingSess.tokenHash !== tokenHash)) {
      res.status(409).json({ error: 'Sesi akun ini sudah digantikan oleh perangkat atau tab lain.' });
      return;
    }
    if (isAccountCurrentlyActive(personalId, tokenHash)) {
      res.status(409).json({ error: 'Akun ini sedang dipakai di perangkat atau tab lain.' });
      return;
    }
    accountSecretHashes.set(personalId, secretHash);
    if (tokenHash) {
      if (existingSess && existingSess.tokenHash === tokenHash) {
        existingSess.lastSeen = Date.now();
      } else if (!existingSess) {
        activeSessions.set(personalId, {
          personalId,
          tokenHash,
          issuedAt: Date.now(),
          lastSeen: Date.now(),
        });
      }
    }

    const httpKey = `http_${personalId}`;
    const now = Date.now();
    // Prefer healthy open WS session for this player; close stale zombie WS only if genuinely silent
    let existingWs = Array.from(players.values()).find(
      (p) => p.personalId === personalId && p.ws && p.ws.readyState === WebSocket.OPEN,
    );
    if (
      existingWs &&
      now - existingWs.lastSeen > 12000 &&
      (body.forceHttpFallback === true || now - existingWs.lastSeen > WS_STALE_TTL_MS)
    ) {
      const staleSocket = existingWs.ws;
      players.delete(existingWs.socketId);
      existingWs = undefined;
      try {
        staleSocket?.close(1000, 'Superseded by HTTP sync');
      } catch {
        // ignore
      }
    }
    const rawEra = String(body.era || 'kegelapan').slice(0, 24);
    const rawWeapon = String(body.equippedWeapon || 'tangan-kosong').slice(0, 32);
    const rawArmor = String(body.equippedArmor || 'kain-lusuh').slice(0, 32);
    const rawAccessory = String(body.equippedAccessory || 'tanpa-asesoris').slice(0, 32);
    const rawTool = String(body.equippedTool || 'tangan').slice(0, 32);
    const rawVehicle = body.activeVehicle ? String(body.activeVehicle).slice(0, 32) : null;
    const rawCaveId = typeof body.activeCaveId === 'string' ? body.activeCaveId.slice(0, 24) : null;
    const worldMetrics = getCurrentWorldMetrics();
    const rawHomePos = body.homePos as { x?: unknown; z?: unknown } | null | undefined;
    const homePos =
      rawHomePos && Number.isFinite(Number(rawHomePos.x)) && Number.isFinite(Number(rawHomePos.z))
        ? {
            x: Number(wrapCoord(Number(rawHomePos.x), worldMetrics.worldSize).toFixed(2)),
            z: Number(wrapCoord(Number(rawHomePos.z), worldMetrics.worldSize).toFixed(2)),
          }
        : null;
    const px = Number.isFinite(Number(body.x))
      ? Number(wrapCoord(Number(body.x), worldMetrics.worldSize).toFixed(2))
      : 0;
    const py = Number.isFinite(Number(body.y))
      ? Number(wrapCoord(Number(body.y), worldMetrics.worldSize).toFixed(2))
      : 0;
    const parsedEra = VALID_ERA_SET.has(rawEra) ? rawEra : 'kegelapan';
    const parsedLevel = Math.max(1, Math.min(999, Math.floor(Number(body.level) || 1)));
    const parsedWeapon = VALID_WEAPON_SET.has(rawWeapon) ? rawWeapon : 'tangan-kosong';
    const parsedArmor = VALID_ARMOR_SET.has(rawArmor) ? rawArmor : 'kain-lusuh';
    const parsedAccessory = VALID_ACCESSORY_SET.has(rawAccessory) ? rawAccessory : 'tanpa-asesoris';
    const parsedTool = VALID_TOOL_SET.has(rawTool) ? rawTool : 'tangan';
    const parsedVehicle = rawVehicle && VALID_VEHICLE_SET.has(rawVehicle) ? rawVehicle : null;
    const parsedCaveId = rawCaveId && VALID_CAVE_SET.has(rawCaveId) ? rawCaveId : null;
    const parsedHomeTier = Math.max(0, Math.min(5, Math.floor(Number(body.homeTier) || 0)));
    const parsedTorchLit = Boolean(body.torchLit);
    const parsedResourceScore = Math.max(0, Math.min(10000000, Math.floor(Number(body.resourceScore) || 0)));

    if (!existingWs) {
      const currentEntry = players.get(httpKey);
      players.set(httpKey, {
        socketId: httpKey,
        personalId,
        playerName: playerName || personalId,
        x: px,
        y: py,
        status: 'idle',
        wins: currentEntry?.wins || 0,
        matches: currentEntry?.matches || 0,
        era: parsedEra,
        level: parsedLevel,
        equippedWeapon: parsedWeapon,
        equippedArmor: parsedArmor,
        equippedAccessory: parsedAccessory,
        equippedTool: parsedTool,
        activeVehicle: parsedVehicle,
        activeCaveId: parsedCaveId,
        homeTier: parsedHomeTier,
        homePos,
        torchLit: parsedTorchLit,
        resourceScore: parsedResourceScore,
        roomId: null,
        lastSeen: now,
        sessionTokenHash: tokenHash || currentEntry?.sessionTokenHash,
      });
    } else {
      existingWs.era = parsedEra;
      existingWs.level = parsedLevel;
      existingWs.equippedWeapon = parsedWeapon;
      existingWs.equippedArmor = parsedArmor;
      existingWs.equippedAccessory = parsedAccessory;
      existingWs.equippedTool = parsedTool;
      existingWs.activeVehicle = parsedVehicle;
      existingWs.activeCaveId = parsedCaveId;
      existingWs.homeTier = parsedHomeTier;
      existingWs.homePos = homePos;
      existingWs.torchLit = parsedTorchLit;
      existingWs.resourceScore = parsedResourceScore;
      existingWs.lastSeen = now;
      if (tokenHash) existingWs.sessionTokenHash = tokenHash;
    }

    if (body.profileSnapshot) {
      const acc = await getRegisteredAccount(personalId);
      if (acc) {
        const prevClaimed = Array.isArray(acc.profileSnapshot?._claimedMilestones)
          ? acc.profileSnapshot._claimedMilestones
          : Array.from(getClaimedMilestoneSet(personalId));
        acc.profileSnapshot = {
          ...sanitizeProfileSnapshot(body.profileSnapshot),
          _claimedMilestones: prevClaimed,
        };
        acc.updatedAt = new Date().toISOString();
        await upsertAccount(acc);
      }
    }

    sweepStaleSessions(now);

    const storedEconomy = economies.get(personalId) || (await loadEconomy(personalId));
    const incomingInv = sanitizeInventory(body.inventory);
    let economy: EconomyState;
    let inventoryUpdated = false;
    if (!storedEconomy) {
      const verifiedRestore = tryRestoreVerifiedEconomy(personalId, body.economyRestore);
      const cappedInitial = Object.fromEntries(
        Object.entries(incomingInv).map(([k, v]) => [k, Math.min(40, v)]),
      );
      economy = {
        coins: verifiedRestore ? verifiedRestore.coins : 0,
        inventory: cappedInitial,
      };
      if (verifiedRestore) {
        claimedMilestones.set(personalId, new Set(verifiedRestore.claimedMilestones));
      }
      inventoryUpdated = true;
      await upsertEconomy(personalId, playerName || personalId, economy);
    } else {
      economy = storedEconomy;
      if (body.inventory && typeof body.inventory === 'object') {
        let rate = syncRateWindow.get(personalId);
        if (!rate || now - rate.windowStart > 10000) {
          rate = { windowStart: now, gained: 0 };
        }
        const nextInventory: Record<string, number> = {};
        for (const itemId of VALID_ITEM_IDS) {
          const prevQty = economy.inventory[itemId] || 0;
          const nextQty = incomingInv[itemId] || 0;
          if (nextQty <= 0) continue;
          if (nextQty > prevQty) {
            const delta = Math.min(24, nextQty - prevQty);
            if (rate.gained + delta <= 120) {
              nextInventory[itemId] = prevQty + delta;
              rate.gained += delta;
            } else {
              nextInventory[itemId] = prevQty;
            }
          } else {
            nextInventory[itemId] = nextQty;
          }
          if ((nextInventory[itemId] || 0) !== prevQty) {
            inventoryUpdated = true;
          }
        }
        if (Object.keys(economy.inventory).some((k) => !nextInventory[k])) {
          inventoryUpdated = true;
        }
        syncRateWindow.set(personalId, rate);
        economy.inventory = nextInventory;
        if (inventoryUpdated) {
          await upsertEconomy(personalId, playerName || personalId, economy);
        }
      }
    }
    economies.set(personalId, economy);

    if (!existingWs || inventoryUpdated) {
      broadcastLobbyPositions();
    }

    const myPendingOffers = Array.from(tradeOffers.values()).filter(
      (offer) => offer.toPersonalId === personalId,
    );
    const myOutgoingOffers = Array.from(tradeOffers.values()).filter(
      (offer) => offer.fromPersonalId === personalId,
    );
    let myParcels = parcels.get(personalId);
    if (!myParcels) {
      myParcels = await loadPendingParcels(personalId);
      parcels.set(personalId, myParcels);
    }
    const notices = drainHttpNotices(personalId);
    const claimedList = Array.from(getClaimedMilestoneSet(personalId));

    const allParties = serializeAllParties();
    const myParty = allParties.find((pt) => pt.memberIds.includes(personalId)) || null;

    res.json({
      ok: true,
      players: serializePlayers(),
      chatHistory: chatHistory.slice(-40),
      marketListings: serializeMarket(),
      fishExhibits: serializeFishExhibits(),
      fishAuctions: serializeFishAuctions(),
      tradeOffers: myPendingOffers,
      outgoingTradeOffers: myOutgoingOffers,
      parcels: myParcels || [],
      party: myParty,
      allParties,
      raidBoss: getActiveRaidBossForPlayer(personalId),
      notices,
      economy,
      claimedMilestones: claimedList,
      economyProof: signEconomyProof(personalId, economy.coins, claimedList),
      worldMetrics: getCurrentWorldMetrics(),
    });
    } catch (err) {
      console.error('[World] sync failed:', err);
      res.status(500).json({ error: 'Gagal menyinkronkan data dunia.' });
    }
  });

  app.post('/api/world/chat', async (req, res) => {
    try {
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
    const mod = moderateChatMessage(rawText);
    if (mod.keputusan === 'BLOKIR' || !mod.allowed) {
      res.status(400).json({
        error: mod.alasan_singkat || 'Mohon gunakan bahasa yang sopan dan ramah anak.',
        moderation: {
          keputusan: mod.keputusan,
          kategori: mod.kategori,
          tingkat_pelanggaran: mod.tingkat_pelanggaran,
          alasan_singkat: mod.alasan_singkat,
        },
      });
      return;
    }
    const text = mod.pesan_bersih;
    const secretHash = hashSecret(accountSecret);
    const tokenHash = sessionToken ? hashSecret(sessionToken) : null;
    const registeredHash = accountSecretHashes.get(personalId);
    if (registeredHash && !timingSafeCompareString(registeredHash, secretHash)) {
      res.status(403).json({ error: 'Sesi akun tidak cocok. Silakan keluar dan masuk ulang.' });
      return;
    }
    const existingSess = activeSessions.get(personalId);
    if (existingSess && (!tokenHash || existingSess.tokenHash !== tokenHash)) {
      res.status(409).json({ error: 'Sesi akun sudah digantikan di perangkat atau tab lain.' });
      return;
    }
    if (isAccountCurrentlyActive(personalId, tokenHash)) {
      res.status(409).json({ error: 'Akun sedang dipakai di perangkat atau tab lain.' });
      return;
    }
    accountSecretHashes.set(personalId, secretHash);
    if (tokenHash) {
      if (existingSess && existingSess.tokenHash === tokenHash) existingSess.lastSeen = Date.now();
    }

    const sender = Array.from(players.values()).find((p) => p.personalId === personalId);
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
    await saveChatMessage(chatMsg);
    const worldSize = getCurrentWorldMetrics().worldSize;
    for (const p of players.values()) {
      if (channel === 'area' && sender) {
        const dist = wrappedDistance(p.x, p.y, sender.x, sender.y, worldSize);
        if (dist > 28) continue;
      }
      sendWs(p.ws, { type: 'chat:message', message: chatMsg });
    }
    res.json({ ok: true, message: chatMsg });
    } catch (err) {
      console.error('[World] chat failed:', err);
      res.status(500).json({ error: 'Gagal mengirim pesan ke server.' });
    }
  });

  app.post('/api/world/economy-action', async (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const personalId = normalizePersonalId(body.personalId);
      const playerName = String(body.playerName || personalId).trim().slice(0, 50);
      const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
      const sessionToken = typeof body.sessionToken === 'string' ? body.sessionToken.trim() : '';
      const action = String(body.action || '').trim();

      if (!personalId || accountSecret.length < 16 || !action) {
        res.status(400).json({ error: 'Permintaan atau sesi akun tidak valid.' });
        return;
      }

      const secretHash = hashSecret(accountSecret);
      const tokenHash = sessionToken ? hashSecret(sessionToken) : null;
      const registeredHash = accountSecretHashes.get(personalId);
      if (registeredHash && !timingSafeCompareString(registeredHash, secretHash)) {
        res.status(403).json({ error: 'Sesi akun tidak cocok. Silakan keluar dan masuk ulang.' });
        return;
      }
      const existingSess = activeSessions.get(personalId);
      if (existingSess && (!tokenHash || existingSess.tokenHash !== tokenHash)) {
        res.status(409).json({ error: 'Sesi akun sudah digantikan di perangkat atau tab lain.' });
        return;
      }
      if (isAccountCurrentlyActive(personalId, tokenHash)) {
        res.status(409).json({ error: 'Akun sedang dipakai di perangkat atau tab lain.' });
        return;
      }
      accountSecretHashes.set(personalId, secretHash);
      if (tokenHash) {
        if (existingSess && existingSess.tokenHash === tokenHash) existingSess.lastSeen = Date.now();
      }

      const actor = Array.from(players.values()).find((p) => p.personalId === personalId);
      if (actor) actor.lastSeen = Date.now();

      let economy = economies.get(personalId) || (await loadEconomy(personalId));
      const incomingInv = sanitizeInventory(body.inventory);
      if (!economy) {
        const verifiedRestore = tryRestoreVerifiedEconomy(personalId, body.economyRestore);
        economy = {
          coins: verifiedRestore ? verifiedRestore.coins : 0,
          inventory: Object.fromEntries(Object.entries(incomingInv).map(([k, v]) => [k, Math.min(40, v)])),
        };
        if (verifiedRestore) {
          claimedMilestones.set(personalId, new Set(verifiedRestore.claimedMilestones));
        }
        await upsertEconomy(personalId, playerName || personalId, economy);
      } else if (body.inventory && typeof body.inventory === 'object') {
        for (const itemId of VALID_ITEM_IDS) {
          const prevQty = economy.inventory[itemId] || 0;
          const nextQty = incomingInv[itemId] || 0;
          if (nextQty > prevQty) {
            economy.inventory[itemId] = prevQty + Math.min(24, nextQty - prevQty);
          }
        }
      }
      economies.set(personalId, economy);

      const respondWithState = (notice: string, statusCode = 200) => {
        const myOffers = Array.from(tradeOffers.values()).filter((o) => o.toPersonalId === personalId);
        const myOutgoing = Array.from(tradeOffers.values()).filter((o) => o.fromPersonalId === personalId);
        const myParcels = parcels.get(personalId) || [];
        const claimedList = Array.from(getClaimedMilestoneSet(personalId));
        const allParties = serializeAllParties();
        const myParty = allParties.find((pt) => pt.memberIds.includes(personalId)) || null;
        res.status(statusCode).json({
          ok: statusCode < 400,
          error: statusCode >= 400 ? notice : undefined,
          notice,
          economy,
          players: serializePlayers(),
          marketListings: serializeMarket(),
          fishExhibits: serializeFishExhibits(),
          fishAuctions: serializeFishAuctions(),
          tradeOffers: myOffers,
          outgoingTradeOffers: myOutgoing,
          parcels: myParcels,
          party: myParty,
          allParties,
          raidBoss: getActiveRaidBossForPlayer(personalId),
          claimedMilestones: claimedList,
          economyProof: signEconomyProof(personalId, economy.coins, claimedList),
        });
      };

      if (action === 'trade:create') {
        const targetPersonalId = normalizePersonalId(body.targetPersonalId);
        const item = String(body.item || '').trim().toLowerCase().slice(0, 32);
        const quantity = Math.floor(Number(body.quantity));
        const price = Math.floor(Number(body.price));
        const targetOnline = findPlayerByPersonalId(targetPersonalId);
        const targetKnownAcc = targetOnline ? null : await getRegisteredAccount(targetPersonalId);
        const targetKnownEco = targetOnline || targetKnownAcc ? null : economies.get(targetPersonalId);
        if (!targetPersonalId || targetPersonalId === personalId || (!targetOnline && !targetKnownAcc && !targetKnownEco)) {
          respondWithState('ID Pemain tujuan belum ditemukan atau belum masuk dunia.', 400);
          return;
        }
        const resolvedTargetName = targetOnline?.playerName || targetKnownAcc?.playerName || targetPersonalId;
        if (!VALID_ITEM_IDS.has(item) || !Number.isFinite(quantity) || quantity < 1 || !Number.isFinite(price) || price < 0 || price > 1000000000) {
          respondWithState('Penawaran perdagangan tidak valid.', 400);
          return;
        }
        if ((economy.inventory[item] || 0) < quantity) {
          respondWithState('Barang yang ditawarkan di tas tidak mencukupi.', 400);
          return;
        }
        const offer: TradeOffer = {
          id: `trade_${crypto.randomBytes(5).toString('hex')}`,
          fromSocketId: actor?.socketId || `http_${personalId}`,
          fromPersonalId: personalId,
          fromName: actor?.playerName || playerName || personalId,
          toPersonalId: targetPersonalId,
          toName: resolvedTargetName,
          item,
          quantity,
          price,
          createdAt: new Date().toISOString(),
        };
        tradeOffers.set(offer.id, offer);
        sendWsToPersonalId(targetPersonalId, { type: 'trade:offer', offer });
        sendTradeOffersSyncToPersonalId(targetPersonalId);
        deliverRealtimeNotice(targetPersonalId, `${offer.fromName} mengajak berdagang: ${quantity}x ${item} (${price} koin).`);
        sendTradeOffersSyncToPersonalId(personalId);
        broadcastLobbyPositions();
        respondWithState(`Tawaran dagang dikirim ke ${resolvedTargetName}. Menunggu diterima/ditolak.`);
        return;
      }

      if (action === 'trade:accept') {
        const offerId = String(body.offerId || '');
        const offer = tradeOffers.get(offerId);
        if (!offer || offer.toPersonalId !== personalId) {
          respondWithState('Penawaran perdagangan tidak ditemukan.', 404);
          return;
        }
        const sellerEconomy = economies.get(offer.fromPersonalId) || (await loadEconomy(offer.fromPersonalId));
        if (!sellerEconomy) {
          tradeOffers.delete(offerId);
          sendTradeOffersSyncToPersonalId(personalId);
          sendTradeOffersSyncToPersonalId(offer.fromPersonalId);
          respondWithState('Data ekonomi penjual tidak tersedia.', 400);
          return;
        }
        if ((sellerEconomy.inventory[offer.item] || 0) < offer.quantity) {
          tradeOffers.delete(offerId);
          sendTradeOffersSyncToPersonalId(personalId);
          sendTradeOffersSyncToPersonalId(offer.fromPersonalId);
          respondWithState('Stok barang penjual tidak lagi mencukupi.', 400);
          return;
        }
        if (economy.coins < offer.price) {
          respondWithState(
            `Koinmu belum cukup (butuh ${offer.price} koin). Buka Bursa Pemain -> Sumber Koin untuk tukar hasil survival atau klaim Beasiswa Level!`,
            400,
          );
          return;
        }
        sellerEconomy.inventory[offer.item] -= offer.quantity;
        if (sellerEconomy.inventory[offer.item] <= 0) delete sellerEconomy.inventory[offer.item];
        sellerEconomy.coins += offer.price;
        economy.coins -= offer.price;
        economy.inventory[offer.item] = (economy.inventory[offer.item] || 0) + offer.quantity;
        economies.set(offer.fromPersonalId, sellerEconomy);
        economies.set(personalId, economy);
        tradeOffers.delete(offerId);

        const sellerNotice = `${playerName || personalId} MENERIMA perdagangan ${offer.quantity}x ${offer.item} (+${offer.price} koin).`;
        const buyerNotice = `Perdagangan berhasil: +${offer.quantity} ${offer.item} diterima!`;

        // Push instant real-time updates before awaiting DB persistence
        sendEconomyStateToPersonalId(offer.fromPersonalId);
        sendWsToPersonalId(offer.fromPersonalId, { type: 'trade:resolved', offerId, status: 'accepted', summary: sellerNotice });
        sendTradeOffersSyncToPersonalId(offer.fromPersonalId);
        deliverRealtimeNotice(offer.fromPersonalId, sellerNotice);

        sendEconomyStateToPersonalId(personalId);
        sendWsToPersonalId(personalId, { type: 'trade:resolved', offerId, status: 'accepted', summary: buyerNotice });
        sendTradeOffersSyncToPersonalId(personalId);
        broadcastLobbyPositions();

        await Promise.all([
          upsertEconomy(offer.fromPersonalId, offer.fromName, sellerEconomy),
          upsertEconomy(personalId, playerName || personalId, economy),
        ]);
        respondWithState(buyerNotice);
        return;
      }

      if (action === 'trade:decline') {
        const offerId = String(body.offerId || '');
        const offer = tradeOffers.get(offerId);
        if (offer && offer.toPersonalId === personalId) {
          tradeOffers.delete(offerId);
          const sellerNotice = `${playerName || personalId} menolak tawaran ${offer.quantity}x ${offer.item}.`;
          const buyerNotice = `Kamu menolak tawaran ${offer.quantity}x ${offer.item} dari ${offer.fromName}.`;
          sendWsToPersonalId(offer.fromPersonalId, { type: 'trade:resolved', offerId, status: 'declined', summary: sellerNotice });
          sendTradeOffersSyncToPersonalId(offer.fromPersonalId);
          deliverRealtimeNotice(offer.fromPersonalId, sellerNotice);

          sendWsToPersonalId(personalId, { type: 'trade:resolved', offerId, status: 'declined', summary: buyerNotice });
          sendTradeOffersSyncToPersonalId(personalId);
        }
        respondWithState('Tawaran perdagangan ditolak.');
        return;
      }

      if (action === 'trade:cancel') {
        const offerId = String(body.offerId || '');
        const offer = tradeOffers.get(offerId);
        if (offer && offer.fromPersonalId === personalId) {
          tradeOffers.delete(offerId);
          const targetNotice = `${offer.fromName} membatalkan tawaran perdagangan.`;
          const senderNotice = `Tawaran ${offer.quantity}x ${offer.item} kepada ${offer.toName} dibatalkan.`;
          sendWsToPersonalId(offer.toPersonalId, { type: 'trade:resolved', offerId, status: 'cancelled', summary: targetNotice });
          sendTradeOffersSyncToPersonalId(offer.toPersonalId);
          deliverRealtimeNotice(offer.toPersonalId, targetNotice);

          sendWsToPersonalId(personalId, { type: 'trade:resolved', offerId, status: 'cancelled', summary: senderNotice });
          sendTradeOffersSyncToPersonalId(personalId);
        }
        respondWithState('Tawaran perdagangan dibatalkan.');
        return;
      }

      if (action === 'post:send') {
        const targetPersonalId = normalizePersonalId(body.targetPersonalId);
        const item = String(body.item || '').trim().toLowerCase().slice(0, 32);
        const quantity = Math.floor(Number(body.quantity));
        const message = String(body.message || '').trim().slice(0, 140);
        if (!targetPersonalId || targetPersonalId === personalId) {
          respondWithState('ID penerima paket tidak valid.', 400);
          return;
        }
        if (!VALID_ITEM_IDS.has(item) || !Number.isFinite(quantity) || quantity < 1) {
          respondWithState('Isi atau jumlah paket tidak valid.', 400);
          return;
        }
        if ((economy.inventory[item] || 0) < quantity) {
          respondWithState('Stok barang untuk dikirim tidak mencukupi.', 400);
          return;
        }
        economy.inventory[item] -= quantity;
        if (economy.inventory[item] <= 0) delete economy.inventory[item];
        const parcel: Parcel = {
          id: `pkg_${crypto.randomBytes(5).toString('hex')}`,
          fromName: actor?.playerName || playerName || personalId,
          item,
          quantity,
          message,
          sentAt: new Date().toISOString(),
        };
        const targetParcels = parcels.get(targetPersonalId) || (await loadPendingParcels(targetPersonalId));
        targetParcels.push(parcel);
        parcels.set(targetPersonalId, targetParcels);

        const parcelNotice = `Paket masuk dari ${parcel.fromName}: ${quantity}x ${item}.`;
        sendWsToPersonalId(targetPersonalId, { type: 'post:mail', parcel });
        sendWsToPersonalId(targetPersonalId, { type: 'parcels:sync', parcels: targetParcels });
        deliverRealtimeNotice(targetPersonalId, parcelNotice);
        sendEconomyStateToPersonalId(personalId);
        broadcastLobbyPositions();

        await Promise.all([
          createParcel(targetPersonalId, parcel),
          upsertEconomy(personalId, playerName || personalId, economy),
        ]);
        respondWithState(`Paket ${quantity}x ${item} dikirim kepada ${targetPersonalId}.`);
        return;
      }

      if (action === 'post:claim') {
        const parcelId = String(body.parcelId || '');
        const targetParcels = parcels.get(personalId) || (await loadPendingParcels(personalId));
        const idx = targetParcels.findIndex((p) => p.id === parcelId);
        if (idx < 0) {
          respondWithState('Paket tidak ditemukan.', 404);
          return;
        }
        const [inMem] = targetParcels.splice(idx, 1);
        const dbParcel = await claimParcel(personalId, parcelId);
        const parcel = dbParcel || (!databaseEnabled ? inMem : null);
        if (!parcel) {
          respondWithState('Paket tidak ditemukan atau sudah diambil.', 404);
          return;
        }
        economy.inventory[parcel.item] = (economy.inventory[parcel.item] || 0) + parcel.quantity;
        parcels.set(personalId, targetParcels);
        const claimSummary = `Paket diterima: +${parcel.quantity} ${parcel.item}.`;
        sendEconomyStateToPersonalId(personalId);
        sendWsToPersonalId(personalId, { type: 'post:resolved', parcelId, summary: claimSummary });
        sendWsToPersonalId(personalId, { type: 'parcels:sync', parcels: targetParcels });
        broadcastLobbyPositions();
        await upsertEconomy(personalId, playerName || personalId, economy);
        respondWithState(claimSummary);
        return;
      }

      if (action === 'market:list') {
        const item = String(body.item || '').trim().toLowerCase().slice(0, 32);
        const quantity = Math.floor(Number(body.quantity));
        const pricePerUnit = Math.floor(Number(body.pricePerUnit));
        if (!VALID_ITEM_IDS.has(item) || !Number.isFinite(quantity) || quantity < 1 || !Number.isFinite(pricePerUnit) || pricePerUnit < 1 || pricePerUnit > 1000000000) {
          respondWithState('Data penawaran bursa tidak valid.', 400);
          return;
        }
        if ((economy.inventory[item] || 0) < quantity) {
          respondWithState('Stok di tas tidak cukup untuk dijual di bursa.', 400);
          return;
        }
        economy.inventory[item] -= quantity;
        if (economy.inventory[item] <= 0) delete economy.inventory[item];
        const listing: MarketListing = {
          id: `mkt_${crypto.randomBytes(5).toString('hex')}`,
          sellerId: personalId,
          sellerName: actor?.playerName || playerName || personalId,
          sellerEra: actor?.era || 'kegelapan',
          item,
          quantity,
          pricePerUnit,
          createdAt: new Date().toISOString(),
        };
        marketListings.set(listing.id, listing);
        saveDiskMarketListings(Array.from(marketListings.values()));
        await upsertEconomy(personalId, playerName || personalId, economy);
        broadcastMarketState();
        respondWithState(`Terdaftar di Bursa Pemain: ${quantity}x ${item} (@${pricePerUnit} koin).`);
        return;
      }

      if (action === 'market:buy') {
        const listingId = String(body.listingId || '');
        const buyQty = Math.floor(Number(body.quantity) || 1);
        const listing = marketListings.get(listingId);
        if (!listing) {
          respondWithState('Barang di bursa sudah terjual atau tidak ditemukan.', 404);
          return;
        }
        if (listing.sellerId === personalId) {
          respondWithState('Gunakan Batal Jual untuk menarik barang milikmu sendiri.', 400);
          return;
        }
        const actualQty = Math.min(listing.quantity, Math.max(1, buyQty));
        const totalCost = actualQty * listing.pricePerUnit;
        if (economy.coins < totalCost) {
          respondWithState(
            `Koin tidak cukup (butuh ${totalCost} koin). Tukar hasil panen/mancing atau klaim Beasiswa Level di Sumber Koin!`,
            400,
          );
          return;
        }
        economy.coins -= totalCost;
        economy.inventory[listing.item] = (economy.inventory[listing.item] || 0) + actualQty;
        listing.quantity -= actualQty;
        if (listing.quantity <= 0) marketListings.delete(listingId);
        saveDiskMarketListings(Array.from(marketListings.values()));
        const sellerEconomy =
          economies.get(listing.sellerId) ||
          (await loadEconomy(listing.sellerId)) || { coins: 0, inventory: {} };
        sellerEconomy.coins += totalCost;
        economies.set(listing.sellerId, sellerEconomy);
        sendEconomyStateToPersonalId(listing.sellerId);
        deliverRealtimeNotice(listing.sellerId, `${playerName || personalId} membeli ${actualQty}x ${listing.item} (+${totalCost} koin)!`);
        broadcastMarketState();
        broadcastLobbyPositions();
        await Promise.all([
          upsertEconomy(personalId, playerName || personalId, economy),
          upsertEconomy(listing.sellerId, listing.sellerName, sellerEconomy),
        ]);
        respondWithState(`Berhasil membeli ${actualQty}x ${listing.item} dari ${listing.sellerName}.`);
        return;
      }

      if (action === 'market:cancel') {
        const listingId = String(body.listingId || '');
        const listing = marketListings.get(listingId);
        if (!listing || listing.sellerId !== personalId) {
          respondWithState('Listing tidak ditemukan.', 404);
          return;
        }
        marketListings.delete(listingId);
        saveDiskMarketListings(Array.from(marketListings.values()));
        economy.inventory[listing.item] = (economy.inventory[listing.item] || 0) + listing.quantity;
        await upsertEconomy(personalId, playerName || personalId, economy);
        broadcastMarketState();
        respondWithState(`Listing ${listing.item} dikembalikan ke inventaris.`);
        return;
      }

      if (action === 'economy:mint_coins') {
        if ((economy.inventory.bijih_emas || 0) < 1 || (economy.inventory.batu_bara || 0) < 1) {
          respondWithState('Butuh 1 Bijih Emas dan 1 Batu Bara untuk mencetak koin.', 400);
          return;
        }
        economy.inventory.bijih_emas -= 1;
        if (economy.inventory.bijih_emas <= 0) delete economy.inventory.bijih_emas;
        economy.inventory.batu_bara -= 1;
        if (economy.inventory.batu_bara <= 0) delete economy.inventory.batu_bara;
        economy.coins += 120;
        await upsertEconomy(personalId, playerName || personalId, economy);
        respondWithState('Berhasil mencetak +120 koin!');
        return;
      }

      if (action === 'economy:exchange_coins') {
        const offerId = String(body.offerId || '').trim();
        const offer = COIN_EXCHANGE_MAP[offerId];
        if (!offer) {
          respondWithState('Paket penukaran koin tidak ditemukan.', 404);
          return;
        }
        for (const [mat, qty] of Object.entries(offer.requirements)) {
          if ((economy.inventory[mat] || 0) < qty) {
            respondWithState(`Bahan kurang: butuh ${qty}x ${mat.replace(/_/g, ' ')}.`, 400);
            return;
          }
        }
        for (const [mat, qty] of Object.entries(offer.requirements)) {
          economy.inventory[mat] -= qty;
          if (economy.inventory[mat] <= 0) delete economy.inventory[mat];
        }
        economy.coins += offer.coins;
        await upsertEconomy(personalId, playerName || personalId, economy);
        broadcastLobbyPositions();
        respondWithState(`+${offer.coins} Koin Nusantara dari ${offer.label}!`);
        return;
      }

      if (action === 'economy:claim_milestone') {
        const milestoneId = String(body.milestoneId || '').trim();
        const spec = COIN_MILESTONE_MAP[milestoneId];
        if (!spec) {
          respondWithState('Beasiswa pencapaian tidak ditemukan.', 404);
          return;
        }
        const claimed = getClaimedMilestoneSet(personalId);
        if (claimed.has(milestoneId)) {
          respondWithState('Beasiswa pencapaian ini sudah pernah diklaim.', 400);
          return;
        }
        const acc = await getRegisteredAccount(personalId);
        const currentLevel = Math.max(actor?.level || 1, Number(acc?.profileSnapshot?.level) || 1);
        const unlockedTechs = Array.isArray(acc?.profileSnapshot?.unlockedTechs)
          ? (acc.profileSnapshot.unlockedTechs as string[])
          : [];
        if (spec.minLevel && currentLevel < spec.minLevel) {
          respondWithState(`Capai Level ${spec.minLevel} terlebih dahulu untuk klaim beasiswa ini.`, 400);
          return;
        }
        if (spec.requiredTech && !unlockedTechs.includes(spec.requiredTech)) {
          respondWithState(`Kuasai teknologi "${spec.requiredTech}" di tab Peradaban terlebih dahulu.`, 400);
          return;
        }
        await markMilestoneClaimed(personalId, milestoneId);
        economy.coins += spec.coins;
        await upsertEconomy(personalId, playerName || personalId, economy);
        broadcastLobbyPositions();
        respondWithState(`+${spec.coins} Koin dari ${spec.title}!`);
        return;
      }

      if (action === 'economy:spend_tech') {
        const techId = String(body.techId || '').slice(0, 32);
        const tech = TECHNOLOGIES.find((t) => t.id === techId);
        if (!tech) {
          respondWithState('Teknologi tidak ditemukan.', 404);
          return;
        }
        if (economy.coins < tech.cost) {
          respondWithState(`Koin tidak cukup untuk riset ${tech.name}.`, 400);
          return;
        }
        economy.coins -= tech.cost;
        await upsertEconomy(personalId, playerName || personalId, economy);
        respondWithState(`Koin digunakan untuk riset ${tech.name}.`);
        return;
      }

      if (action === 'gallery:exhibit') {
        const fishId = String(body.fishId || '').trim();
        const caption = String(body.caption || '').trim().slice(0, 90) || 'Tangkapan kebanggaan Nusantara';
        if (!VALID_FISH_IDS.has(fishId)) {
          respondWithState('Jenis ikan tidak valid untuk dipamerkan di galeri.', 400);
          return;
        }
        if ((economy.inventory[fishId] || 0) < 1) {
          respondWithState('Ikan ini tidak tersedia di inventarismu.', 400);
          return;
        }
        const ownExhibitsCount = Array.from(fishExhibits.values()).filter((e) => e.ownerId === personalId).length;
        if (ownExhibitsCount >= 6) {
          respondWithState('Maksimal 6 ikan aktif per pemain di galeri. Tarik atau jual ke kurator dahulu.', 400);
          return;
        }
        economy.inventory[fishId] -= 1;
        if (economy.inventory[fishId] <= 0) delete economy.inventory[fishId];
        const exhibit: StoredFishExhibit = {
          id: `exh_${crypto.randomBytes(5).toString('hex')}`,
          ownerId: personalId,
          ownerName: actor?.playerName || playerName || personalId,
          fishId,
          caption,
          likes: [],
          donationsTotal: 0,
          donorsCount: 0,
          createdAt: new Date().toISOString(),
        };
        fishExhibits.set(exhibit.id, exhibit);
        await Promise.all([
          upsertEconomy(personalId, playerName || personalId, economy),
          saveFishExhibits(Array.from(fishExhibits.values())),
        ]);
        broadcastGalleryState();
        broadcastLobbyPositions();
        respondWithState(`Ikan ${fishId.replace(/_/g, ' ')} dipajang di Galeri Ikan!`);
        return;
      }

      if (action === 'gallery:withdraw') {
        const exhibitId = String(body.exhibitId || '').trim();
        const exhibit = fishExhibits.get(exhibitId);
        if (!exhibit || exhibit.ownerId !== personalId) {
          respondWithState('Pameran ikan tidak ditemukan.', 404);
          return;
        }
        fishExhibits.delete(exhibitId);
        economy.inventory[exhibit.fishId] = (economy.inventory[exhibit.fishId] || 0) + 1;
        await Promise.all([
          upsertEconomy(personalId, playerName || personalId, economy),
          saveFishExhibits(Array.from(fishExhibits.values())),
        ]);
        broadcastGalleryState();
        broadcastLobbyPositions();
        respondWithState(`Ikan ${exhibit.fishId.replace(/_/g, ' ')} dikembalikan ke tas.`);
        return;
      }

      if (action === 'gallery:like') {
        const exhibitId = String(body.exhibitId || '').trim();
        const exhibit = fishExhibits.get(exhibitId);
        if (!exhibit) {
          respondWithState('Pameran ikan tidak ditemukan.', 404);
          return;
        }
        if (exhibit.ownerId === personalId) {
          respondWithState('Penjelajah lain yang memberi apresiasi suka pada pameranmu!', 400);
          return;
        }
        const likedIdx = exhibit.likes.indexOf(personalId);
        let msgText = '';
        if (likedIdx >= 0) {
          exhibit.likes.splice(likedIdx, 1);
          msgText = 'Tanda suka dibatalkan.';
        } else {
          exhibit.likes.push(personalId);
          msgText = `Kamu menyukai pameran ${exhibit.fishId.replace(/_/g, ' ')} milik ${exhibit.ownerName}!`;
          deliverRealtimeNotice(
            exhibit.ownerId,
            `${actor?.playerName || playerName || personalId} menyukai ${exhibit.fishId.replace(/_/g, ' ')} di Galerimu!`,
          );
        }
        await saveFishExhibits(Array.from(fishExhibits.values()));
        broadcastGalleryState();
        respondWithState(msgText);
        return;
      }

      if (action === 'gallery:donate') {
        const exhibitId = String(body.exhibitId || '').trim();
        const amount = Math.floor(Number(body.amount));
        const exhibit = fishExhibits.get(exhibitId);
        if (!exhibit) {
          respondWithState('Pameran ikan tidak ditemukan.', 404);
          return;
        }
        if (exhibit.ownerId === personalId) {
          respondWithState('Tidak bisa berdonasi ke pameran milik sendiri.', 400);
          return;
        }
        if (!Number.isFinite(amount) || amount < 1 || amount > 100000) {
          respondWithState('Nominal donasi harus antara 1 hingga 100.000 koin.', 400);
          return;
        }
        if (economy.coins < amount) {
          respondWithState(`Koin tidak cukup untuk berdonasi ${amount} koin.`, 400);
          return;
        }
        economy.coins -= amount;
        const ownerEconomy =
          economies.get(exhibit.ownerId) ||
          (await loadEconomy(exhibit.ownerId)) || { coins: 0, inventory: {} };
        ownerEconomy.coins += amount;
        economies.set(exhibit.ownerId, ownerEconomy);
        exhibit.donationsTotal += amount;
        exhibit.donorsCount += 1;
        await Promise.all([
          upsertEconomy(personalId, playerName || personalId, economy),
          upsertEconomy(exhibit.ownerId, exhibit.ownerName, ownerEconomy),
          saveFishExhibits(Array.from(fishExhibits.values())),
        ]);
        sendEconomyStateToPersonalId(exhibit.ownerId);
        deliverRealtimeNotice(
          exhibit.ownerId,
          `${actor?.playerName || playerName || personalId} memberi donasi +${amount} koin untuk pameran ikanmu!`,
        );
        broadcastGalleryState();
        broadcastLobbyPositions();
        respondWithState(`Donasi ${amount} koin terkirim kepada ${exhibit.ownerName}!`);
        return;
      }

      if (action === 'gallery:curate_sell') {
        const exhibitId = String(body.exhibitId || '').trim();
        const exhibit = fishExhibits.get(exhibitId);
        if (!exhibit || exhibit.ownerId !== personalId) {
          respondWithState('Pameran ikan tidak ditemukan.', 404);
          return;
        }
        const baseCoins = FISH_CURATOR_BASE_COINS[exhibit.fishId] || 25;
        const popularityBonus = Math.min(35, exhibit.likes.length * 4);
        const payout = baseCoins + popularityBonus;
        fishExhibits.delete(exhibitId);
        economy.coins += payout;
        await Promise.all([
          upsertEconomy(personalId, playerName || personalId, economy),
          saveFishExhibits(Array.from(fishExhibits.values())),
        ]);
        broadcastGalleryState();
        broadcastLobbyPositions();
        respondWithState(`+${payout} Koin dari Kurator Galeri (termasuk +${popularityBonus} bonus suka)!`);
        return;
      }

      if (action === 'auction:create') {
        const fishId = String(body.fishId || '').trim();
        const startingPrice = Math.floor(Number(body.startingPrice));
        const rawMinutes = Math.floor(Number(body.durationMinutes) || 3);
        const durationMinutes = [1, 2, 3, 5, 10].includes(rawMinutes) ? rawMinutes : 3;
        if (!VALID_FISH_IDS.has(fishId)) {
          respondWithState('Hanya ikan buruan yang valid yang dapat dilelang di Balai Lelang.', 400);
          return;
        }
        if (!Number.isFinite(startingPrice) || startingPrice < 5 || startingPrice > 100000) {
          respondWithState('Harga pembuka lelang harus antara 5 hingga 100.000 koin.', 400);
          return;
        }
        if ((economy.inventory[fishId] || 0) < 1) {
          respondWithState('Stok ikan di tas tidak cukup untuk dilelang.', 400);
          return;
        }
        economy.inventory[fishId] -= 1;
        if (economy.inventory[fishId] <= 0) delete economy.inventory[fishId];
        const auction: StoredFishAuction = {
          id: `auc_${crypto.randomBytes(5).toString('hex')}`,
          sellerId: personalId,
          sellerName: actor?.playerName || playerName || personalId,
          fishId,
          startingPrice,
          highestBid: 0,
          highestBidderId: null,
          highestBidderName: null,
          bidCount: 0,
          endsAt: Date.now() + durationMinutes * 60_000,
          status: 'open',
          createdAt: new Date().toISOString(),
        };
        fishAuctions.set(auction.id, auction);
        await Promise.all([
          upsertEconomy(personalId, playerName || personalId, economy),
          saveFishAuctions(Array.from(fishAuctions.values())),
        ]);
        broadcastGalleryState();
        broadcastLobbyPositions();
        respondWithState(`Lelang ${fishId.replace(/_/g, ' ')} dibuka mulai ${startingPrice} koin (${durationMinutes} menit)!`);
        return;
      }

      if (action === 'auction:bid') {
        const auctionId = String(body.auctionId || '').trim();
        const amount = Math.floor(Number(body.amount));
        const auction = fishAuctions.get(auctionId);
        if (!auction || auction.status !== 'open') {
          respondWithState('Lelang sudah selesai atau tidak ditemukan.', 404);
          return;
        }
        if (Date.now() >= auction.endsAt) {
          respondWithState('Waktu penawaran lelang telah berakhir. Klik Selesaikan Lelang.', 400);
          return;
        }
        if (auction.sellerId === personalId) {
          respondWithState('Penjual tidak boleh menawar lelang ikannya sendiri.', 400);
          return;
        }
        if (auction.highestBidderId === personalId) {
          respondWithState('Kamu masih memegang penawaran tertinggi saat ini.', 400);
          return;
        }
        const minRequired = auction.bidCount === 0 ? auction.startingPrice : auction.highestBid + 5;
        if (!Number.isFinite(amount) || amount < minRequired || amount > 1000000) {
          respondWithState(`Penawaran minimal adalah ${minRequired} koin.`, 400);
          return;
        }
        if (economy.coins < amount) {
          respondWithState(`Koin tidak cukup untuk menawar ${amount} koin.`, 400);
          return;
        }

        const prevBidderId = auction.highestBidderId;
        const prevBid = auction.highestBid;
        economy.coins -= amount;

        const savePromises: Array<Promise<unknown>> = [
          upsertEconomy(personalId, playerName || personalId, economy),
        ];

        if (prevBidderId && prevBid > 0) {
          const prevEconomy =
            economies.get(prevBidderId) ||
            (await loadEconomy(prevBidderId)) || { coins: 0, inventory: {} };
          prevEconomy.coins += prevBid;
          economies.set(prevBidderId, prevEconomy);
          savePromises.push(
            upsertEconomy(prevBidderId, auction.highestBidderName || prevBidderId, prevEconomy),
          );
          sendEconomyStateToPersonalId(prevBidderId);
          deliverRealtimeNotice(
            prevBidderId,
            `Tawaran lelangmu terlampaui! +${prevBid} koin dikembalikan ke saldo.`,
          );
        }

        auction.highestBid = amount;
        auction.highestBidderId = personalId;
        auction.highestBidderName = actor?.playerName || playerName || personalId;
        auction.bidCount += 1;
        if (auction.endsAt - Date.now() < 15_000) {
          auction.endsAt += 15_000;
        }
        savePromises.push(saveFishAuctions(Array.from(fishAuctions.values())));
        await Promise.all(savePromises);

        deliverRealtimeNotice(
          auction.sellerId,
          `${auction.highestBidderName} menawar ${amount} koin untuk lelang ${auction.fishId.replace(/_/g, ' ')}!`,
        );
        broadcastGalleryState();
        broadcastLobbyPositions();
        respondWithState(`Penawaran ${amount} koin tercatat sebagai tertinggi!`);
        return;
      }

      if (action === 'auction:settle') {
        const auctionId = String(body.auctionId || '').trim();
        const auction = fishAuctions.get(auctionId);
        if (!auction) {
          respondWithState('Lelang tidak ditemukan.', 404);
          return;
        }
        const expired = Date.now() >= auction.endsAt;
        const canSellerCancelNoBids = auction.sellerId === personalId && auction.bidCount === 0;
        if (!expired && !canSellerCancelNoBids) {
          respondWithState('Lelang masih berlangsung dan sudah memiliki penawar.', 400);
          return;
        }

        fishAuctions.delete(auctionId);
        const savePromises: Array<Promise<unknown>> = [
          saveFishAuctions(Array.from(fishAuctions.values())),
        ];
        let summary = '';

        if (auction.highestBidderId && auction.highestBid > 0) {
          const winnerId = auction.highestBidderId;
          const winnerEco =
            winnerId === personalId
              ? economy
              : economies.get(winnerId) ||
                (await loadEconomy(winnerId)) || { coins: 0, inventory: {} };
          winnerEco.inventory[auction.fishId] = (winnerEco.inventory[auction.fishId] || 0) + 1;
          economies.set(winnerId, winnerEco);
          savePromises.push(
            upsertEconomy(winnerId, auction.highestBidderName || winnerId, winnerEco),
          );

          const sellerEco =
            auction.sellerId === personalId
              ? economy
              : economies.get(auction.sellerId) ||
                (await loadEconomy(auction.sellerId)) || { coins: 0, inventory: {} };
          sellerEco.coins += auction.highestBid;
          economies.set(auction.sellerId, sellerEco);
          savePromises.push(
            upsertEconomy(auction.sellerId, auction.sellerName, sellerEco),
          );

          await Promise.all(savePromises);
          sendEconomyStateToPersonalId(winnerId);
          sendEconomyStateToPersonalId(auction.sellerId);
          if (winnerId !== personalId) {
            deliverRealtimeNotice(
              winnerId,
              `Menang lelang! ${auction.fishId.replace(/_/g, ' ')} (+1) masuk ke tasmu.`,
            );
          }
          if (auction.sellerId !== personalId) {
            deliverRealtimeNotice(
              auction.sellerId,
              `Lelang ${auction.fishId.replace(/_/g, ' ')} terjual ke ${auction.highestBidderName} (+${auction.highestBid} koin)!`,
            );
          }
          summary = `Lelang selesai! ${auction.highestBidderName} memenangkan ${auction.fishId.replace(/_/g, ' ')} seharga ${auction.highestBid} koin.`;
        } else {
          const sellerEco =
            auction.sellerId === personalId
              ? economy
              : economies.get(auction.sellerId) ||
                (await loadEconomy(auction.sellerId)) || { coins: 0, inventory: {} };
          sellerEco.inventory[auction.fishId] = (sellerEco.inventory[auction.fishId] || 0) + 1;
          economies.set(auction.sellerId, sellerEco);
          savePromises.push(
            upsertEconomy(auction.sellerId, auction.sellerName, sellerEco),
          );
          await Promise.all(savePromises);
          sendEconomyStateToPersonalId(auction.sellerId);
          if (auction.sellerId !== personalId) {
            deliverRealtimeNotice(
              auction.sellerId,
              `Lelang ${auction.fishId.replace(/_/g, ' ')} ditutup tanpa penawar; ikan kembali ke tasmu.`,
            );
          }
          summary = `Lelang ditutup tanpa penawar; ikan dikembalikan ke ${auction.sellerName}.`;
        }

        broadcastGalleryState();
        broadcastLobbyPositions();
        respondWithState(summary);
        return;
      }

      if (action === 'party:create') {
        const existingParty = findPartyByPersonalId(personalId);
        if (existingParty) {
          respondWithState(`Kamu sudah tergabung di kelompok ${existingParty.name}. Keluar dahulu bila ingin membuat baru.`, 400);
          return;
        }
        const partyName = String(body.name || '').trim().slice(0, 36) || `Tim ${actor?.playerName || playerName || personalId}`;
        const lootMode = body.lootMode === 'approval' ? 'approval' : 'auto';
        const raidLevel = Math.max(1, Math.min(10, Math.floor(Number(body.raidLevel) || 1)));
        const party: PartyState = {
          id: `pty_${crypto.randomBytes(4).toString('hex')}`,
          name: partyName,
          leaderId: personalId,
          memberIds: [personalId],
          members: [{ personalId, playerName: actor?.playerName || playerName || personalId }],
          lootMode,
          raidLevel,
          pendingLoot: [],
          createdAt: new Date().toISOString(),
        };
        parties.set(party.id, party);
        broadcastPartyState();
        respondWithState(`Kelompok "${party.name}" dibentuk! Ajak pemain lain bergabung untuk berburu Bos Gua Atap Lv.${raidLevel}.`);
        return;
      }

      if (action === 'party:join') {
        const partyId = String(body.partyId || '').trim();
        const targetParty = parties.get(partyId);
        if (!targetParty) {
          respondWithState('Kelompok tidak ditemukan atau sudah dibubarkan.', 404);
          return;
        }
        const currentParty = findPartyByPersonalId(personalId);
        if (currentParty && currentParty.id !== targetParty.id) {
          currentParty.memberIds = currentParty.memberIds.filter((id) => id !== personalId);
          currentParty.members = currentParty.members.filter((m) => m.personalId !== personalId);
          if (currentParty.memberIds.length === 0) {
            parties.delete(currentParty.id);
          } else if (currentParty.leaderId === personalId) {
            currentParty.leaderId = currentParty.memberIds[0];
          }
        }
        if (!targetParty.memberIds.includes(personalId)) {
          if (targetParty.memberIds.length >= 6) {
            respondWithState('Kelompok sudah penuh (maksimal 6 penjelajah).', 400);
            return;
          }
          targetParty.memberIds.push(personalId);
          targetParty.members.push({ personalId, playerName: actor?.playerName || playerName || personalId });
          for (const mid of targetParty.memberIds) {
            if (mid !== personalId) {
              deliverRealtimeNotice(mid, `${actor?.playerName || playerName || personalId} bergabung ke kelompok ${targetParty.name}!`);
            }
          }
        }
        broadcastPartyState();
        respondWithState(`Bergabung ke kelompok "${targetParty.name}" (Mode Drop: ${targetParty.lootMode === 'auto' ? 'Bagi Otomatis' : 'Persetujuan Kelompok'}).`);
        return;
      }

      if (action === 'party:leave') {
        const party = findPartyByPersonalId(personalId);
        if (!party) {
          respondWithState('Kamu belum berada dalam kelompok.');
          return;
        }
        party.memberIds = party.memberIds.filter((id) => id !== personalId);
        party.members = party.members.filter((m) => m.personalId !== personalId);
        if (party.memberIds.length === 0) {
          parties.delete(party.id);
        } else {
          if (party.leaderId === personalId) {
            party.leaderId = party.memberIds[0];
          }
          for (const mid of party.memberIds) {
            deliverRealtimeNotice(mid, `${actor?.playerName || playerName || personalId} keluar dari kelompok ${party.name}.`);
          }
        }
        broadcastPartyState();
        respondWithState(`Keluar dari kelompok "${party.name}".`);
        return;
      }

      if (action === 'party:set_loot_mode') {
        const party = findPartyByPersonalId(personalId);
        if (!party) {
          respondWithState('Buat atau gabung kelompok terlebih dahulu.', 400);
          return;
        }
        if (party.leaderId !== personalId) {
          respondWithState('Hanya Ketua Kelompok yang dapat mengubah aturan bagi hasil dan level bos.', 403);
          return;
        }
        if (body.lootMode === 'auto' || body.lootMode === 'approval') {
          party.lootMode = body.lootMode;
        }
        if (Number.isFinite(Number(body.raidLevel))) {
          party.raidLevel = Math.max(1, Math.min(10, Math.floor(Number(body.raidLevel))));
        }
        for (const mid of party.memberIds) {
          if (mid !== personalId) {
            deliverRealtimeNotice(
              mid,
              `Aturan kelompok diperbarui: Bos Gua Atap Lv.${party.raidLevel} · Bagi Drop ${party.lootMode === 'auto' ? 'Otomatis' : 'Persetujuan Kelompok'}.`,
            );
          }
        }
        broadcastPartyState();
        respondWithState(`Pengaturan kelompok disimpan: Gua Atap Lv.${party.raidLevel} (${party.lootMode === 'auto' ? 'Bagi Otomatis' : 'Persetujuan Kelompok'}).`);
        return;
      }

      if (action === 'boss:damage') {
        const caveId = body.caveId === 'gua_atap' ? 'gua_atap' : body.caveId === 'gua_pindul' ? 'gua_pindul' : null;
        if (!caveId) {
          respondWithState('Gua bos tidak valid.', 400);
          return;
        }
        const party = findPartyByPersonalId(personalId);
        const bossLevel = caveId === 'gua_atap' ? Math.max(1, Math.min(10, Math.floor(Number(body.bossLevel) || party?.raidLevel || 1))) : 1;
        const bossState = getOrInitRaidBoss(personalId, caveId, bossLevel);
        if (!bossState) {
          respondWithState('Bos gua tidak ditemukan.', 404);
          return;
        }
        const dmg = Math.max(1, Math.min(450, Math.floor(Number(body.damage) || 10)));
        if (!bossState.defeated) {
          bossState.hp = Math.max(0, bossState.hp - dmg);
          bossState.updatedAt = Date.now();
        }
        broadcastPartyState();
        respondWithState(`Menyerang ${bossState.bossName} (-${dmg} HP).`);
        return;
      }

      if (action === 'boss:defeat') {
        const caveId = body.caveId === 'gua_atap' ? 'gua_atap' : body.caveId === 'gua_pindul' ? 'gua_pindul' : null;
        if (!caveId) {
          respondWithState('Gua bos tidak valid.', 400);
          return;
        }
        const party = findPartyByPersonalId(personalId);
        const bossLevel = caveId === 'gua_atap' ? Math.max(1, Math.min(10, Math.floor(Number(body.bossLevel) || party?.raidLevel || 1))) : 1;
        const spec = getCaveBossSpec(caveId, bossLevel);
        if (!spec) {
          respondWithState('Spesifikasi bos tidak ditemukan.', 404);
          return;
        }
        const key = resolveRaidBossKey(personalId, caveId, spec.level);
        const existingBoss = raidBosses.get(key);
        const now = Date.now();
        if (existingBoss && existingBoss.defeated && existingBoss.defeatedAt && now - existingBoss.defeatedAt < 18000) {
          respondWithState(`Bos ${spec.name} baru saja dikalahkan; hadiah sudah dicatat!`);
          return;
        }
        raidBosses.set(key, {
          key,
          caveId,
          bossId: spec.id,
          bossName: spec.name,
          bossLevel: spec.level,
          hp: 0,
          maxHp: spec.maxHealth,
          defeated: true,
          defeatedAt: now,
          updatedAt: now,
        });

        const rolledDrops: Array<{ itemId: string; itemName: string; quantity: number }> = [];
        for (const rule of spec.drops) {
          if (Math.random() <= rule.chance) {
            const qty = rule.minQty + Math.floor(Math.random() * (rule.maxQty - rule.minQty + 1));
            if (qty > 0) {
              rolledDrops.push({
                itemId: rule.itemId,
                itemName: ITEMS[rule.itemId]?.name || rule.itemId.replace(/_/g, ' '),
                quantity: qty,
              });
            }
          }
        }

        const recipientIds = party ? party.memberIds : [personalId];
        const coinPerMember = Math.max(30, Math.round(spec.coinsReward / Math.max(1, recipientIds.length)) + (recipientIds.length > 1 ? 25 : 0));

        const savePromises: Array<Promise<unknown>> = [];
        for (const mid of recipientIds) {
          const memberEco = mid === personalId ? economy : economies.get(mid) || (await loadEconomy(mid)) || { coins: 0, inventory: {} };
          memberEco.coins += coinPerMember;
          economies.set(mid, memberEco);
          const mName = findPlayerByPersonalId(mid)?.playerName || party?.members.find((m) => m.personalId === mid)?.playerName || mid;
          savePromises.push(upsertEconomy(mid, mName, memberEco));
        }

        if (!party || party.lootMode === 'auto') {
          // Automatic distribution across party members (or all to solo player)
          const gainedByMember = new Map<string, string[]>();
          let cursor = 0;
          for (const drop of rolledDrops) {
            if (!party || drop.quantity === 1) {
              const receiverId = recipientIds[cursor % recipientIds.length];
              cursor += 1;
              const receiverEco = economies.get(receiverId)!;
              receiverEco.inventory[drop.itemId] = (receiverEco.inventory[drop.itemId] || 0) + drop.quantity;
              const list = gainedByMember.get(receiverId) || [];
              list.push(`${drop.quantity}x ${drop.itemName}`);
              gainedByMember.set(receiverId, list);
            } else {
              // Split multi-quantity drop evenly starting from round-robin cursor
              for (let u = 0; u < drop.quantity; u += 1) {
                const receiverId = recipientIds[(cursor + u) % recipientIds.length];
                const receiverEco = economies.get(receiverId)!;
                receiverEco.inventory[drop.itemId] = (receiverEco.inventory[drop.itemId] || 0) + 1;
                const list = gainedByMember.get(receiverId) || [];
                list.push(`1x ${drop.itemName}`);
                gainedByMember.set(receiverId, list);
              }
              cursor += 1;
            }
          }
          for (const mid of recipientIds) {
            const memberEco = economies.get(mid)!;
            const mName = findPlayerByPersonalId(mid)?.playerName || party?.members.find((m) => m.personalId === mid)?.playerName || mid;
            savePromises.push(upsertEconomy(mid, mName, memberEco));
          }
          await Promise.all(savePromises);
          for (const mid of recipientIds) {
            sendEconomyStateToPersonalId(mid);
            const itemsSummary = (gainedByMember.get(mid) || []).join(', ');
            if (mid !== personalId) {
              deliverRealtimeNotice(
                mid,
                `Bos ${spec.name} kalah! +${coinPerMember} koin${itemsSummary ? ` & drop otomatis: ${itemsSummary}` : ''}.`,
              );
            }
          }
          broadcastPartyState();
          broadcastLobbyPositions();
          const ownItemsText = (gainedByMember.get(personalId) || []).join(', ');
          respondWithState(
            `Bos ${spec.name} dikalahkan! +${coinPerMember} koin${ownItemsText ? ` & Drop Otomatis: ${ownItemsText}` : ''}.`,
          );
          return;
        }

        // Party mode: 'approval' -> enqueue drops into pendingLoot for group approval
        for (const drop of rolledDrops) {
          party.pendingLoot.push({
            id: `loot_${crypto.randomBytes(4).toString('hex')}`,
            bossId: spec.id,
            bossName: spec.name,
            bossLevel: spec.level,
            itemId: drop.itemId,
            itemName: drop.itemName,
            quantity: drop.quantity,
            approvals: [personalId],
            createdAt: new Date().toISOString(),
          });
        }
        await Promise.all(savePromises);
        for (const mid of recipientIds) {
          sendEconomyStateToPersonalId(mid);
          if (mid !== personalId) {
            deliverRealtimeNotice(
              mid,
              `Bos ${spec.name} kalah! +${coinPerMember} koin. Buka tab Kelompok untuk menyetujui pembagian ${rolledDrops.length} item drop!`,
            );
          }
        }
        broadcastPartyState();
        broadcastLobbyPositions();
        respondWithState(
          `Bos ${spec.name} kalah! +${coinPerMember} koin. ${rolledDrops.length} drop bos menunggu persetujuan kelompok.`,
        );
        return;
      }

      if (action === 'party:approve_loot') {
        const party = findPartyByPersonalId(personalId);
        if (!party) {
          respondWithState('Kamu tidak berada dalam kelompok.', 400);
          return;
        }
        const lootId = String(body.lootId || '').trim();
        const recipientId = normalizePersonalId(body.recipientId || personalId);
        const lootIndex = party.pendingLoot.findIndex((l) => l.id === lootId);
        if (lootIndex < 0) {
          respondWithState('Item jarahan bos sudah dibagikan atau tidak ditemukan.', 404);
          return;
        }
        if (!party.memberIds.includes(recipientId)) {
          respondWithState('Penerima harus merupakan anggota kelompok.', 400);
          return;
        }
        const loot = party.pendingLoot[lootIndex];
        if (!loot.approvals.includes(personalId)) {
          loot.approvals.push(personalId);
        }
        const requiredApprovals = Math.max(1, Math.ceil(party.memberIds.length / 2));
        const approvedByLeaderOrMajority =
          party.leaderId === personalId || loot.approvals.length >= requiredApprovals;

        if (!approvedByLeaderOrMajority) {
          broadcastPartyState();
          respondWithState(
            `Persetujuanmu tercatat (${loot.approvals.length}/${requiredApprovals}). Menunggu persetujuan anggota atau Ketua.`,
          );
          return;
        }

        party.pendingLoot.splice(lootIndex, 1);
        const receiverEco =
          recipientId === personalId
            ? economy
            : economies.get(recipientId) || (await loadEconomy(recipientId)) || { coins: 0, inventory: {} };
        receiverEco.inventory[loot.itemId] = (receiverEco.inventory[loot.itemId] || 0) + loot.quantity;
        economies.set(recipientId, receiverEco);
        const recipientName =
          findPlayerByPersonalId(recipientId)?.playerName ||
          party.members.find((m) => m.personalId === recipientId)?.playerName ||
          recipientId;
        await upsertEconomy(recipientId, recipientName, receiverEco);
        sendEconomyStateToPersonalId(recipientId);
        for (const mid of party.memberIds) {
          if (mid !== personalId) {
            deliverRealtimeNotice(
              mid,
              `Drop Bos disetujui: ${loot.quantity}x ${loot.itemName} diberikan kepada ${recipientName}!`,
            );
          }
        }
        broadcastPartyState();
        broadcastLobbyPositions();
        respondWithState(`Disetujui! ${loot.quantity}x ${loot.itemName} diserahkan kepada ${recipientName}.`);
        return;
      }

      respondWithState('Aksi ekonomi tidak dikenal.', 400);
    } catch (err) {
      console.error('[World] economy-action failed:', err);
      res.status(500).json({ error: 'Gagal memproses transaksi pemain.' });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ code: 'API_NOT_FOUND', error: 'Endpoint server game tidak ditemukan.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App not built');
      }
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 16 * 1024 });

  // Periodic keepalive ping + stale WebSocket reaper
  const wsKeepaliveTimer = setInterval(() => {
    const now = Date.now();
    const removed = sweepStaleSessions(now);
    for (const plr of players.values()) {
      if (plr.ws && plr.ws.readyState === WebSocket.OPEN) {
        try {
          plr.ws.ping();
        } catch {
          // ignore
        }
      }
    }
    if (removed) {
      broadcastLobbyPositions();
    }
  }, 10000);
  wsKeepaliveTimer.unref();

  wss.on('connection', (ws) => {
    const socketId = `plr_${crypto.randomBytes(4).toString('hex')}`;
    let currentPlayer: OnlinePlayer | null = null;
    let msgWindowStart = Date.now();
    let msgWindowCount = 0;
    let lastChatAt = 0;

    ws.on('pong', () => {
      const now = Date.now();
      if (currentPlayer) {
        currentPlayer.lastSeen = now;
        const sess = activeSessions.get(currentPlayer.personalId);
        if (sess) sess.lastSeen = now;
      }
    });

    ws.on('message', (raw) => {
      const nowMs = Date.now();
      if (currentPlayer) {
        currentPlayer.lastSeen = nowMs;
        const sess = activeSessions.get(currentPlayer.personalId);
        if (sess) sess.lastSeen = nowMs;
      }
      if (nowMs - msgWindowStart > 1000) {
        msgWindowStart = nowMs;
        msgWindowCount = 0;
      }
      msgWindowCount += 1;
      if (msgWindowCount > 25) {
        return;
      }

      void (async () => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        if (currentPlayer) currentPlayer.lastSeen = Date.now();
        sendWs(ws, { type: 'pong' });
        return;
      }

      if (type === 'lobby:join') {
        const personalId = normalizePersonalId(msg.personalId);
        const playerName = String(msg.playerName || personalId).trim().slice(0, 50);
        const accountSecret = typeof msg.accountSecret === 'string' ? msg.accountSecret.trim() : '';
        const sessionToken = typeof msg.sessionToken === 'string' ? msg.sessionToken.trim() : '';
        if (!personalId || accountSecret.length < 16) {
          sendWs(ws, { type: 'economy:notice', text: 'Sesi akun tidak valid. Muat ulang halaman.' });
          ws.close(1008, 'Missing account secret');
          return;
        }

        const secretHash = hashSecret(accountSecret);
        const tokenHash = sessionToken ? hashSecret(sessionToken) : null;
        const registeredHash = accountSecretHashes.get(personalId);
        if (registeredHash && !timingSafeCompareString(registeredHash, secretHash)) {
          sendWs(ws, {
            type: 'economy:notice',
            text: 'Akun ini milik sesi/perangkat lain. Gunakan ID berbeda atau masuk dengan PIN.',
          });
          ws.close(1008, 'Account ownership mismatch');
          return;
        }
        const existingSess = activeSessions.get(personalId);
        if (existingSess && (!tokenHash || existingSess.tokenHash !== tokenHash)) {
          sendWs(ws, {
            type: 'economy:notice',
            text: `Sesi akun ${personalId} sudah dipindahkan ke perangkat atau tab lain.`,
          });
          ws.close(4001, 'Replaced by another session');
          return;
        }
        if (isAccountCurrentlyActive(personalId, tokenHash)) {
          sendWs(ws, {
            type: 'economy:notice',
            text: `Akun ${personalId} sedang dipakai di perangkat atau tab lain. Tidak bisa masuk bersamaan.`,
          });
          ws.close(1008, 'Account active elsewhere');
          return;
        }
        accountSecretHashes.set(personalId, secretHash);
        if (tokenHash) {
          if (existingSess && existingSess.tokenHash === tokenHash) {
            existingSess.lastSeen = Date.now();
          } else if (!existingSess) {
            activeSessions.set(personalId, {
              personalId,
              tokenHash,
              issuedAt: Date.now(),
              lastSeen: Date.now(),
            });
          }
        }

        // Clean up only stale/HTTP placeholder or same-session previous socket for this owner
        for (const [oldSocketId, existing] of players.entries()) {
          if (existing.personalId === personalId && oldSocketId !== socketId) {
            players.delete(oldSocketId);
            if (existing.ws) {
              try {
                existing.ws.close(1000, 'Replaced by own reconnect');
              } catch {
                // ignore
              }
            }
          }
        }

        if (getZonePlayerCount() >= WORLD_CAPACITY) {
          sendWs(ws, {
            type: 'lobby:zone_full',
            zone: WORLD_ZONE,
            capacity: WORLD_CAPACITY,
            text: 'Dunia Bumi Nusantara sedang penuh. Coba beberapa saat lagi.',
          });
          ws.close(1013, 'Zone capacity reached');
          return;
        }

        const joinWorldMetrics = getCurrentWorldMetrics();
        const spawnX = Number.isFinite(Number(msg.x))
          ? Number(wrapCoord(Number(msg.x), joinWorldMetrics.worldSize).toFixed(2))
          : 0;
        const spawnY = Number.isFinite(Number(msg.y))
          ? Number(wrapCoord(Number(msg.y), joinWorldMetrics.worldSize).toFixed(2))
          : 0;
        const rawHomePos = msg.homePos as { x?: unknown; z?: unknown } | null | undefined;
        const homePos =
          rawHomePos && Number.isFinite(Number(rawHomePos.x)) && Number.isFinite(Number(rawHomePos.z))
            ? {
                x: Number(wrapCoord(Number(rawHomePos.x), joinWorldMetrics.worldSize).toFixed(2)),
                z: Number(wrapCoord(Number(rawHomePos.z), joinWorldMetrics.worldSize).toFixed(2)),
              }
            : null;

        const rawEra = String(msg.era || 'kegelapan').slice(0, 24);
        const rawWeapon = String(msg.equippedWeapon || 'tangan-kosong').slice(0, 32);
        const rawArmor = String(msg.equippedArmor || 'kain-lusuh').slice(0, 32);
        const rawAccessory = String(msg.equippedAccessory || 'tanpa-asesoris').slice(0, 32);
        const rawTool = String(msg.equippedTool || 'tangan').slice(0, 32);
        const rawVehicle = msg.activeVehicle ? String(msg.activeVehicle).slice(0, 32) : null;
        const rawCaveId = typeof msg.activeCaveId === 'string' ? msg.activeCaveId.slice(0, 24) : null;

        currentPlayer = {
          socketId,
          personalId,
          playerName: playerName || personalId,
          x: spawnX,
          y: spawnY,
          status: 'idle',
          wins: Math.max(0, Math.min(99999, Math.floor(Number(msg.wins) || 0))),
          matches: Math.max(0, Math.min(99999, Math.floor(Number(msg.matches) || 0))),
          era: VALID_ERA_SET.has(rawEra) ? rawEra : 'kegelapan',
          level: Math.max(1, Math.min(999, Math.floor(Number(msg.level) || 1))),
          equippedWeapon: VALID_WEAPON_SET.has(rawWeapon) ? rawWeapon : 'tangan-kosong',
          equippedArmor: VALID_ARMOR_SET.has(rawArmor) ? rawArmor : 'kain-lusuh',
          equippedAccessory: VALID_ACCESSORY_SET.has(rawAccessory) ? rawAccessory : 'tanpa-asesoris',
          equippedTool: VALID_TOOL_SET.has(rawTool) ? rawTool : 'tangan',
          activeVehicle: rawVehicle && VALID_VEHICLE_SET.has(rawVehicle) ? rawVehicle : null,
          activeCaveId: rawCaveId && VALID_CAVE_SET.has(rawCaveId) ? rawCaveId : null,
          homeTier: Math.max(0, Math.min(5, Math.floor(Number(msg.homeTier) || 0))),
          homePos,
          torchLit: Boolean(msg.torchLit),
          resourceScore: Math.max(0, Math.min(10000000, Math.floor(Number(msg.resourceScore) || 0))),
          roomId: null,
          lastSeen: Date.now(),
          sessionTokenHash: tokenHash || undefined,
          ws,
        };
        players.set(socketId, currentPlayer);

        // Server-authoritative economy: NEVER trust unverified client-claimed coins on join.
        const storedEconomy = economies.get(personalId) || (await loadEconomy(personalId));
        const initialInventory = sanitizeInventory(msg.inventory);
        const cappedInitialInventory = Object.fromEntries(
          Object.entries(initialInventory).map(([k, v]) => [k, Math.min(40, v)]),
        );
        let economy: EconomyState;
        if (storedEconomy) {
          economy = storedEconomy;
        } else {
          const verifiedRestore = tryRestoreVerifiedEconomy(personalId, msg.economyRestore);
          if (verifiedRestore) {
            claimedMilestones.set(personalId, new Set(verifiedRestore.claimedMilestones));
          }
          economy = {
            coins: verifiedRestore ? verifiedRestore.coins : 0,
            inventory: cappedInitialInventory,
          };
        }
        economies.set(personalId, economy);
        await upsertEconomy(personalId, playerName, economy);
        sendWs(ws, { type: 'lobby:welcome', socketId });
        sendWs(ws, {
          type: 'lobby:zone',
          zone: WORLD_ZONE,
          capacity: WORLD_CAPACITY,
          current: getZonePlayerCount(),
          worldMetrics: getCurrentWorldMetrics(),
        });
        sendEconomyState(currentPlayer);
        const storedParcels = parcels.get(personalId) || (await loadPendingParcels(personalId));
        parcels.set(personalId, storedParcels);
        for (const parcel of storedParcels) {
          sendWs(ws, { type: 'post:mail', parcel });
        }
        const incomingOffers = Array.from(tradeOffers.values()).filter(
          (offer) => offer.toPersonalId === personalId,
        );
        const outgoingOffers = Array.from(tradeOffers.values()).filter(
          (offer) => offer.fromPersonalId === personalId,
        );
        sendWs(ws, {
          type: 'trade:offers_sync',
          incoming: incomingOffers,
          outgoing: outgoingOffers,
        });
        for (const noticeText of drainHttpNotices(personalId)) {
          sendWs(ws, { type: 'economy:notice', text: noticeText });
        }
        const allParties = serializeAllParties();
        const myParty = allParties.find((pt) => pt.memberIds.includes(personalId)) || null;
        sendWs(ws, {
          type: 'lobby:state',
          players: serializePlayers(),
          chatHistory: chatHistory.slice(-40),
          marketListings: serializeMarket(),
          fishExhibits: serializeFishExhibits(),
          fishAuctions: serializeFishAuctions(),
          party: myParty,
          allParties,
          raidBoss: getActiveRaidBossForPlayer(personalId),
          worldMetrics: getCurrentWorldMetrics(),
          quickMatchWaiting: Boolean(quickMatchWaiterId && players.has(quickMatchWaiterId)),
        });
        broadcastLobbyPositions();
        return;
      }

      if (!currentPlayer) return;

      if (type === 'world:sync_request') {
        sendEconomyStateToPersonalId(currentPlayer.personalId);
        sendTradeOffersSyncToPersonalId(currentPlayer.personalId);
        const storedParcels =
          parcels.get(currentPlayer.personalId) ||
          (databaseEnabled ? await loadPendingParcels(currentPlayer.personalId) : []);
        parcels.set(currentPlayer.personalId, storedParcels);
        sendWs(ws, { type: 'parcels:sync', parcels: storedParcels });
        sendWs(ws, {
          type: 'lobby:positions',
          players: serializePlayers(),
          worldMetrics: getCurrentWorldMetrics(),
        });
        sendWs(ws, { type: 'market:state', listings: serializeMarket() });
        sendWs(ws, {
          type: 'gallery:state',
          exhibits: serializeFishExhibits(),
          auctions: serializeFishAuctions(),
        });
        const allParties = serializeAllParties();
        sendWs(ws, {
          type: 'party:state',
          party: allParties.find((pt) => pt.memberIds.includes(currentPlayer!.personalId)) || null,
          allParties,
          raidBoss: getActiveRaidBossForPlayer(currentPlayer.personalId),
        });
        for (const noticeText of drainHttpNotices(currentPlayer.personalId)) {
          sendWs(ws, { type: 'economy:notice', text: noticeText });
        }
        return;
      }

      if (type === 'lobby:move') {
        if (currentPlayer.status !== 'idle') return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const worldSize = getCurrentWorldMetrics().worldSize;
        currentPlayer.x = Number(wrapCoord(x, worldSize).toFixed(2));
        currentPlayer.y = Number(wrapCoord(y, worldSize).toFixed(2));
        broadcastLobbyPositions();
        return;
      }

      if (type === 'player:profile_update') {
        if (typeof msg.era === 'string' && VALID_ERA_SET.has(msg.era)) {
          currentPlayer.era = msg.era;
        }
        if (Number.isFinite(Number(msg.level))) {
          currentPlayer.level = Math.max(1, Math.min(999, Math.floor(Number(msg.level))));
        }
        if (typeof msg.equippedWeapon === 'string' && VALID_WEAPON_SET.has(msg.equippedWeapon)) {
          currentPlayer.equippedWeapon = msg.equippedWeapon;
        }
        if (typeof msg.equippedArmor === 'string' && VALID_ARMOR_SET.has(msg.equippedArmor)) {
          currentPlayer.equippedArmor = msg.equippedArmor;
        }
        if (typeof msg.equippedAccessory === 'string' && VALID_ACCESSORY_SET.has(msg.equippedAccessory)) {
          currentPlayer.equippedAccessory = msg.equippedAccessory;
        }
        if (typeof msg.equippedTool === 'string' && VALID_TOOL_SET.has(msg.equippedTool)) {
          currentPlayer.equippedTool = msg.equippedTool;
        }
        currentPlayer.activeVehicle =
          msg.activeVehicle && VALID_VEHICLE_SET.has(String(msg.activeVehicle))
            ? String(msg.activeVehicle)
            : null;
        currentPlayer.activeCaveId =
          typeof msg.activeCaveId === 'string' && VALID_CAVE_SET.has(msg.activeCaveId)
            ? msg.activeCaveId
            : null;
        if (Number.isFinite(Number(msg.homeTier))) {
          currentPlayer.homeTier = Math.max(0, Math.min(5, Math.floor(Number(msg.homeTier))));
        }
        const rawHomePos = msg.homePos as { x?: unknown; z?: unknown } | null | undefined;
        if (rawHomePos && Number.isFinite(Number(rawHomePos.x)) && Number.isFinite(Number(rawHomePos.z))) {
          const worldSize = getCurrentWorldMetrics().worldSize;
          currentPlayer.homePos = {
            x: Number(wrapCoord(Number(rawHomePos.x), worldSize).toFixed(2)),
            z: Number(wrapCoord(Number(rawHomePos.z), worldSize).toFixed(2)),
          };
        }
        if (typeof msg.torchLit === 'boolean') currentPlayer.torchLit = msg.torchLit;
        if (Number.isFinite(Number(msg.resourceScore))) {
          currentPlayer.resourceScore = Math.max(0, Math.min(10000000, Math.floor(Number(msg.resourceScore))));
        }
        if (msg.profileSnapshot) {
          const acc = await getRegisteredAccount(currentPlayer.personalId);
          if (acc) {
            const prevClaimed = Array.isArray(acc.profileSnapshot?._claimedMilestones)
              ? acc.profileSnapshot._claimedMilestones
              : Array.from(getClaimedMilestoneSet(currentPlayer.personalId));
            acc.profileSnapshot = {
              ...sanitizeProfileSnapshot(msg.profileSnapshot),
              _claimedMilestones: prevClaimed,
            };
            acc.updatedAt = new Date().toISOString();
            await upsertAccount(acc);
          }
        }
        broadcastLobbyPositions();
        return;
      }

      if (type === 'economy:sync') {
        // Coins are strictly server-authoritative and cannot be modified via economy:sync.
        const currentEconomy = economies.get(currentPlayer.personalId);
        if (!currentEconomy) return;
        const changed = applyInventorySync(currentPlayer.personalId, msg.inventory);
        if (changed) {
          broadcastLobbyPositions();
          await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, currentEconomy);
        }
        return;
      }

      if (type === 'economy:mint_coins') {
        const currentEconomy = economies.get(currentPlayer.personalId);
        if (!currentEconomy) return;
        if ((currentEconomy.inventory.bijih_emas || 0) < 1 || (currentEconomy.inventory.batu_bara || 0) < 1) {
          sendEconomyNotice(currentPlayer, 'Butuh 1 Bijih Emas dan 1 Batu Bara untuk mencetak koin.');
          return;
        }
        currentEconomy.inventory.bijih_emas -= 1;
        if (currentEconomy.inventory.bijih_emas <= 0) delete currentEconomy.inventory.bijih_emas;
        currentEconomy.inventory.batu_bara -= 1;
        if (currentEconomy.inventory.batu_bara <= 0) delete currentEconomy.inventory.batu_bara;
        currentEconomy.coins += 120;
        sendEconomyState(currentPlayer);
        await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, currentEconomy);
        return;
      }

      if (type === 'economy:exchange_coins') {
        if (msg.inventory) {
          applyInventorySync(currentPlayer.personalId, msg.inventory);
        }
        const offerId = String(msg.offerId || '').trim();
        const offer = COIN_EXCHANGE_MAP[offerId];
        const currentEconomy = economies.get(currentPlayer.personalId);
        if (!offer || !currentEconomy) {
          sendEconomyNotice(currentPlayer, 'Paket penukaran koin tidak ditemukan.');
          return;
        }
        for (const [mat, qty] of Object.entries(offer.requirements)) {
          if ((currentEconomy.inventory[mat] || 0) < qty) {
            sendEconomyNotice(currentPlayer, `Bahan kurang: butuh ${qty}x ${mat.replace(/_/g, ' ')}.`);
            return;
          }
        }
        for (const [mat, qty] of Object.entries(offer.requirements)) {
          currentEconomy.inventory[mat] -= qty;
          if (currentEconomy.inventory[mat] <= 0) delete currentEconomy.inventory[mat];
        }
        currentEconomy.coins += offer.coins;
        sendEconomyState(currentPlayer);
        broadcastLobbyPositions();
        sendEconomyNotice(currentPlayer, `+${offer.coins} Koin Nusantara dari ${offer.label}!`);
        await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, currentEconomy);
        return;
      }

      if (type === 'economy:claim_milestone') {
        const milestoneId = String(msg.milestoneId || '').trim();
        const spec = COIN_MILESTONE_MAP[milestoneId];
        const currentEconomy = economies.get(currentPlayer.personalId);
        if (!spec || !currentEconomy) {
          sendEconomyNotice(currentPlayer, 'Beasiswa pencapaian tidak ditemukan.');
          return;
        }
        const claimed = getClaimedMilestoneSet(currentPlayer.personalId);
        if (claimed.has(milestoneId)) {
          sendEconomyNotice(currentPlayer, 'Beasiswa pencapaian ini sudah pernah diklaim.');
          return;
        }
        const acc = await getRegisteredAccount(currentPlayer.personalId);
        const currentLevel = Math.max(currentPlayer.level || 1, Number(acc?.profileSnapshot?.level) || 1);
        const unlockedTechs = Array.isArray(acc?.profileSnapshot?.unlockedTechs)
          ? (acc.profileSnapshot.unlockedTechs as string[])
          : [];
        if (spec.minLevel && currentLevel < spec.minLevel) {
          sendEconomyNotice(currentPlayer, `Capai Level ${spec.minLevel} terlebih dahulu untuk klaim beasiswa ini.`);
          return;
        }
        if (spec.requiredTech && !unlockedTechs.includes(spec.requiredTech)) {
          sendEconomyNotice(currentPlayer, `Kuasai teknologi "${spec.requiredTech}" di tab Peradaban terlebih dahulu.`);
          return;
        }
        await markMilestoneClaimed(currentPlayer.personalId, milestoneId);
        currentEconomy.coins += spec.coins;
        sendEconomyState(currentPlayer);
        broadcastLobbyPositions();
        sendEconomyNotice(currentPlayer, `+${spec.coins} Koin dari ${spec.title}!`);
        await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, currentEconomy);
        return;
      }

      if (type === 'economy:spend_tech') {
        const techId = String(msg.techId || '').slice(0, 32);
        const tech = TECHNOLOGIES.find((t) => t.id === techId);
        const currentEconomy = economies.get(currentPlayer.personalId);
        if (!tech || !currentEconomy) return;
        if (currentEconomy.coins < tech.cost) {
          sendEconomyNotice(currentPlayer, `Koin tidak cukup untuk riset ${tech.name}.`);
          sendEconomyState(currentPlayer);
          return;
        }
        currentEconomy.coins -= tech.cost;
        sendEconomyState(currentPlayer);
        await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, currentEconomy);
        return;
      }

      if (type === 'chat:send') {
        if (Date.now() - lastChatAt < 400) return;
        lastChatAt = Date.now();
        const rawText = String(msg.text || '').trim().slice(0, 160);
        const rawChannel = String(msg.channel || 'dunia');
        const channel: 'dunia' | 'bursa' | 'area' =
          rawChannel === 'bursa' ? 'bursa' : rawChannel === 'area' ? 'area' : 'dunia';
        if (!rawText) return;
        const mod = moderateChatMessage(rawText);
        if (mod.keputusan === 'BLOKIR' || !mod.allowed) {
          sendEconomyNotice(
            currentPlayer,
            mod.alasan_singkat || 'Mohon gunakan bahasa yang sopan dan ramah anak di obrolan dunia.',
          );
          return;
        }
        if (mod.keputusan === 'SENSOR') {
          sendEconomyNotice(currentPlayer, mod.alasan_singkat);
        }
        const chatMsg: PlazaChatMessage = {
          id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          senderId: currentPlayer.personalId,
          senderName: currentPlayer.playerName,
          senderEra: currentPlayer.era,
          channel,
          text: mod.pesan_bersih,
          timestamp: new Date().toISOString(),
        };
        chatHistory.push(chatMsg);
        if (chatHistory.length > 60) chatHistory.shift();
        await saveChatMessage(chatMsg);
        const worldSize = getCurrentWorldMetrics().worldSize;
        for (const p of players.values()) {
          if (channel === 'area') {
            const dist = wrappedDistance(p.x, p.y, currentPlayer.x, currentPlayer.y, worldSize);
            if (dist > 28) continue;
          }
          sendWs(p.ws, { type: 'chat:message', message: chatMsg });
        }
        return;
      }

      if (type === 'market:list') {
        const item = String(msg.item || '').trim().toLowerCase().slice(0, 32);
        const quantity = Math.floor(Number(msg.quantity));
        const pricePerUnit = Math.floor(Number(msg.pricePerUnit));
        const sellerEconomy = economies.get(currentPlayer.personalId);
        if (!sellerEconomy || !/^[a-z0-9_-]+$/.test(item) || !Number.isFinite(quantity) || quantity < 1 || !Number.isFinite(pricePerUnit) || pricePerUnit < 1 || pricePerUnit > 1000000000) {
          sendEconomyNotice(currentPlayer, 'Data penawaran bursa tidak valid.');
          return;
        }
        if ((sellerEconomy.inventory[item] || 0) < quantity) {
          sendEconomyNotice(currentPlayer, 'Stok di inventaris tidak cukup untuk dijual di bursa.');
          return;
        }
        sellerEconomy.inventory[item] -= quantity;
        if (sellerEconomy.inventory[item] <= 0) delete sellerEconomy.inventory[item];
        const listing: MarketListing = {
          id: `mkt_${crypto.randomBytes(5).toString('hex')}`,
          sellerId: currentPlayer.personalId,
          sellerName: currentPlayer.playerName,
          sellerEra: currentPlayer.era,
          item,
          quantity,
          pricePerUnit,
          createdAt: new Date().toISOString(),
        };
        marketListings.set(listing.id, listing);
        saveDiskMarketListings(Array.from(marketListings.values()));
        sendEconomyState(currentPlayer);
        await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, sellerEconomy);
        broadcastMarketState();
        sendEconomyNotice(currentPlayer, `Terdaftar di Bursa Pemain: ${quantity}x ${item} (@${pricePerUnit} koin).`);
        return;
      }

      if (type === 'market:buy') {
        const listingId = String(msg.listingId || '');
        const buyQty = Math.floor(Number(msg.quantity) || 1);
        const listing = marketListings.get(listingId);
        const buyerEconomy = economies.get(currentPlayer.personalId);
        if (!listing || !buyerEconomy) {
          sendEconomyNotice(currentPlayer, 'Barang di bursa sudah terjual atau tidak ditemukan.');
          return;
        }
        if (listing.sellerId === currentPlayer.personalId) {
          sendEconomyNotice(currentPlayer, 'Gunakan Batal Jual untuk menarik barang milikmu sendiri.');
          return;
        }
        const actualQty = Math.min(listing.quantity, Math.max(1, buyQty));
        const totalCost = actualQty * listing.pricePerUnit;
        if (buyerEconomy.coins < totalCost) {
          sendEconomyNotice(
            currentPlayer,
            `Koin tidak cukup (butuh ${totalCost} koin). Tukar hasil panen/mancing atau klaim Beasiswa Level di Sumber Koin!`,
          );
          return;
        }
        buyerEconomy.coins -= totalCost;
        buyerEconomy.inventory[listing.item] = (buyerEconomy.inventory[listing.item] || 0) + actualQty;
        listing.quantity -= actualQty;
        if (listing.quantity <= 0) {
          marketListings.delete(listingId);
        }
        saveDiskMarketListings(Array.from(marketListings.values()));
        sendEconomyState(currentPlayer);
        const sellerEconomy =
          economies.get(listing.sellerId) ||
          (await loadEconomy(listing.sellerId)) || { coins: 0, inventory: {} };
        sellerEconomy.coins += totalCost;
        economies.set(listing.sellerId, sellerEconomy);
        sendEconomyStateToPersonalId(listing.sellerId);
        deliverRealtimeNotice(listing.sellerId, `${currentPlayer.playerName} membeli ${actualQty}x ${listing.item} (+${totalCost} koin)!`);
        broadcastMarketState();
        broadcastLobbyPositions();
        sendEconomyNotice(currentPlayer, `Berhasil membeli ${actualQty}x ${listing.item} dari ${listing.sellerName}.`);
        await Promise.all([
          upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, buyerEconomy),
          upsertEconomy(listing.sellerId, listing.sellerName, sellerEconomy),
        ]);
        return;
      }

      if (type === 'market:cancel') {
        const listingId = String(msg.listingId || '');
        const listing = marketListings.get(listingId);
        const sellerEconomy = economies.get(currentPlayer.personalId);
        if (!listing || listing.sellerId !== currentPlayer.personalId || !sellerEconomy) {
          sendEconomyNotice(currentPlayer, 'Listing tidak ditemukan.');
          return;
        }
        marketListings.delete(listingId);
        saveDiskMarketListings(Array.from(marketListings.values()));
        sellerEconomy.inventory[listing.item] = (sellerEconomy.inventory[listing.item] || 0) + listing.quantity;
        sendEconomyState(currentPlayer);
        await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, sellerEconomy);
        broadcastMarketState();
        sendEconomyNotice(currentPlayer, `Listing ${listing.item} dikembalikan ke inventaris.`);
        return;
      }

      if (type === 'trade:create') {
        if (msg.inventory) {
          applyInventorySync(currentPlayer.personalId, msg.inventory);
        }
        const targetPersonalId = normalizePersonalId(msg.targetPersonalId);
        const item = String(msg.item || '').trim().toLowerCase().slice(0, 32);
        const quantity = Math.floor(Number(msg.quantity));
        const price = Math.floor(Number(msg.price));
        const target = findPlayerByPersonalId(targetPersonalId);
        const targetKnownAcc = target ? null : await getRegisteredAccount(targetPersonalId);
        const targetKnownEco = target || targetKnownAcc ? null : economies.get(targetPersonalId);
        const senderEconomy = economies.get(currentPlayer.personalId);
        if ((!target && !targetKnownAcc && !targetKnownEco) || targetPersonalId === currentPlayer.personalId || !senderEconomy) {
          sendEconomyNotice(currentPlayer, 'ID Pemain tujuan belum ditemukan atau belum masuk dunia.');
          return;
        }
        const resolvedTargetName = target?.playerName || targetKnownAcc?.playerName || targetPersonalId;
        if (!VALID_ITEM_IDS.has(item) || !Number.isFinite(quantity) || quantity < 1 || !Number.isFinite(price) || price < 0 || price > 1000000000) {
          sendEconomyNotice(currentPlayer, 'Penawaran perdagangan tidak valid.');
          return;
        }
        if ((senderEconomy.inventory[item] || 0) < quantity) {
          sendEconomyNotice(currentPlayer, 'Barang yang ditawarkan di tas tidak cukup.');
          return;
        }
        const offer: TradeOffer = {
          id: `trade_${crypto.randomBytes(5).toString('hex')}`,
          fromSocketId: socketId,
          fromPersonalId: currentPlayer.personalId,
          fromName: currentPlayer.playerName,
          toPersonalId: targetPersonalId,
          toName: resolvedTargetName,
          item,
          quantity,
          price,
          createdAt: new Date().toISOString(),
        };
        tradeOffers.set(offer.id, offer);
        sendWsToPersonalId(targetPersonalId, { type: 'trade:offer', offer });
        sendTradeOffersSyncToPersonalId(targetPersonalId);
        deliverRealtimeNotice(targetPersonalId, `${currentPlayer.playerName} mengajak berdagang: ${quantity}x ${item} (${price} koin).`);
        sendWs(currentPlayer.ws, { type: 'trade:outgoing', offer });
        sendTradeOffersSyncToPersonalId(currentPlayer.personalId);
        broadcastLobbyPositions();
        sendEconomyNotice(currentPlayer, `Tawaran dikirim ke ${resolvedTargetName}. Menunggu diterima/ditolak.`);
        return;
      }

      if (type === 'trade:accept') {
        const offerId = String(msg.offerId || '');
        const offer = tradeOffers.get(offerId);
        if (!offer || offer.toPersonalId !== currentPlayer.personalId) {
          sendEconomyNotice(currentPlayer, 'Penawaran perdagangan tidak ditemukan.');
          return;
        }
        const sellerEconomy = economies.get(offer.fromPersonalId) || (await loadEconomy(offer.fromPersonalId));
        const buyerEconomy = economies.get(currentPlayer.personalId);
        if (!sellerEconomy || !buyerEconomy) {
          tradeOffers.delete(offerId);
          sendTradeOffersSyncToPersonalId(currentPlayer.personalId);
          sendTradeOffersSyncToPersonalId(offer.fromPersonalId);
          sendEconomyNotice(currentPlayer, 'Data penjual sudah tidak tersedia.');
          return;
        }
        if ((sellerEconomy.inventory[offer.item] || 0) < offer.quantity) {
          tradeOffers.delete(offerId);
          sendTradeOffersSyncToPersonalId(currentPlayer.personalId);
          sendTradeOffersSyncToPersonalId(offer.fromPersonalId);
          sendEconomyNotice(currentPlayer, 'Stok barang penjual tidak lagi mencukupi.');
          return;
        }
        if (buyerEconomy.coins < offer.price) {
          sendEconomyNotice(
            currentPlayer,
            `Koinmu belum cukup (butuh ${offer.price} koin). Buka Bursa Pemain -> Sumber Koin untuk tukar hasil survival atau klaim Beasiswa Level!`,
          );
          return;
        }
        sellerEconomy.inventory[offer.item] -= offer.quantity;
        if (sellerEconomy.inventory[offer.item] <= 0) {
          delete sellerEconomy.inventory[offer.item];
        }
        sellerEconomy.coins += offer.price;
        buyerEconomy.coins -= offer.price;
        buyerEconomy.inventory[offer.item] = (buyerEconomy.inventory[offer.item] || 0) + offer.quantity;
        economies.set(offer.fromPersonalId, sellerEconomy);
        economies.set(currentPlayer.personalId, buyerEconomy);
        tradeOffers.delete(offerId);

        const sellerSummary = `${currentPlayer.playerName} MENERIMA perdagangan ${offer.quantity}x ${offer.item} (+${offer.price} koin).`;
        const buyerSummary = `Perdagangan berhasil: +${offer.quantity} ${offer.item} dari ${offer.fromName}.`;

        sendEconomyStateToPersonalId(offer.fromPersonalId);
        sendWsToPersonalId(offer.fromPersonalId, { type: 'trade:resolved', offerId, status: 'accepted', summary: sellerSummary });
        sendTradeOffersSyncToPersonalId(offer.fromPersonalId);
        deliverRealtimeNotice(offer.fromPersonalId, sellerSummary);

        sendEconomyState(currentPlayer);
        sendWs(currentPlayer.ws, { type: 'trade:resolved', offerId, status: 'accepted', summary: buyerSummary });
        sendTradeOffersSyncToPersonalId(currentPlayer.personalId);
        sendEconomyNotice(currentPlayer, buyerSummary);
        broadcastLobbyPositions();

        await Promise.all([
          upsertEconomy(offer.fromPersonalId, offer.fromName, sellerEconomy),
          upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, buyerEconomy),
        ]);
        return;
      }

      if (type === 'trade:decline') {
        const offerId = String(msg.offerId || '');
        const offer = tradeOffers.get(offerId);
        if (offer && offer.toPersonalId === currentPlayer.personalId) {
          tradeOffers.delete(offerId);
          const buyerSummary = `Kamu menolak tawaran ${offer.quantity}x ${offer.item} dari ${offer.fromName}.`;
          const sellerSummary = `${currentPlayer.playerName} menolak tawaran ${offer.quantity}x ${offer.item}.`;
          sendWs(currentPlayer.ws, { type: 'trade:resolved', offerId, status: 'declined', summary: buyerSummary });
          sendTradeOffersSyncToPersonalId(currentPlayer.personalId);
          sendEconomyNotice(currentPlayer, buyerSummary);
          sendWsToPersonalId(offer.fromPersonalId, { type: 'trade:resolved', offerId, status: 'declined', summary: sellerSummary });
          sendTradeOffersSyncToPersonalId(offer.fromPersonalId);
          deliverRealtimeNotice(offer.fromPersonalId, sellerSummary);
        }
        return;
      }

      if (type === 'trade:cancel') {
        const offerId = String(msg.offerId || '');
        const offer = tradeOffers.get(offerId);
        if (offer && offer.fromPersonalId === currentPlayer.personalId) {
          tradeOffers.delete(offerId);
          const senderSummary = `Tawaran ${offer.quantity}x ${offer.item} kepada ${offer.toName} dibatalkan.`;
          const targetSummary = `${currentPlayer.playerName} membatalkan tawaran perdagangan.`;
          sendWs(currentPlayer.ws, { type: 'trade:resolved', offerId, status: 'cancelled', summary: senderSummary });
          sendTradeOffersSyncToPersonalId(currentPlayer.personalId);
          sendEconomyNotice(currentPlayer, senderSummary);
          sendWsToPersonalId(offer.toPersonalId, { type: 'trade:resolved', offerId, status: 'cancelled', summary: targetSummary });
          sendTradeOffersSyncToPersonalId(offer.toPersonalId);
          deliverRealtimeNotice(offer.toPersonalId, targetSummary);
        }
        return;
      }

      if (type === 'post:send') {
        if (msg.inventory) {
          applyInventorySync(currentPlayer.personalId, msg.inventory);
        }
        const targetPersonalId = normalizePersonalId(msg.targetPersonalId);
        const item = String(msg.item || '').trim().toLowerCase().slice(0, 32);
        const quantity = Math.floor(Number(msg.quantity));
        const message = String(msg.message || '').trim().slice(0, 140);
        const senderEconomy = economies.get(currentPlayer.personalId);
        if (!targetPersonalId || targetPersonalId === currentPlayer.personalId || !senderEconomy) {
          sendEconomyNotice(currentPlayer, 'Penerima paket tidak valid.');
          return;
        }
        if (!VALID_ITEM_IDS.has(item) || !Number.isFinite(quantity) || quantity < 1) {
          sendEconomyNotice(currentPlayer, 'Paket tidak valid.');
          return;
        }
        if ((senderEconomy.inventory[item] || 0) < quantity) {
          sendEconomyNotice(currentPlayer, 'Barang untuk paket tidak cukup.');
          return;
        }
        senderEconomy.inventory[item] -= quantity;
        if (senderEconomy.inventory[item] <= 0) {
          delete senderEconomy.inventory[item];
        }
        const parcel: Parcel = {
          id: `pkg_${crypto.randomBytes(5).toString('hex')}`,
          fromName: currentPlayer.playerName,
          item,
          quantity,
          message,
          sentAt: new Date().toISOString(),
        };
        const targetParcels = parcels.get(targetPersonalId) || (await loadPendingParcels(targetPersonalId));
        targetParcels.push(parcel);
        parcels.set(targetPersonalId, targetParcels);
        const parcelNotice = `Paket masuk dari ${currentPlayer.playerName}: ${quantity}x ${item}.`;
        sendWsToPersonalId(targetPersonalId, { type: 'post:mail', parcel });
        sendWsToPersonalId(targetPersonalId, { type: 'parcels:sync', parcels: targetParcels });
        deliverRealtimeNotice(targetPersonalId, parcelNotice);
        sendEconomyState(currentPlayer);
        broadcastLobbyPositions();
        sendEconomyNotice(currentPlayer, `Paket ${quantity}x ${item} dikirim kepada ${targetPersonalId}.`);
        await Promise.all([
          createParcel(targetPersonalId, parcel),
          upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, senderEconomy),
        ]);
        return;
      }

      if (type === 'post:claim') {
        const parcelId = String(msg.parcelId || '');
        const targetParcels = parcels.get(currentPlayer.personalId) || [];
        const parcelIndex = targetParcels.findIndex((parcel) => parcel.id === parcelId);
        if (parcelIndex < 0) {
          sendEconomyNotice(currentPlayer, 'Paket tidak ditemukan.');
          return;
        }
        const [inMemoryParcel] = targetParcels.splice(parcelIndex, 1);
        const claimedDbParcel = await claimParcel(currentPlayer.personalId, parcelId);
        const parcel = claimedDbParcel || (!databaseEnabled ? inMemoryParcel : null);
        if (!parcel) {
          sendEconomyNotice(currentPlayer, 'Paket tidak ditemukan.');
          return;
        }
        const economy = economies.get(currentPlayer.personalId);
        if (!economy) return;
        economy.inventory[parcel.item] = (economy.inventory[parcel.item] || 0) + parcel.quantity;
        parcels.set(currentPlayer.personalId, targetParcels);
        const claimSummary = `Paket diterima dari ${parcel.fromName}: +${parcel.quantity} ${parcel.item}.`;
        sendEconomyState(currentPlayer);
        sendWs(currentPlayer.ws, { type: 'post:resolved', parcelId, summary: claimSummary });
        sendWsToPersonalId(currentPlayer.personalId, { type: 'parcels:sync', parcels: targetParcels });
        sendEconomyNotice(currentPlayer, claimSummary);
        broadcastLobbyPositions();
        await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, economy);
        return;
      }

      if (type === 'duel:quick_match') {
        if (currentPlayer.status !== 'idle') return;
        const deck = String(msg.deck || 'all');
        if (quickMatchWaiterId && quickMatchWaiterId !== socketId) {
          const waiter = players.get(quickMatchWaiterId);
          if (waiter && waiter.status === 'idle') {
            quickMatchWaiterId = null;
            createAndStartDuel(waiter, currentPlayer, deck);
            return;
          }
        }
        quickMatchWaiterId = quickMatchWaiterId === socketId ? null : socketId;
        broadcastLobbyState();
        return;
      }

      if (type === 'duel:challenge') {
        const targetId = String(msg.targetSocketId || '');
        const deck = String(msg.deck || 'all');
        if (!targetId || targetId === socketId) return;
        const target = players.get(targetId);
        if (!target || target.status !== 'idle' || currentPlayer.status !== 'idle') {
          sendWs(ws, {
            type: 'lobby:notice',
            text: 'Pemain tujuan sedang bertarung atau tidak tersedia.',
          });
          return;
        }
        const challengeId = `chg_${crypto.randomBytes(4).toString('hex')}`;
        pendingChallenges.set(challengeId, {
          challengeId,
          fromSocketId: socketId,
          toSocketId: targetId,
          deck,
          createdAt: Date.now(),
        });
        sendWs(target.ws, {
          type: 'duel:invited',
          challengeId,
          fromSocketId: socketId,
          fromPersonalId: currentPlayer.personalId,
          fromName: currentPlayer.playerName,
          deck,
        });
        sendWs(ws, {
          type: 'lobby:notice',
          text: `Tantangan duel dikirim ke ${target.playerName} (${target.personalId}).`,
        });
        return;
      }

      if (type === 'duel:accept') {
        const challengeId = String(msg.challengeId || '');
        const chg = pendingChallenges.get(challengeId);
        if (!chg || chg.toSocketId !== socketId) return;
        pendingChallenges.delete(challengeId);

        const challenger = players.get(chg.fromSocketId);
        if (!challenger || challenger.status !== 'idle' || currentPlayer.status !== 'idle') {
          sendWs(ws, { type: 'lobby:notice', text: 'Penantang sudah tidak tersedia.' });
          return;
        }
        createAndStartDuel(challenger, currentPlayer, chg.deck);
        return;
      }

      if (type === 'duel:decline') {
        const challengeId = String(msg.challengeId || '');
        const chg = pendingChallenges.get(challengeId);
        if (!chg || chg.toSocketId !== socketId) return;
        pendingChallenges.delete(challengeId);
        const challenger = players.get(chg.fromSocketId);
        sendWs(challenger?.ws, {
          type: 'lobby:notice',
          text: `${currentPlayer.playerName} menolak tantangan duel.`,
        });
        return;
      }

      if (type === 'duel:answer') {
        const roomId = String(msg.roomId || '');
        const optIdx = Number(msg.optIdx);
        const roundNumber = Number(msg.roundNumber);
        const room = duelRooms.get(roomId);
        if (!room || room.matchEnded || room.isTransitioning) return;
        if (roundNumber !== room.roundNumber) return;
        if (!Number.isInteger(optIdx) || optIdx < 0 || optIdx > 3) return;

        let playerNum: 1 | 2 | null = null;
        if (room.p1SocketId === socketId) playerNum = 1;
        else if (room.p2SocketId === socketId) playerNum = 2;
        if (!playerNum) return;

        room.isTransitioning = true;
        clearRoomTimers(room);

        const q = room.questions[room.qIndex];
        const isCorrect = optIdx === q.correct;
        const attackerName = playerNum === 1 ? `${room.p1Name} (P1)` : `${room.p2Name} (P2)`;
        const victimName = playerNum === 1 ? `${room.p2Name} (P2)` : `${room.p1Name} (P1)`;
        let damage = 0;
        let moveTitle = '';
        let detail = '';

        if (isCorrect) {
          if (playerNum === 1) {
            room.p1Combo += 1;
            room.p2Combo = 0;
          } else {
            room.p2Combo += 1;
            room.p1Combo = 0;
          }
          const newCombo = playerNum === 1 ? room.p1Combo : room.p2Combo;
          const isSuper = newCombo >= 3;
          damage = isSuper ? 28 : newCombo === 2 ? 22 : 18;
          const points = damage * 10 + room.timeLeft * 5;

          if (playerNum === 1) {
            room.p2Hp = Math.max(0, room.p2Hp - damage);
            room.p1Score += points;
          } else {
            room.p1Hp = Math.max(0, room.p1Hp - damage);
            room.p2Score += points;
          }

          moveTitle = isSuper
            ? playerNum === 1
              ? 'SHINKU HADOUKEN!'
              : 'SHORYUREPPA!'
            : playerNum === 1
              ? 'HADOUKEN! P1 HIT'
              : 'SHORYUKEN! P2 HIT';
          detail = `${attackerName} tepat! Combo x${newCombo} → -${damage} HP ke ${victimName}`;
        } else {
          damage = 12;
          if (playerNum === 1) {
            room.p1Combo = 0;
            room.p1Hp = Math.max(0, room.p1Hp - damage);
          } else {
            room.p2Combo = 0;
            room.p2Hp = Math.max(0, room.p2Hp - damage);
          }
          moveTitle = 'GUARD BREAK! MELESET';
          detail = `${attackerName} salah jawab (-${damage} HP). Jawaban: "${q.options[q.correct]}"`;
        }

        const p1 = players.get(room.p1SocketId);
        const p2 = players.get(room.p2SocketId);

        const resultPayload = {
          type: 'duel:round_result',
          roomId: room.roomId,
          roundNumber: room.roundNumber,
          timedOut: false,
          attackerPlayerNum: playerNum,
          attackerName,
          chosenIdx: optIdx,
          correctIdx: q.correct,
          isCorrect,
          damage,
          moveTitle,
          detail,
          rationale: q.rationale,
          p1Hp: room.p1Hp,
          p2Hp: room.p2Hp,
          p1Combo: room.p1Combo,
          p2Combo: room.p2Combo,
          p1Score: room.p1Score,
          p2Score: room.p2Score,
          correctText: q.options[q.correct],
          chosenText: q.options[optIdx],
          prompt: q.prompt,
        };

        sendWs(p1?.ws, resultPayload);
        sendWs(p2?.ws, resultPayload);
        scheduleRoomNextRound(room);
        return;
      }

      if (type === 'duel:leave') {
        if (currentPlayer.roomId) {
          const room = duelRooms.get(currentPlayer.roomId);
          if (room && !room.matchEnded) {
            // Award victory to remaining opponent
            if (room.p1SocketId === socketId) room.p1Hp = 0;
            else room.p2Hp = 0;
            finishDuelRoom(room, `${currentPlayer.playerName} keluar dari arena.`);
          }
        }
      }
      })().catch((error) => {
        console.error('WebSocket message failed:', error);
        if (currentPlayer) {
          sendEconomyNotice(currentPlayer, 'Data server gagal disimpan. Coba lagi.');
        }
      });
    });

    ws.on('close', (code, reasonBuf) => {
      const reason = String(reasonBuf || '');
      if (quickMatchWaiterId === socketId) {
        quickMatchWaiterId = null;
      }
      if (currentPlayer?.roomId) {
        const room = duelRooms.get(currentPlayer.roomId);
        if (room && !room.matchEnded) {
          if (room.p1SocketId === socketId) room.p1Hp = 0;
          else room.p2Hp = 0;
          finishDuelRoom(room, `${currentPlayer.playerName} terputus dari arena.`);
        }
      }
      players.delete(socketId);
      const isSupersedingClose =
        reason === 'Replaced by own reconnect' ||
        reason === 'Superseded by HTTP sync';
      const isIntentionalReplacementOrLogout =
        code === 4001 ||
        code === 1008 ||
        reason === 'Logged out' ||
        reason === 'Page unload' ||
        reason === 'Client unmount' ||
        reason === 'Session conflict' ||
        reason === 'Replaced by account re-login' ||
        isSupersedingClose;
      let shouldBroadcastPositions = false;
      if (currentPlayer) {
        const hasAnotherConnection = Array.from(players.values()).some(
          (p) => p.personalId === currentPlayer?.personalId,
        );
        if (!hasAnotherConnection && !isSupersedingClose) {
          if (!isIntentionalReplacementOrLogout && activeSessions.has(currentPlayer.personalId)) {
            // Preserve player smoothly during brief WS reconnect / tab switches (30s bridge)
            const httpKey = `http_${currentPlayer.personalId}`;
            players.set(httpKey, {
              ...currentPlayer,
              socketId: httpKey,
              roomId: null,
              lastSeen: Date.now() - Math.max(0, HTTP_ACTIVE_TTL_MS - 30000),
              ws: undefined,
            });
          } else {
            const sess = activeSessions.get(currentPlayer.personalId);
            if (!sess || !currentPlayer.sessionTokenHash || sess.tokenHash === currentPlayer.sessionTokenHash) {
              activeSessions.delete(currentPlayer.personalId);
            }
            shouldBroadcastPositions = true;
          }
        }
      }
      if (shouldBroadcastPositions) {
        broadcastLobbyPositions();
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`TechOnline HTTP+WS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
