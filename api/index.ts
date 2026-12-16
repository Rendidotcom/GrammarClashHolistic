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

const VALID_ACCESSORY_SET = new Set<string>([
  'tanpa-asesoris',
  'jimat_giok',
  'kalung_taring',
  'cincin_perak_gua',
  'gelang_vitalitas',
  'perisai_bros_baja',
  'cincin_bara_serang',
  'sabuk_kristal',
  'inti_nusantara',
]);

const VALID_CAVE_SET = new Set<string>([
  'gua_teras',
  'gua_pintu',
  'gua_pawon',
  'gua_pindul',
  'gua_atap',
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
  'perak',
  'berlian',
  'kulit',
  'taring_buas',
  'cakar_gunung',
  'taring_bos_gua',
  'inti_kristal_gua',
  'relik_mesin_kuno',
  'sel_surya_purba',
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
  ...VALID_ACCESSORY_SET,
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
  equippedAccessory: string;
  equippedTool: string;
  activeVehicle: string | null;
  activeCaveId: string | null;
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

interface FishExhibit {
  id: string;
  ownerId: string;
  ownerName: string;
  fishId: string;
  caption: string;
  likes: string[];
  donationsTotal: number;
  donorsCount: number;
  createdAt: string;
}

interface FishAuction {
  id: string;
  sellerId: string;
  sellerName: string;
  fishId: string;
  startingPrice: number;
  highestBid: number;
  highestBidderId: string | null;
  highestBidderName: string | null;
  bidCount: number;
  endsAt: number;
  status: 'open' | 'settled';
  createdAt: string;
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

const TECH_COST_MAP: Record<string, { name: string; cost: number }> = {
  api: { name: 'Pengendalian Api', cost: 0 },
  pertanian: { name: 'Pertanian & Cangkul', cost: 0 },
  metalurgi: { name: 'Metalurgi & Tungku Lebur', cost: 0 },
  'mesin-uap': { name: 'Mesin Uap & Mekanika', cost: 300 },
  listrik: { name: 'Induksi Listrik & Baterai', cost: 680 },
  komputer: { name: 'Semikonduktor & Komputasi', cost: 1400 },
  internet: { name: 'Jaringan Global & Data', cost: 2400 },
  ai: { name: 'Kecerdasan Buatan & Energi Bersih', cost: 4200 },
};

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

      CREATE TABLE IF NOT EXISTS parcels (
        id TEXT PRIMARY KEY,
        recipient_id TEXT NOT NULL,
        from_name TEXT NOT NULL,
        item TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        message TEXT NOT NULL DEFAULT '',
        sent_at TIMESTAMPTZ NOT NULL,
        claimed_at TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS parcels_recipient_pending_idx
        ON parcels (recipient_id, claimed_at);

      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS secret_hash TEXT NOT NULL DEFAULT '';
      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS pin_salt TEXT;
      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS pin_hash TEXT;
      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS profile_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE player_accounts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

      CREATE TABLE IF NOT EXISTS world_kv (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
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

async function loadPendingParcels(recipientId: string): Promise<Parcel[]> {
  if (!pool) return [];
  try {
    const result = await pool.query<{
      id: string;
      from_name: string;
      item: string;
      quantity: number;
      message: string;
      sent_at: Date;
    }>(
      `SELECT id, from_name, item, quantity, message, sent_at FROM parcels WHERE recipient_id = $1 AND claimed_at IS NULL ORDER BY sent_at ASC`,
      [recipientId],
    );
    return result.rows.map((r) => ({
      id: r.id,
      fromName: r.from_name,
      item: r.item,
      quantity: r.quantity,
      message: r.message,
      sentAt: r.sent_at.toISOString(),
    }));
  } catch {
    return [];
  }
}

async function createParcel(recipientId: string, parcel: Parcel): Promise<void> {
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO parcels (id, recipient_id, from_name, item, quantity, message, sent_at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
      [parcel.id, recipientId, parcel.fromName, parcel.item, parcel.quantity, parcel.message, parcel.sentAt],
    );
  } catch {
    // ignore db error
  }
}

async function claimParcel(recipientId: string, parcelId: string): Promise<Parcel | null> {
  if (!pool) return null;
  try {
    const result = await pool.query<{
      id: string;
      from_name: string;
      item: string;
      quantity: number;
      message: string;
      sent_at: Date;
    }>(
      `UPDATE parcels SET claimed_at = NOW() WHERE id = $1 AND recipient_id = $2 AND claimed_at IS NULL RETURNING id, from_name, item, quantity, message, sent_at`,
      [parcelId, recipientId],
    );
    if (result.rows.length === 0) return null;
    const r = result.rows[0];
    return {
      id: r.id,
      fromName: r.from_name,
      item: r.item,
      quantity: r.quantity,
      message: r.message,
      sentAt: r.sent_at.toISOString(),
    };
  } catch {
    return null;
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
const tradeOffers = new Map<string, TradeOffer>();
const marketListings = new Map<string, MarketListing>();
const fishExhibits = new Map<string, FishExhibit>();
const fishAuctions = new Map<string, FishAuction>();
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
const pendingNotices = new Map<string, string[]>();
const claimedMilestones = new Map<string, Set<string>>();
const activeSessionTokens = new Map<string, { tokenHash: string; lastSeen: number }>();
const chatHistory: PlazaChatMessage[] = [];
let peakPopulation = 1;
let claimedAdminCredential: { salt: string; hash: string } | null = null;
let customQuestions: QuestionItem[] = [];
let dbInitPromise: Promise<void> | null = null;

const ACTIVE_TTL_MS = 65000;

async function loadFishExhibitsFromDb(): Promise<FishExhibit[]> {
  if (!pool) return [];
  try {
    const res = await pool.query<{ value: FishExhibit[] }>(
      `SELECT value FROM world_kv WHERE key = 'fish_exhibits'`,
    );
    return Array.isArray(res.rows[0]?.value) ? res.rows[0].value : [];
  } catch {
    return [];
  }
}

async function saveFishExhibitsToDb(items: FishExhibit[]): Promise<void> {
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO world_kv (key, value, updated_at) VALUES ('fish_exhibits', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(items)],
    );
  } catch {
    // fallback in-memory
  }
}

async function loadFishAuctionsFromDb(): Promise<FishAuction[]> {
  if (!pool) return [];
  try {
    const res = await pool.query<{ value: FishAuction[] }>(
      `SELECT value FROM world_kv WHERE key = 'fish_auctions'`,
    );
    return Array.isArray(res.rows[0]?.value) ? res.rows[0].value : [];
  } catch {
    return [];
  }
}

async function saveFishAuctionsToDb(items: FishAuction[]): Promise<void> {
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO world_kv (key, value, updated_at) VALUES ('fish_auctions', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(items)],
    );
  } catch {
    // fallback in-memory
  }
}

function serializePlayersWithEconomy() {
  return Array.from(players.values()).map((p) => {
    const eco = economies.get(p.personalId);
    return {
      ...p,
      coins: eco?.coins ?? 0,
      inventory: eco?.inventory ?? {},
    };
  });
}

function serializeFishExhibits(): FishExhibit[] {
  return Array.from(fishExhibits.values()).sort(
    (a, b) =>
      b.likes.length + b.donationsTotal / 20 - (a.likes.length + a.donationsTotal / 20) ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function serializeFishAuctions(): FishAuction[] {
  return Array.from(fishAuctions.values()).sort((a, b) => a.endsAt - b.endsAt);
}

const SERVERLESS_ITEM_NAMES: Record<string, string> = {
  inti_kristal_gua: 'Inti Kristal Gua',
  taring_bos_gua: 'Taring Raja Gua',
  relik_mesin_kuno: 'Relik Roda Purba',
  sel_surya_purba: 'Sel Foton Purba',
  bijih_emas: 'Bijih Emas Aluvial',
  berlian: 'Berlian Kristal',
  chip: 'Mikrochip Silikon',
};

function getServerlessCaveBossSpec(caveId: 'gua_pindul' | 'gua_atap', requestedBossLevel = 1) {
  if (caveId === 'gua_pindul') {
    return {
      id: 'bos_pindul',
      caveId: 'gua_pindul' as const,
      name: 'Raja Kristal Gua Pindul',
      level: 1,
      maxHealth: 520,
      coinsReward: 160,
      drops: [
        { itemId: 'inti_kristal_gua', minQty: 1, maxQty: 2, chance: 1.0 },
        { itemId: 'taring_bos_gua', minQty: 1, maxQty: 2, chance: 1.0 },
        { itemId: 'relik_mesin_kuno', minQty: 1, maxQty: 1, chance: 0.75 },
        { itemId: 'bijih_emas', minQty: 2, maxQty: 3, chance: 1.0 },
        { itemId: 'berlian', minQty: 1, maxQty: 1, chance: 0.55 },
      ],
    };
  }
  const lvl = Math.max(1, Math.min(10, Math.floor(requestedBossLevel)));
  const drops = [
    { itemId: 'inti_kristal_gua', minQty: 1, maxQty: lvl >= 6 ? 3 : 2, chance: 1.0 },
    { itemId: 'taring_bos_gua', minQty: 1, maxQty: lvl >= 5 ? 3 : 2, chance: 1.0 },
    { itemId: 'relik_mesin_kuno', minQty: 1, maxQty: lvl >= 7 ? 2 : 1, chance: 0.85 },
    { itemId: 'bijih_emas', minQty: 1 + Math.floor(lvl / 3), maxQty: 2 + Math.floor(lvl / 2), chance: 1.0 },
    { itemId: 'berlian', minQty: 1, maxQty: lvl >= 7 ? 2 : 1, chance: 0.45 + lvl * 0.05 },
  ];
  if (lvl >= 3) {
    drops.push({ itemId: 'sel_surya_purba', minQty: 1, maxQty: lvl >= 8 ? 2 : 1, chance: 0.55 + lvl * 0.04 });
  }
  if (lvl >= 5) {
    drops.push({ itemId: 'chip', minQty: 1, maxQty: 1, chance: 0.4 + lvl * 0.04 });
  }
  return {
    id: `bos_atap_lv${lvl}`,
    caveId: 'gua_atap' as const,
    name: `Titan Obsidian Atap Lv.${lvl}`,
    level: lvl,
    maxHealth: Math.round(450 + lvl * 280 + lvl * lvl * 12),
    coinsReward: 110 + lvl * 55,
    drops,
  };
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

function getOrInitRaidBoss(personalId: string, caveId: 'gua_pindul' | 'gua_atap', bossLevel: number): RaidBossState {
  const safeLevel = caveId === 'gua_atap' ? Math.max(1, Math.min(10, Math.floor(bossLevel || 1))) : 1;
  const spec = getServerlessCaveBossSpec(caveId, safeLevel);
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
      const online = players.get(pid);
      const cached = p.members.find((m) => m.personalId === pid);
      return { personalId: pid, playerName: online?.playerName || cached?.playerName || pid };
    }),
  }));
}

function getActiveRaidBossForPlayer(personalId: string): RaidBossState | null {
  const plr = players.get(personalId);
  const caveId = plr?.activeCaveId;
  const party = findPartyByPersonalId(personalId);
  if (caveId === 'gua_pindul') return getOrInitRaidBoss(personalId, 'gua_pindul', 1);
  if (caveId === 'gua_atap') return getOrInitRaidBoss(personalId, 'gua_atap', party?.raidLevel || 1);
  if (party) return getOrInitRaidBoss(personalId, 'gua_atap', party.raidLevel);
  return null;
}

async function ensureReady(): Promise<void> {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await initializeDatabase();
      if (databaseEnabled && chatHistory.length === 0) {
        const stored = await loadChatHistory(40);
        for (const msg of stored) {
          chatHistory.push({ ...msg, text: sanitizeChatDisplay(msg.text) });
        }
      }
      if (databaseEnabled && fishExhibits.size === 0) {
        const storedExh = await loadFishExhibitsFromDb();
        for (const exh of storedExh) fishExhibits.set(exh.id, exh);
      }
      if (databaseEnabled && fishAuctions.size === 0) {
        const storedAuc = await loadFishAuctionsFromDb();
        for (const auc of storedAuc) fishAuctions.set(auc.id, auc);
      }
    })();
  }
  await dbInitPromise;
}

function normalizePersonalId(raw: unknown): string {
  return String(raw || '').trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 30);
}

function pushNotice(personalId: string, text: string): void {
  const list = pendingNotices.get(personalId) || [];
  list.push(text);
  if (list.length > 15) list.shift();
  pendingNotices.set(personalId, list);
}

function drainNotices(personalId: string): string[] {
  const list = pendingNotices.get(personalId) || [];
  pendingNotices.delete(personalId);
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
    .createHmac('sha256', SESSION_SECRET)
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
  const acc = await getAccount(personalId);
  if (acc) {
    acc.profileSnapshot = { ...acc.profileSnapshot, _claimedMilestones: arr };
    acc.updatedAt = new Date().toISOString();
    if (databaseEnabled) {
      await upsertAccount(acc);
    }
  }
  return arr;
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

type VModerationDecision = 'AMAN' | 'SENSOR' | 'BLOKIR';
type VModerationCategory =
  | 'umpatan_berat'
  | 'umpatan_sedang'
  | 'umpatan_ringan'
  | 'sara'
  | 'seksual'
  | 'ancaman'
  | 'link'
  | 'phishing'
  | 'kontak_pribadi';

const V_LEET: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i',
};
const V_WHITELIST = new Set([
  'kasus', 'asumsi', 'asuransi', 'asupan', 'asuhan', 'asuh', 'pantai', 'santai', 'tainted', 'taiwan',
  'peleton', 'pelerai', 'analisis', 'analisa', 'bangsa', 'bangsawan', 'bangun', 'membangun', 'bangunan',
  'sialnya', 'bokeh', 'kunyah', 'cukup', 'mencukupi', 'kecukupan', 'cuka', 'cukur', 'siap', 'siapa',
  'siang', 'rahasia', 'manusia', 'asia', 'indonesia', 'nusantara', 'kontribusi', 'kontrak', 'kontrol',
  'kontak', 'konteks', 'memerlukan', 'diperlukan', 'perlu', 'memerah', 'pemerah', 'pancing', 'memancing',
  'seruling', 'beruang', 'serigala', 'celeng', 'macan', 'kuarsa', 'silika', 'tembaga', 'baterai',
  'obor', 'bambu', 'cangkul', 'beliung', 'kayu', 'batu', 'serat', 'padi', 'ikan', 'kolam', 'telaga',
  'desa', 'hutan', 'gunung', 'surya', 'sembuh', 'api', 'petir', 'damai', 'teratai', 'lentera', 'nautilus', 'belut', 'koi', 'kristal',
]);
const V_SEVERE_SEXUAL = new Set([
  'kontol', 'konthol', 'kontholl', 'momok', 'memek', 'memeq', 'memex', 'ngentot', 'ngentod', 'entot',
  'kentot', 'ngewe', 'ewe', 'pepek', 'peler', 'jembut', 'titit', 'sepong', 'pantek', 'panteq', 'kimak',
  'pukimak', 'puki', 'itil', 'bokep', 'porno', 'porn', 'hentai', 'colmek', 'coli', 'cuki', 'cibai',
  'toket', 'tetek', 'ngaceng', 'sange', 'lonte', 'pelacur', 'jablay', 'perek', 'sundal', 'bispak', 'pecun',
  'whore', 'slut', 'pussy', 'cock', 'dick', 'cunt', 'fuck', 'fucking', 'fucker', 'fucked', 'motherfucker',
]);
const V_SEVERE_ABUSE = new Set([
  'jancok', 'jancuk', 'cuk', 'dancok', 'asu', 'bangsat', 'bangsad', 'bajingan', 'keparat', 'sialan',
  'laknat', 'bedebah', 'asshole', 'bastard', 'bitch', 'bitches', 'shit', 'bullshit', 'murahan', 'kys',
]);
const V_SEVERE_SET = new Set([...V_SEVERE_SEXUAL, ...V_SEVERE_ABUSE]);
const V_SEVERE_SINGLE = new Set(Array.from(V_SEVERE_SET).map((w) => w.replace(/(.)\1+/g, '$1')));
const V_MODERATE_WORDS = new Set([
  'anjing', 'anjyng', 'anjeng', 'ajeng', 'anjir', 'anjrit', 'anjink', 'anying', 'anjg', 'ajg', 'anj',
  'anjim', 'anjay', 'njing', 'njir', 'tai', 'taik', 'tahi', 'brengsek', 'kampret', 'sompret', 'kunyuk',
  'monyet', 'babi', 'bangke', 'bangkai', 'setan', 'iblis', 'mampus', 'modar', 'tolol', 'goblok', 'goblog',
  'bego', 'dungu', 'geblek', 'idiot', 'bloon', 'oon', 'tulul', 'kehed', 'belegug', 'bedegong', 'bacot',
  'bacod', 'congor', 'cocot', 'kntl', 'ktl', 'mmk', 'bgst', 'gblk', 'tlol', 'tll', 'pntk', 'jnck', 'ngntd',
  'sia', 'siah', 'lutung', 'munding', 'bangor', 'bedul', 'sarap',
]);
const V_MODERATE_SINGLE = new Set(Array.from(V_MODERATE_WORDS).map((w) => w.replace(/(.)\1+/g, '$1')));
const V_MILD_WORDS = new Set([
  'sampah', 'beban', 'noob', 'nub', 'cupu', 'lemah', 'mokondo', 'kocak', 'gelo', 'edan', 'gila', 'sinting',
  'stres', 'kampungan', 'norak', 'bocah',
]);
const V_SEVERE_PHRASES: Array<{ phrase: string; category: VModerationCategory }> = [
  { phrase: 'anak anjing', category: 'umpatan_berat' }, { phrase: 'anak haram', category: 'umpatan_berat' },
  { phrase: 'anak setan', category: 'umpatan_berat' }, { phrase: 'anak babi', category: 'umpatan_berat' },
  { phrase: 'ibu lu', category: 'umpatan_berat' }, { phrase: 'ibu lo', category: 'umpatan_berat' },
  { phrase: 'bapak lu', category: 'umpatan_berat' }, { phrase: 'bapak lo', category: 'umpatan_berat' },
  { phrase: 'bapak kau', category: 'umpatan_berat' }, { phrase: 'emak lu', category: 'umpatan_berat' },
  { phrase: 'emak lo', category: 'umpatan_berat' }, { phrase: 'emak kau', category: 'umpatan_berat' },
  { phrase: 'mak lo', category: 'umpatan_berat' }, { phrase: 'mak lu', category: 'umpatan_berat' },
  { phrase: 'ema sia', category: 'umpatan_berat' }, { phrase: 'bapa sia', category: 'umpatan_berat' },
  { phrase: 'uninstall aja', category: 'ancaman' }, { phrase: 'bunuh diri', category: 'ancaman' },
  { phrase: 'mati aja lu', category: 'ancaman' }, { phrase: 'mati aja lo', category: 'ancaman' },
  { phrase: 'mati aja kau', category: 'ancaman' }, { phrase: 'mati aja', category: 'ancaman' },
  { phrase: 'mati sana', category: 'ancaman' }, { phrase: 'kill yourself', category: 'ancaman' },
  { phrase: 'go die', category: 'ancaman' }, { phrase: 'lu beban tim', category: 'ancaman' },
  { phrase: 'lo beban tim', category: 'ancaman' }, { phrase: 'sampah masyarakat', category: 'ancaman' },
  { phrase: 'otak udang', category: 'umpatan_berat' }, { phrase: 'otak kosong', category: 'umpatan_berat' },
  { phrase: 'bocil kematian', category: 'ancaman' }, { phrase: 'gue bunuh lu', category: 'ancaman' },
  { phrase: 'gw bunuh lu', category: 'ancaman' }, { phrase: 'gue bunuh lo', category: 'ancaman' },
  { phrase: 'gue cari rumah lu', category: 'ancaman' }, { phrase: 'gw cari rumah lu', category: 'ancaman' },
  { phrase: 'cari rumah lu', category: 'ancaman' }, { phrase: 'gue doxing lu', category: 'ancaman' },
  { phrase: 'gw doxing lu', category: 'ancaman' }, { phrase: 'doxing lu', category: 'ancaman' },
  { phrase: 'gue hack akun lu', category: 'ancaman' }, { phrase: 'gw hack akun lu', category: 'ancaman' },
  { phrase: 'hack akun lu', category: 'ancaman' }, { phrase: 'dasar kafir', category: 'sara' },
  { phrase: 'kafir lu', category: 'sara' }, { phrase: 'lu kafir', category: 'sara' },
  { phrase: 'dasar cina', category: 'sara' }, { phrase: 'cina lu', category: 'sara' },
  { phrase: 'cina bangsat', category: 'sara' }, { phrase: 'dasar cacat', category: 'sara' },
  { phrase: 'cacat lu', category: 'sara' }, { phrase: 'lu cacat', category: 'sara' },
  { phrase: 'dasar autis', category: 'sara' }, { phrase: 'autis lu', category: 'sara' },
  { phrase: 'lu autis', category: 'sara' }, { phrase: 'dasar bencong', category: 'sara' },
  { phrase: 'bencong lu', category: 'sara' }, { phrase: 'dasar banci', category: 'sara' },
  { phrase: 'banci lu', category: 'sara' }, { phrase: 'bangsat sia', category: 'umpatan_berat' },
];
const V_MODERATE_PHRASES = [
  'tai kucing', 'belegug siah', 'belegug sia', 'anjing sia', 'goblog sia', 'kehed sia', 'gelo siah',
  'edan siah', 'sia mah', 'cicing sia', 'tong loba omong', 'heunteu puguh', 'teuing ah sia',
  'dasar bodoh', 'bodoh lu', 'bodoh lo', 'lu bodoh', 'lo bodoh', 'bodo amat lu', 'maneh bodoh',
  'maneh tolol', 'maneh goblog',
];
const V_MILD_ATTACK_PHRASES = [
  'bacot doang', 'tolol tolol an', 'report aja', 'bocil epep', 'lu bot', 'lo bot', 'dasar bot', 'dasar kids',
];
const V_COMPACT_SEVERE = [
  'fuck', 'ngentot', 'ngentod', 'kontol', 'konthol', 'memek', 'pepek', 'pukimak', 'pantek', 'jancok',
  'jancuk', 'dancok', 'jembut', 'lonte', 'pelacur', 'jablay', 'bangsat', 'bajingan', 'keparat', 'colmek',
  'bunuhdiri', 'killyourself',
];
const V_COMPACT_MODERATE = [
  'anjing', 'anjyng', 'anjeng', 'goblok', 'goblog', 'tolol', 'belegug', 'kampret', 'bacot',
];
const V_LINK_PLATFORMS = [
  'bit.ly', 'tinyurl.com', 'tinyurl', 'cutt.ly', 's.id', 'shorturl', 'rebrand.ly', 't.co', 'goo.gl',
  'ow.ly', 'is.gd', 'linktr.ee', 'tiny.cc', 'discord.gg', 'discord.com/invite', 't.me/', 'telegram.me',
  'wa.me', 'chat.whatsapp.com', 'instagram.com', 'tiktok.com', 'youtube.com', 'youtu.be', 'facebook.com',
  'fb.me', 'twitch.tv', 'trakteer.id', 'saweria.co', 'trakteer', 'saweria',
];
const V_LINK_INVITES = [
  'cek link di bio', 'klik link', 'join grup wa', 'masuk grup wa', 'add wa gue', 'add wa gw', 'add wa aku',
  'dm gue di ig', 'dm gw di ig', 'chat di telegram', 'beli gold murah di', 'jual akun di',
  'top up murah di', 'gratis diamond klik', 'gratis gold klik',
];
const V_PHISHING = [
  'login ulang', 'verifikasi akun', 'akun kamu diblokir klik', 'akun anda diblokir', 'hadiah gratis dari gm',
  'gm minta password', 'kirim password', 'kirim otp', 'kirim kode verifikasi',
];
const V_TLD = 'com|net|org|id|co\\.id|xyz|gg|me|io|ly|link|site|online|shop|store|top|club|info|biz|cc|tk|ml|ga|cf|app|dev|tv|to|co';
const V_SPACED_TLD = 'com|net|org|co\\.id|xyz|gg|info|biz|site|online|shop|store|top|club|app|dev|link|ly|tk|ml|ga|cf';
const V_URL_RE = new RegExp(`(?:https?:\\/\\/|ftp:\\/\\/|hxxps?:\\/\\/|www\\.|[a-z0-9-]{2,}\\.(?:${V_TLD})(?:\\/|$|\\s|[,;!?]))`, 'i');
const V_OBF_DOMAIN_RE = new RegExp(
  `(?:\\b(?:w\\s+w\\s+w|h\\s+t\\s+t\\s+p\\s*s?)\\b|[a-z0-9-]{2,}\\s*(?:\\(\\s*(?:dot|\\.)\\s*\\)|\\[\\s*(?:dot|\\.)\\s*\\]|\\{\\s*(?:dot|\\.)\\s*\\}|d\\s*o\\s*t|d0t|titik)\\s*(?:${V_TLD}|c0m|c\\s+o\\s+m|co\\s+titik\\s+id)\\b|[a-z0-9-]{2,}\\s*[.,;]\\s*(?:${V_SPACED_TLD}|c0m|c\\s+o\\s+m)\\b|\\b(?:dotcom|dot\\s*com|d0t\\s*c0m|titik\\s*com|titik\\s*co\\s*titik\\s*id)\\b)`,
  'i',
);
const V_IP_RE = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?::\d{2,5})?\b/;
const V_PHONE_RE = /(?:\+62|62|08)(?:[\s.\-]?\d){7,13}/;
const V_EMAIL_RE = /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[a-z0-9.-]+\s*(?:\.|dot)\s*[a-z]{2,}/i;

function vNormalizeUnicode(text: string): string {
  const cleaned = text.replace(/[\u200B-\u200D\uFEFF]/g, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  let out = '';
  for (let i = 0; i < cleaned.length; i += 1) {
    const code = cleaned.charCodeAt(i);
    out += code >= 0xff01 && code <= 0xff5e ? String.fromCharCode(code - 0xfee0) : cleaned[i];
  }
  return out;
}

function vApplyLeet(token: string): string {
  let out = '';
  for (let i = 0; i < token.length; i += 1) out += V_LEET[token[i]] ?? token[i];
  return out;
}

function vClassifyWord(rawWord: string): 'severe_sexual' | 'severe_abuse' | 'moderate' | 'mild' | null {
  if (!/[a-z@$!]/.test(rawWord)) return null;
  const leet = vApplyLeet(rawWord.toLowerCase()).replace(/[^a-z]/g, '');
  if (!leet || V_WHITELIST.has(leet)) return null;
  const c2 = leet.replace(/(.)\1{2,}/g, '$1$1');
  const c1 = leet.replace(/(.)\1+/g, '$1');
  if (V_WHITELIST.has(c2) || V_WHITELIST.has(c1)) return null;
  if (V_SEVERE_SEXUAL.has(leet) || V_SEVERE_SEXUAL.has(c2)) return 'severe_sexual';
  if (V_SEVERE_ABUSE.has(leet) || V_SEVERE_ABUSE.has(c2)) return 'severe_abuse';
  if (V_SEVERE_SINGLE.has(c1) && leet.length >= 4) {
    return Array.from(V_SEVERE_SEXUAL).some((w) => w.replace(/(.)\1+/g, '$1') === c1) ? 'severe_sexual' : 'severe_abuse';
  }
  if (V_MODERATE_WORDS.has(leet) || V_MODERATE_WORDS.has(c2) || (leet.length >= 3 && V_MODERATE_SINGLE.has(c1))) {
    return 'moderate';
  }
  for (const root of V_COMPACT_SEVERE) {
    if (leet.includes(root) || c2.includes(root)) {
      return V_SEVERE_SEXUAL.has(root) || root === 'ngentod' || root === 'konthol' ? 'severe_sexual' : 'severe_abuse';
    }
  }
  for (const root of V_COMPACT_MODERATE) {
    if (leet.includes(root) || c2.includes(root)) return 'moderate';
  }
  if (V_MILD_WORDS.has(leet) || V_MILD_WORDS.has(c2)) return 'mild';
  return null;
}

function moderateVercelChat(rawText: string): {
  keputusan: VModerationDecision;
  kategori: VModerationCategory[];
  pesan_bersih: string;
  tingkat_pelanggaran: 0 | 1 | 2 | 3;
  alasan_singkat: string;
  allowed: boolean;
  cleanText: string;
  reason?: string;
} {
  const cleanInput = vNormalizeUnicode(String(rawText || '')).replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!cleanInput) {
    return { keputusan: 'BLOKIR', kategori: [], pesan_bersih: '', tingkat_pelanggaran: 0, alasan_singkat: 'Pesan chat tidak boleh kosong.', allowed: false, cleanText: '', reason: 'Pesan chat tidak boleh kosong.' };
  }
  const lower = cleanInput.toLowerCase();
  const leetLower = vApplyLeet(lower);
  const safetyCats: VModerationCategory[] = [];
  if (V_PHISHING.some((p) => leetLower.includes(p))) safetyCats.push('phishing');
  if (
    V_URL_RE.test(cleanInput) ||
    V_OBF_DOMAIN_RE.test(cleanInput) ||
    V_OBF_DOMAIN_RE.test(leetLower) ||
    V_IP_RE.test(cleanInput) ||
    V_LINK_PLATFORMS.some((d) => lower.includes(d) || leetLower.includes(d)) ||
    V_LINK_INVITES.some((p) => leetLower.includes(p)) ||
    (/\b(garis miring|slash)\b/.test(lower) && /\b(dot|titik|com|id|http|www|gg|ly)\b/.test(leetLower))
  ) {
    safetyCats.push('link');
  }
  if (V_EMAIL_RE.test(cleanInput) || V_PHONE_RE.test(cleanInput)) safetyCats.push('kontak_pribadi');
  if (safetyCats.length > 0) {
    const alasan = safetyCats.includes('phishing')
      ? 'Pesan diblokir karena terindikasi penipuan akun atau phishing.'
      : safetyCats.includes('kontak_pribadi')
        ? 'Demi keamanan pemain, nomor HP atau email pribadi tidak boleh dibagikan di chat umum.'
        : 'Pesan diblokir karena mengandung tautan web atau ajakan keluar dari game.';
    return { keputusan: 'BLOKIR', kategori: safetyCats, pesan_bersih: '', tingkat_pelanggaran: 3, alasan_singkat: alasan, allowed: false, cleanText: '', reason: alasan };
  }

  const normalized = cleanInput
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => (/[a-z@$!]/.test(tok) ? vApplyLeet(tok) : tok).replace(/[^a-z0-9]/g, ' '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const categories = new Set<VModerationCategory>();
  for (const item of V_SEVERE_PHRASES) {
    if (normalized.includes(item.phrase)) {
      categories.add(item.category);
      const alasan = item.category === 'ancaman'
        ? 'Pesan diblokir karena mengandung ancaman, perundungan berat, atau ujaran berbahaya.'
        : item.category === 'sara'
          ? 'Pesan diblokir karena mengandung penghinaan atau diskriminasi SARA.'
          : 'Pesan diblokir karena mengandung umpatan berat atau penghinaan kepada keluarga.';
      return { keputusan: 'BLOKIR', kategori: Array.from(categories), pesan_bersih: '', tingkat_pelanggaran: 3, alasan_singkat: alasan, allowed: false, cleanText: '', reason: alasan };
    }
  }

  const spans: Array<{ start: number; end: number; text: string }> = [];
  const regex = /[^\s.,;:!?()[\]{}"'/<>\\|+_=~`]+/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(cleanInput)) !== null) spans.push({ start: m.index, end: m.index + m[0].length, text: m[0] });

  const censorRanges: Array<{ start: number; end: number }> = [];
  let hasSevere = false;
  let hasModerate = false;
  let hasHostileMild = false;
  let hasPlayfulMild = false;
  const isHostile = /\b(lu|lo|elu|elo|kau|kamu|kalian|dasar|mati|report|beban|sampah|bocil|sia|siah|maneh)\b/.test(normalized);
  const isPlayful = /\b(wkwk+|haha+|hehe+|hihi+|awok+|lol|xixi+|bro|cuy|sob|gue|aku|saya)\b/.test(normalized);

  if (/[\u{1F415}\u{1F436}]/u.test(cleanInput) && isHostile) {
    hasModerate = true;
    categories.add('umpatan_sedang');
  }

  for (const span of spans) {
    const leetClean = vApplyLeet(span.text.toLowerCase()).replace(/[^a-z]/g, '');
    const cls = vClassifyWord(span.text);
    if (cls === 'severe_sexual') {
      hasSevere = true;
      categories.add('umpatan_berat');
      categories.add('seksual');
    } else if (cls === 'severe_abuse') {
      hasSevere = true;
      categories.add('umpatan_berat');
    } else if (cls === 'moderate') {
      if ((leetClean === 'monyet' || leetClean === 'babi') && /\b(hewan|hutan|berburu|belajar|pelajaran|ilmu|gambar|lihat|makan|ekor|celeng|liar|gunung)\b/.test(normalized) && !isHostile) {
        continue;
      }
      hasModerate = true;
      categories.add('umpatan_sedang');
      censorRanges.push({ start: span.start, end: span.end });
    } else if (cls === 'mild') {
      if (leetClean === 'kocak' && !/\b(goblok|tolol|bego|anjing|bangsat|sampah|beban|cupu|noob|bocah)\b/.test(normalized)) continue;
      if ((leetClean === 'gila' || leetClean === 'edan' || leetClean === 'gelo') && /\b(keren|bagus|mantap|indah|hebat|seru|asik|epic|cantik|pemandangan)\b/.test(normalized)) continue;
      if (isHostile && !isPlayful) {
        hasHostileMild = true;
        categories.add('umpatan_ringan');
      } else {
        hasPlayfulMild = true;
        categories.add('umpatan_ringan');
      }
    }
  }

  let shortRun = '';
  let runStartIdx = -1;
  for (let i = 0; i <= spans.length; i += 1) {
    const sp = spans[i];
    const alpha = sp ? vApplyLeet(sp.text.toLowerCase()).replace(/[^a-z]/g, '') : '';
    if (sp && alpha.length > 0 && alpha.length <= 2) {
      if (runStartIdx === -1) runStartIdx = i;
      shortRun += alpha;
    } else {
      if (shortRun.length >= 3) {
        const s2 = shortRun.replace(/(.)\1{2,}/g, '$1$1');
        const s1 = shortRun.replace(/(.)\1+/g, '$1');
        if (V_COMPACT_SEVERE.some((r) => shortRun.includes(r) || s2.includes(r) || s1.includes(r.replace(/(.)\1+/g, '$1'))) || V_SEVERE_SET.has(shortRun) || V_SEVERE_SET.has(s2)) {
          hasSevere = true;
          categories.add('umpatan_berat');
        } else if (V_COMPACT_MODERATE.some((r) => shortRun.includes(r) || s2.includes(r) || s1.includes(r.replace(/(.)\1+/g, '$1'))) || V_MODERATE_WORDS.has(shortRun) || V_MODERATE_WORDS.has(s2)) {
          hasModerate = true;
          categories.add('umpatan_sedang');
          if (spans[runStartIdx] && spans[i - 1]) censorRanges.push({ start: spans[runStartIdx].start, end: spans[i - 1].end });
        }
      }
      shortRun = '';
      runStartIdx = -1;
    }
  }

  for (let i = 0; i < spans.length - 1; i += 1) {
    const wA = vApplyLeet(spans[i].text.toLowerCase()).replace(/[^a-z]/g, '');
    const wB = vApplyLeet(spans[i + 1].text.toLowerCase()).replace(/[^a-z]/g, '');
    if (!wA || !wB || wA.length > 5 || wB.length > 5) continue;
    if (V_WHITELIST.has(wA) && V_WHITELIST.has(wB)) continue;
    const combined = `${wA}${wB}`;
    if (V_SEVERE_SET.has(combined) || V_COMPACT_SEVERE.includes(combined)) {
      hasSevere = true;
      categories.add('umpatan_berat');
    } else if (V_MODERATE_WORDS.has(combined) || V_COMPACT_MODERATE.includes(combined)) {
      hasModerate = true;
      categories.add('umpatan_sedang');
      censorRanges.push({ start: spans[i].start, end: spans[i + 1].end });
    }
  }

  for (const phrase of V_MODERATE_PHRASES) {
    const re = new RegExp(`\\b${phrase.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (re.test(normalized)) {
      hasModerate = true;
      categories.add('umpatan_sedang');
      const rawMatch = cleanInput.match(re);
      if (rawMatch && typeof rawMatch.index === 'number') {
        censorRanges.push({ start: rawMatch.index, end: rawMatch.index + rawMatch[0].length });
      }
    }
  }

  if (V_MILD_ATTACK_PHRASES.some((p) => normalized.includes(p)) && !isPlayful) {
    hasHostileMild = true;
    categories.add('umpatan_ringan');
  }

  if (hasSevere) {
    const reason = 'Pesan diblokir karena mengandung umpatan berat yang melanggar adab dan etika bermain.';
    return { keputusan: 'BLOKIR', kategori: Array.from(categories), pesan_bersih: '', tingkat_pelanggaran: 3, alasan_singkat: reason, allowed: false, cleanText: '', reason };
  }
  if (hasHostileMild && !hasModerate) {
    const reason = 'Pesan diblokir karena bernada menyerang atau merendahkan pemain lain.';
    return { keputusan: 'BLOKIR', kategori: Array.from(categories), pesan_bersih: '', tingkat_pelanggaran: 2, alasan_singkat: reason, allowed: false, cleanText: '', reason };
  }
  if (hasModerate) {
    const sorted = [...censorRanges].sort((a, b) => a.start - b.start);
    const merged: Array<{ start: number; end: number }> = [];
    for (const r of sorted) {
      const last = merged[merged.length - 1];
      if (last && r.start <= last.end + 1) last.end = Math.max(last.end, r.end);
      else merged.push({ ...r });
    }
    let out = '';
    let cur = 0;
    for (const r of merged) {
      out += cleanInput.slice(cur, r.start) + '***';
      cur = r.end;
    }
    out = (out + cleanInput.slice(cur)).replace(/\s+/g, ' ').trim();
    const finalText = out === cleanInput ? '***' : out;
    const reason = 'Sebagian kata kasar pada pesan disensor otomatis menjadi *** demi menjaga kenyamanan bersama.';
    return { keputusan: 'SENSOR', kategori: Array.from(categories), pesan_bersih: finalText, tingkat_pelanggaran: isPlayful ? 1 : 2, alasan_singkat: reason, allowed: true, cleanText: finalText, reason };
  }
  if (hasPlayfulMild) {
    return { keputusan: 'AMAN', kategori: Array.from(categories), pesan_bersih: cleanInput, tingkat_pelanggaran: 1, alasan_singkat: 'Pesan bernada candaan ringan, tetap jaga kesopanan.', allowed: true, cleanText: cleanInput };
  }
  return { keputusan: 'AMAN', kategori: [], pesan_bersih: cleanInput, tingkat_pelanggaran: 0, alasan_singkat: 'Pesan aman, sopan, dan sesuai etika komunitas.', allowed: true, cleanText: cleanInput };
}

function sanitizeChatDisplay(rawText: string): string {
  const mod = moderateVercelChat(rawText);
  return mod.keputusan === 'BLOKIR' ? '[Pesan disaring demi menjaga adab, keamanan & kenyamanan anak]' : mod.pesan_bersih;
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
  if (sess && tokenHash && sess.tokenHash !== tokenHash) {
    return true;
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
  if (typeof obj.equippedAccessory === 'string' && VALID_ACCESSORY_SET.has(obj.equippedAccessory)) out.equippedAccessory = obj.equippedAccessory;
  if (typeof obj.equippedTool === 'string' && VALID_TOOL_SET.has(obj.equippedTool)) out.equippedTool = obj.equippedTool;
  if (Number.isFinite(Number(obj.maxHealth))) out.maxHealth = Math.max(100, Math.min(2000, Math.floor(Number(obj.maxHealth))));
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
  if (Number.isFinite(Number(obj.miningLevel))) {
    out.miningLevel = Math.max(1, Math.min(10, Math.floor(Number(obj.miningLevel))));
  }
  if (Number.isFinite(Number(obj.miningXp))) {
    out.miningXp = Math.max(0, Math.min(100000000, Math.floor(Number(obj.miningXp))));
  }
  if (Array.isArray(obj.discoveredOres)) {
    out.discoveredOres = obj.discoveredOres.filter((o): o is string => typeof o === 'string').slice(0, 40);
  }
  if (Array.isArray(obj.completedStories)) {
    out.completedStories = obj.completedStories.filter((s): s is string => typeof s === 'string').slice(0, 40);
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
    const forceTakeover = Boolean(body.forceTakeover);
    const personalId = normalizePersonalId(body.personalId);
    const rawName = String(body.playerName || '').trim().slice(0, 40);
    const accountSecret = typeof body.accountSecret === 'string' ? body.accountSecret.trim() : '';
    const previousSessionToken = typeof body.previousSessionToken === 'string' ? body.previousSessionToken.trim() : '';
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
    const prevTokenHash = previousSessionToken ? hashSecret(previousSessionToken) : null;
    const existing = await getAccount(personalId);

    if (mode === 'create') {
      if (isAccountActive(personalId)) {
        res.status(409).json({
          code: 'ACCOUNT_ACTIVE',
          canTakeover: false,
          error: `Akun ${personalId} sedang dipakai bermain di perangkat lain.`,
        });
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
      economies.set(personalId, economy);
      const claimedList = Array.from(getClaimedMilestoneSet(personalId));
      res.status(201).json({
        ok: true,
        personalId,
        playerName: created.playerName,
        sessionToken,
        hasPin: Boolean(created.pinHash),
        economy,
        claimedMilestones: claimedList,
        economyProof: signEconomyProof(personalId, economy.coins, claimedList),
        profileSnapshot: created.profileSnapshot,
        worldMetrics: getWorldMetrics(),
      });
      return;
    }

    if (!existing) {
      if (isAccountActive(personalId, previousSessionToken || undefined) && !forceTakeover) {
        res.status(409).json({
          code: 'ACCOUNT_ACTIVE',
          canTakeover: mode !== 'resume',
          error: `Akun ${personalId} sedang dipakai di perangkat atau tab lain.`,
        });
        return;
      }
      if (forceTakeover) {
        players.delete(personalId);
        activeSessionTokens.delete(personalId);
      }
      const pinData = pin.length >= 4 ? createPinHash(pin) : { salt: null, hash: null };
      const verifiedRestore = tryRestoreVerifiedEconomy(personalId, body.economyRestore);
      const restored: RegisteredAccount = {
        personalId,
        playerName: rawName.length >= 2 ? rawName : personalId,
        secretHash,
        pinSalt: pinData.salt,
        pinHash: pinData.hash,
        profileSnapshot: {
          ...sanitizeProfileSnapshot(body.profileSnapshot),
          ...(verifiedRestore ? { _claimedMilestones: verifiedRestore.claimedMilestones } : {}),
        },
        updatedAt: new Date().toISOString(),
      };
      registeredAccounts.set(personalId, restored);
      if (databaseEnabled) await upsertAccount(restored);
      const sessionToken = issueSignedSessionToken(personalId, secretHash);
      let economy = economies.get(personalId) || (await loadEconomy(personalId));
      if (!economy && verifiedRestore) {
        economy = { coins: verifiedRestore.coins, inventory: {} };
        economies.set(personalId, economy);
        claimedMilestones.set(personalId, new Set(verifiedRestore.claimedMilestones));
        if (databaseEnabled) await upsertEconomy(personalId, restored.playerName, economy);
      }
      const claimedList = Array.from(getClaimedMilestoneSet(personalId));
      res.json({
        ok: true,
        restored: true,
        personalId,
        playerName: restored.playerName,
        sessionToken,
        hasPin: Boolean(restored.pinHash),
        economy: economy || null,
        claimedMilestones: claimedList,
        economyProof: economy ? signEconomyProof(personalId, economy.coins, claimedList) : undefined,
        profileSnapshot: restored.profileSnapshot,
        worldMetrics: getWorldMetrics(),
      });
      return;
    }

    const isUnpinnedAccount = !existing.pinHash;
    const secretMatches = existing.secretHash ? timingSafeCompareString(existing.secretHash, secretHash) : false;
    const pinMatches = pin ? verifyPinHash(pin, existing.pinSalt, existing.pinHash) : false;
    if (existing.pinHash && !secretMatches && !pinMatches) {
      res.status(403).json({ code: 'AUTH_FAILED', error: 'PIN Pemulihan salah untuk ID Perintis ini.' });
      return;
    }
    if (mode === 'resume' && !secretMatches && !pinMatches) {
      res.status(409).json({
        code: 'STALE_DEVICE_SESSION',
        canTakeover: isUnpinnedAccount,
        error: `Akun ${personalId} terakhir masuk dari perangkat lain. Klik Masuk atau Ambil Alih Sesi untuk melanjutkan di sini.`,
      });
      return;
    }
    const currentSess = activeSessionTokens.get(personalId);
    const sameTabRefresh = Boolean(
      mode === 'resume' && secretMatches && prevTokenHash && currentSess && currentSess.tokenHash === prevTokenHash,
    );
    const activeElsewhere = isAccountActive(personalId, sameTabRefresh ? previousSessionToken : undefined);
    if (activeElsewhere && !forceTakeover && !sameTabRefresh) {
      res.status(409).json({
        code: 'ACCOUNT_ACTIVE',
        canTakeover: mode !== 'resume' && (secretMatches || pinMatches || isUnpinnedAccount),
        error: `Akun ${personalId} sedang dipakai di perangkat atau tab lain. Tutup sesi lama atau klik Ambil Alih Sesi.`,
      });
      return;
    }
    if ((isUnpinnedAccount && mode !== 'resume') || (!secretMatches && pinMatches)) {
      existing.secretHash = secretHash;
    }
    existing.updatedAt = new Date().toISOString();
    registeredAccounts.set(personalId, existing);
    if (databaseEnabled) await upsertAccount(existing);
    const sessionToken = issueSignedSessionToken(personalId, existing.secretHash || secretHash);
    let economy = economies.get(personalId) || (await loadEconomy(personalId));
    if (!economy) {
      const verifiedRestore = tryRestoreVerifiedEconomy(personalId, body.economyRestore);
      if (verifiedRestore) {
        economy = { coins: verifiedRestore.coins, inventory: {} };
        economies.set(personalId, economy);
        claimedMilestones.set(personalId, new Set(verifiedRestore.claimedMilestones));
        existing.profileSnapshot = {
          ...existing.profileSnapshot,
          _claimedMilestones: verifiedRestore.claimedMilestones,
        };
        if (databaseEnabled) {
          await upsertAccount(existing);
          await upsertEconomy(personalId, existing.playerName, economy);
        }
      }
    }
    const claimedList = Array.from(getClaimedMilestoneSet(personalId));
    res.json({
      ok: true,
      personalId,
      playerName: existing.playerName,
      sessionToken,
      hasPin: Boolean(existing.pinHash),
      economy: economy || null,
      claimedMilestones: claimedList,
      economyProof: economy ? signEconomyProof(personalId, economy.coins, claimedList) : undefined,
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
  const sessionToken = typeof body.sessionToken === 'string' ? body.sessionToken.trim() : '';
  const activeSession = personalId ? activeSessionTokens.get(personalId) : undefined;
  if (
    personalId &&
    activeSession &&
    sessionToken &&
    activeSession.tokenHash === hashSecret(sessionToken)
  ) {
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
    const activeSession = activeSessionTokens.get(personalId);
    if (activeSession && (!sessionToken || activeSession.tokenHash !== hashSecret(sessionToken))) {
      res.status(409).json({ error: 'Sesi akun ini telah dipindahkan ke perangkat atau tab lain.' });
      return;
    }

    const worldMetrics = getWorldMetrics();
    const rawEra = String(body.era || 'kegelapan').slice(0, 24);
    const rawWeapon = String(body.equippedWeapon || 'tangan-kosong').slice(0, 32);
    const rawArmor = String(body.equippedArmor || 'kain-lusuh').slice(0, 32);
    const rawAccessory = String(body.equippedAccessory || 'tanpa-asesoris').slice(0, 32);
    const rawTool = String(body.equippedTool || 'tangan').slice(0, 32);
    const rawVehicle = body.activeVehicle ? String(body.activeVehicle).slice(0, 32) : null;
    const rawCaveId = typeof body.activeCaveId === 'string' ? body.activeCaveId.slice(0, 24) : null;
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
      equippedAccessory: VALID_ACCESSORY_SET.has(rawAccessory) ? rawAccessory : 'tanpa-asesoris',
      equippedTool: VALID_TOOL_SET.has(rawTool) ? rawTool : 'tangan',
      activeVehicle: rawVehicle && VALID_VEHICLE_SET.has(rawVehicle) ? rawVehicle : null,
      activeCaveId: rawCaveId && VALID_CAVE_SET.has(rawCaveId) ? rawCaveId : null,
      homeTier: Math.max(0, Math.min(5, Math.floor(Number(body.homeTier) || 0))),
      homePos,
      torchLit: Boolean(body.torchLit),
      resourceScore: Math.max(0, Math.min(10000000, Math.floor(Number(body.resourceScore) || 0))),
      lastSeen: Date.now(),
    });
    if (sessionToken && activeSession) {
      activeSession.lastSeen = Date.now();
    } else if (sessionToken) {
      activeSessionTokens.set(personalId, { tokenHash: hashSecret(sessionToken), lastSeen: Date.now() });
    }

    const incomingInv = sanitizeInventory(body.inventory);
    const storedEconomy = economies.get(personalId) || (await loadEconomy(personalId));
    const verifiedRestore = !storedEconomy ? tryRestoreVerifiedEconomy(personalId, body.economyRestore) : null;
    if (verifiedRestore) {
      claimedMilestones.set(personalId, new Set(verifiedRestore.claimedMilestones));
    }
    const economy: EconomyState = storedEconomy || {
      coins: verifiedRestore ? verifiedRestore.coins : 0,
      inventory: incomingInv,
    };
    if (storedEconomy && body.inventory && typeof body.inventory === 'object') {
      const nextInventory: Record<string, number> = {};
      for (const itemId of VALID_ITEM_IDS) {
        const prevQty = storedEconomy.inventory[itemId] || 0;
        const nextQty = incomingInv[itemId] || 0;
        if (nextQty <= 0) continue;
        if (nextQty > prevQty) {
          nextInventory[itemId] = prevQty + Math.min(24, nextQty - prevQty);
        } else {
          nextInventory[itemId] = nextQty;
        }
      }
      economy.inventory = nextInventory;
    }
    economies.set(personalId, economy);
    if (databaseEnabled) {
      await upsertEconomy(personalId, playerName || personalId, economy);
    }

    if (body.profileSnapshot) {
      const existingAcc = await getAccount(personalId);
      const prevClaimed = Array.isArray(existingAcc?.profileSnapshot?._claimedMilestones)
        ? existingAcc.profileSnapshot._claimedMilestones
        : Array.from(getClaimedMilestoneSet(personalId));
      const snapshot = {
        ...sanitizeProfileSnapshot(body.profileSnapshot),
        _claimedMilestones: prevClaimed,
      };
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
    const myOffers = Array.from(tradeOffers.values()).filter((o) => o.toPersonalId === personalId);
    const myOutgoing = Array.from(tradeOffers.values()).filter((o) => o.fromPersonalId === personalId);
    let myParcels = parcels.get(personalId);
    if (!myParcels && databaseEnabled) {
      myParcels = await loadPendingParcels(personalId);
      parcels.set(personalId, myParcels);
    }
    const sortedMarket = Array.from(marketListings.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const notices = drainNotices(personalId);
    const claimedList = Array.from(getClaimedMilestoneSet(personalId));

    const allParties = serializeAllParties();
    const myParty = allParties.find((pt) => pt.memberIds.includes(personalId)) || null;

    res.json({
      ok: true,
      players: serializePlayersWithEconomy(),
      chatHistory: chatHistory.slice(-40),
      marketListings: sortedMarket,
      fishExhibits: serializeFishExhibits(),
      fishAuctions: serializeFishAuctions(),
      tradeOffers: myOffers,
      outgoingTradeOffers: myOutgoing,
      parcels: myParcels || [],
      party: myParty,
      allParties,
      raidBoss: getActiveRaidBossForPlayer(personalId),
      notices,
      economy,
      claimedMilestones: claimedList,
      economyProof: signEconomyProof(personalId, economy.coins, claimedList),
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
    if (mod.keputusan === 'BLOKIR' || !mod.allowed) {
      res.status(400).json({
        error: mod.alasan_singkat || 'Mohon gunakan bahasa sopan dan ramah anak.',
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
    if (sessionToken && !verifySignedSessionToken(sessionToken, personalId, secretHash)) {
      res.status(403).json({ error: 'Sesi chat kedaluwarsa. Muat ulang halaman.' });
      return;
    }
    const activeSession = activeSessionTokens.get(personalId);
    if (activeSession && (!sessionToken || activeSession.tokenHash !== hashSecret(sessionToken))) {
      res.status(409).json({ error: 'Sesi akun ini telah dipindahkan ke perangkat atau tab lain.' });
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

    res.json({
      ok: true,
      message: chatMsg,
      moderation: {
        keputusan: mod.keputusan,
        kategori: mod.kategori,
        tingkat_pelanggaran: mod.tingkat_pelanggaran,
        alasan_singkat: mod.alasan_singkat,
      },
    });
  } catch (err) {
    console.error('[Vercel World] chat failed:', err);
    res.status(500).json({ error: 'Gagal mengirim pesan.' });
  }
});

app.post('/api/world/economy-action', async (req, res) => {
  try {
    await ensureReady();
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
    if (sessionToken && !verifySignedSessionToken(sessionToken, personalId, secretHash)) {
      res.status(403).json({ error: 'Token sesi kedaluwarsa. Muat ulang halaman.' });
      return;
    }
    const existingSess = activeSessionTokens.get(personalId);
    const tokenHash = sessionToken ? hashSecret(sessionToken) : null;
    if (existingSess && (!tokenHash || existingSess.tokenHash !== tokenHash)) {
      res.status(409).json({ error: 'Sesi akun sudah digantikan di perangkat atau tab lain.' });
      return;
    }

    const actor = players.get(personalId);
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
      const sortedMarket = Array.from(marketListings.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      const claimedList = Array.from(getClaimedMilestoneSet(personalId));
      const allParties = serializeAllParties();
      const myParty = allParties.find((pt) => pt.memberIds.includes(personalId)) || null;
      res.status(statusCode).json({
        ok: statusCode < 400,
        error: statusCode >= 400 ? notice : undefined,
        notice,
        economy,
        players: serializePlayersWithEconomy(),
        marketListings: sortedMarket,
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
      sweepStalePlayers();
      const target = players.get(targetPersonalId);
      const targetKnownAcc = target ? null : await getAccount(targetPersonalId);
      const targetKnownEco = target || targetKnownAcc ? null : economies.get(targetPersonalId);
      if (!targetPersonalId || targetPersonalId === personalId || (!target && !targetKnownAcc && !targetKnownEco)) {
        respondWithState('ID Pemain tujuan belum ditemukan atau belum masuk dunia.', 400);
        return;
      }
      const resolvedTargetName = target?.playerName || targetKnownAcc?.playerName || targetPersonalId;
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
        fromSocketId: `http_${personalId}`,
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
      pushNotice(targetPersonalId, `${offer.fromName} mengajak berdagang: ${quantity}x ${item} (${price} koin).`);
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
      const seller = players.get(offer.fromPersonalId);
      const sellerEconomy = economies.get(offer.fromPersonalId) || (await loadEconomy(offer.fromPersonalId));
      if (!sellerEconomy) {
        tradeOffers.delete(offerId);
        respondWithState('Data ekonomi penjual tidak tersedia.', 400);
        return;
      }
      if ((sellerEconomy.inventory[offer.item] || 0) < offer.quantity) {
        tradeOffers.delete(offerId);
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
      if (databaseEnabled) {
        await upsertEconomy(offer.fromPersonalId, seller?.playerName || offer.fromName, sellerEconomy);
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
      pushNotice(
        offer.fromPersonalId,
        `${playerName || personalId} MENERIMA perdagangan ${offer.quantity}x ${offer.item} (+${offer.price} koin).`,
      );
      respondWithState(`Perdagangan berhasil: +${offer.quantity} ${offer.item} diterima!`);
      return;
    }

    if (action === 'trade:decline') {
      const offerId = String(body.offerId || '');
      const offer = tradeOffers.get(offerId);
      if (offer && offer.toPersonalId === personalId) {
        tradeOffers.delete(offerId);
        pushNotice(offer.fromPersonalId, `${playerName || personalId} menolak tawaran ${offer.quantity}x ${offer.item}.`);
      }
      respondWithState('Tawaran perdagangan ditolak.');
      return;
    }

    if (action === 'trade:cancel') {
      const offerId = String(body.offerId || '');
      const offer = tradeOffers.get(offerId);
      if (offer && offer.fromPersonalId === personalId) {
        tradeOffers.delete(offerId);
        pushNotice(offer.toPersonalId, `${offer.fromName} membatalkan tawaran perdagangan.`);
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
      const targetParcels = parcels.get(targetPersonalId) || (databaseEnabled ? await loadPendingParcels(targetPersonalId) : []);
      targetParcels.push(parcel);
      parcels.set(targetPersonalId, targetParcels);
      if (databaseEnabled) {
        await createParcel(targetPersonalId, parcel);
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
      pushNotice(targetPersonalId, `Paket masuk dari ${parcel.fromName}: ${quantity}x ${item}.`);
      respondWithState(`Paket ${quantity}x ${item} dikirim kepada ${targetPersonalId}.`);
      return;
    }

    if (action === 'post:claim') {
      const parcelId = String(body.parcelId || '');
      const targetParcels = parcels.get(personalId) || (databaseEnabled ? await loadPendingParcels(personalId) : []);
      const idx = targetParcels.findIndex((p) => p.id === parcelId);
      if (idx < 0) {
        respondWithState('Paket tidak ditemukan.', 404);
        return;
      }
      const [inMem] = targetParcels.splice(idx, 1);
      const dbParcel = databaseEnabled ? await claimParcel(personalId, parcelId) : null;
      const parcel = dbParcel || (!databaseEnabled ? inMem : null);
      if (!parcel) {
        respondWithState('Paket tidak ditemukan atau sudah diambil.', 404);
        return;
      }
      economy.inventory[parcel.item] = (economy.inventory[parcel.item] || 0) + parcel.quantity;
      parcels.set(personalId, targetParcels);
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
      respondWithState(`Paket diterima dari ${parcel.fromName}: +${parcel.quantity} ${parcel.item}.`);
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
      const sellerEconomy =
        economies.get(listing.sellerId) ||
        (await loadEconomy(listing.sellerId)) || { coins: 0, inventory: {} };
      sellerEconomy.coins += totalCost;
      economies.set(listing.sellerId, sellerEconomy);
      if (databaseEnabled) {
        await upsertEconomy(listing.sellerId, listing.sellerName, sellerEconomy);
      }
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
      economy.inventory[listing.item] = (economy.inventory[listing.item] || 0) + listing.quantity;
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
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
      const acc = await getAccount(personalId);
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
      respondWithState(`+${spec.coins} Koin dari ${spec.title}!`);
      return;
    }

    if (action === 'economy:spend_tech') {
      const techId = String(body.techId || '').slice(0, 32);
      const tech = TECH_COST_MAP[techId];
      if (!tech) {
        respondWithState('Teknologi tidak ditemukan.', 404);
        return;
      }
      if (economy.coins < tech.cost) {
        respondWithState(`Koin tidak cukup untuk riset ${tech.name}.`, 400);
        return;
      }
      economy.coins -= tech.cost;
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
      }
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
      const exhibit: FishExhibit = {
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
        await saveFishExhibitsToDb(Array.from(fishExhibits.values()));
      }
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
        await saveFishExhibitsToDb(Array.from(fishExhibits.values()));
      }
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
        pushNotice(
          exhibit.ownerId,
          `${actor?.playerName || playerName || personalId} menyukai ${exhibit.fishId.replace(/_/g, ' ')} di Galerimu!`,
        );
      }
      if (databaseEnabled) {
        await saveFishExhibitsToDb(Array.from(fishExhibits.values()));
      }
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
        await upsertEconomy(exhibit.ownerId, exhibit.ownerName, ownerEconomy);
        await saveFishExhibitsToDb(Array.from(fishExhibits.values()));
      }
      pushNotice(
        exhibit.ownerId,
        `${actor?.playerName || playerName || personalId} memberi donasi +${amount} koin untuk pameran ikanmu!`,
      );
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
        await saveFishExhibitsToDb(Array.from(fishExhibits.values()));
      }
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
      const auction: FishAuction = {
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
        await saveFishAuctionsToDb(Array.from(fishAuctions.values()));
      }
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

      if (prevBidderId && prevBid > 0) {
        const prevEconomy =
          economies.get(prevBidderId) ||
          (await loadEconomy(prevBidderId)) || { coins: 0, inventory: {} };
        prevEconomy.coins += prevBid;
        economies.set(prevBidderId, prevEconomy);
        if (databaseEnabled) {
          await upsertEconomy(prevBidderId, auction.highestBidderName || prevBidderId, prevEconomy);
        }
        pushNotice(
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
      if (databaseEnabled) {
        await upsertEconomy(personalId, playerName || personalId, economy);
        await saveFishAuctionsToDb(Array.from(fishAuctions.values()));
      }
      pushNotice(
        auction.sellerId,
        `${auction.highestBidderName} menawar ${amount} koin untuk lelang ${auction.fishId.replace(/_/g, ' ')}!`,
      );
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

        const sellerEco =
          auction.sellerId === personalId
            ? economy
            : economies.get(auction.sellerId) ||
              (await loadEconomy(auction.sellerId)) || { coins: 0, inventory: {} };
        sellerEco.coins += auction.highestBid;
        economies.set(auction.sellerId, sellerEco);

        if (databaseEnabled) {
          await upsertEconomy(winnerId, auction.highestBidderName || winnerId, winnerEco);
          await upsertEconomy(auction.sellerId, auction.sellerName, sellerEco);
          await saveFishAuctionsToDb(Array.from(fishAuctions.values()));
        }
        if (winnerId !== personalId) {
          pushNotice(winnerId, `Menang lelang! ${auction.fishId.replace(/_/g, ' ')} (+1) masuk ke tasmu.`);
        }
        if (auction.sellerId !== personalId) {
          pushNotice(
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
        if (databaseEnabled) {
          await upsertEconomy(auction.sellerId, auction.sellerName, sellerEco);
          await saveFishAuctionsToDb(Array.from(fishAuctions.values()));
        }
        if (auction.sellerId !== personalId) {
          pushNotice(
            auction.sellerId,
            `Lelang ${auction.fishId.replace(/_/g, ' ')} ditutup tanpa penawar; ikan kembali ke tasmu.`,
          );
        }
        summary = `Lelang ditutup tanpa penawar; ikan dikembalikan ke ${auction.sellerName}.`;
      }
      respondWithState(summary);
      return;
    }

    if (action === 'party:create') {
      const existingParty = findPartyByPersonalId(personalId);
      if (existingParty) {
        respondWithState(`Kamu sudah tergabung di kelompok ${existingParty.name}.`, 400);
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
      respondWithState(`Kelompok "${party.name}" dibentuk untuk Gua Atap Lv.${raidLevel}!`);
      return;
    }

    if (action === 'party:join') {
      const partyId = String(body.partyId || '').trim();
      const targetParty = parties.get(partyId);
      if (!targetParty) {
        respondWithState('Kelompok tidak ditemukan.', 404);
        return;
      }
      const currentParty = findPartyByPersonalId(personalId);
      if (currentParty && currentParty.id !== targetParty.id) {
        currentParty.memberIds = currentParty.memberIds.filter((id) => id !== personalId);
        currentParty.members = currentParty.members.filter((m) => m.personalId !== personalId);
        if (currentParty.memberIds.length === 0) parties.delete(currentParty.id);
        else if (currentParty.leaderId === personalId) currentParty.leaderId = currentParty.memberIds[0];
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
            pushNotice(mid, `${actor?.playerName || playerName || personalId} bergabung ke kelompok ${targetParty.name}!`);
          }
        }
      }
      respondWithState(`Bergabung ke kelompok "${targetParty.name}".`);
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
        if (party.leaderId === personalId) party.leaderId = party.memberIds[0];
        for (const mid of party.memberIds) {
          pushNotice(mid, `${actor?.playerName || playerName || personalId} keluar dari kelompok ${party.name}.`);
        }
      }
      respondWithState(`Keluar dari kelompok "${party.name}".`);
      return;
    }

    if (action === 'party:set_loot_mode') {
      const party = findPartyByPersonalId(personalId);
      if (!party || party.leaderId !== personalId) {
        respondWithState('Hanya Ketua Kelompok yang dapat mengubah aturan kelompok.', 403);
        return;
      }
      if (body.lootMode === 'auto' || body.lootMode === 'approval') party.lootMode = body.lootMode;
      if (Number.isFinite(Number(body.raidLevel))) {
        party.raidLevel = Math.max(1, Math.min(10, Math.floor(Number(body.raidLevel))));
      }
      respondWithState(`Aturan kelompok disimpan: Gua Atap Lv.${party.raidLevel} (${party.lootMode === 'auto' ? 'Bagi Otomatis' : 'Persetujuan Kelompok'}).`);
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
      const dmg = Math.max(1, Math.min(450, Math.floor(Number(body.damage) || 10)));
      if (!bossState.defeated) {
        bossState.hp = Math.max(0, bossState.hp - dmg);
        bossState.updatedAt = Date.now();
      }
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
      const spec = getServerlessCaveBossSpec(caveId, bossLevel);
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
              itemName: SERVERLESS_ITEM_NAMES[rule.itemId] || rule.itemId.replace(/_/g, ' '),
              quantity: qty,
            });
          }
        }
      }

      const recipientIds = party ? party.memberIds : [personalId];
      const coinPerMember = Math.max(30, Math.round(spec.coinsReward / Math.max(1, recipientIds.length)) + (recipientIds.length > 1 ? 25 : 0));
      for (const mid of recipientIds) {
        const memberEco = mid === personalId ? economy : economies.get(mid) || (await loadEconomy(mid)) || { coins: 0, inventory: {} };
        memberEco.coins += coinPerMember;
        economies.set(mid, memberEco);
        if (databaseEnabled) {
          const mName = players.get(mid)?.playerName || party?.members.find((m) => m.personalId === mid)?.playerName || mid;
          await upsertEconomy(mid, mName, memberEco);
        }
      }

      if (!party || party.lootMode === 'auto') {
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
        if (databaseEnabled) {
          for (const mid of recipientIds) {
            const mName = players.get(mid)?.playerName || party?.members.find((m) => m.personalId === mid)?.playerName || mid;
            await upsertEconomy(mid, mName, economies.get(mid)!);
          }
        }
        for (const mid of recipientIds) {
          if (mid !== personalId) {
            const itemsSummary = (gainedByMember.get(mid) || []).join(', ');
            pushNotice(mid, `Bos ${spec.name} kalah! +${coinPerMember} koin${itemsSummary ? ` & drop otomatis: ${itemsSummary}` : ''}.`);
          }
        }
        const ownItemsText = (gainedByMember.get(personalId) || []).join(', ');
        respondWithState(`Bos ${spec.name} dikalahkan! +${coinPerMember} koin${ownItemsText ? ` & Drop Otomatis: ${ownItemsText}` : ''}.`);
        return;
      }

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
      for (const mid of recipientIds) {
        if (mid !== personalId) {
          pushNotice(mid, `Bos ${spec.name} kalah! +${coinPerMember} koin. Buka tab Kelompok untuk menyetujui drop bos.`);
        }
      }
      respondWithState(`Bos ${spec.name} kalah! +${coinPerMember} koin. ${rolledDrops.length} drop menunggu persetujuan kelompok.`);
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
        respondWithState('Item jarahan bos sudah dibagikan.', 404);
        return;
      }
      if (!party.memberIds.includes(recipientId)) {
        respondWithState('Penerima harus merupakan anggota kelompok.', 400);
        return;
      }
      const loot = party.pendingLoot[lootIndex];
      if (!loot.approvals.includes(personalId)) loot.approvals.push(personalId);
      const requiredApprovals = Math.max(1, Math.ceil(party.memberIds.length / 2));
      if (party.leaderId !== personalId && loot.approvals.length < requiredApprovals) {
        respondWithState(`Persetujuan tercatat (${loot.approvals.length}/${requiredApprovals}).`);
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
        players.get(recipientId)?.playerName ||
        party.members.find((m) => m.personalId === recipientId)?.playerName ||
        recipientId;
      if (databaseEnabled) await upsertEconomy(recipientId, recipientName, receiverEco);
      for (const mid of party.memberIds) {
        if (mid !== personalId) {
          pushNotice(mid, `Drop Bos disetujui: ${loot.quantity}x ${loot.itemName} untuk ${recipientName}!`);
        }
      }
      respondWithState(`Disetujui! ${loot.quantity}x ${loot.itemName} diserahkan kepada ${recipientName}.`);
      return;
    }

    respondWithState('Aksi ekonomi tidak dikenal.', 400);
  } catch (err) {
    console.error('[Vercel World] economy-action failed:', err);
    res.status(500).json({ error: 'Gagal memproses transaksi pemain.' });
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
