import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import pg from 'pg';

dotenv.config();

const { Pool } = pg;

export interface StoredEconomy {
  coins: number;
  inventory: Record<string, number>;
}

export interface StoredParcel {
  id: string;
  fromName: string;
  item: string;
  quantity: number;
  message: string;
  sentAt: string;
}

export interface StoredChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderEra?: string;
  channel?: 'dunia' | 'bursa' | 'area';
  text: string;
  timestamp: string;
}

export interface StoredAccount {
  personalId: string;
  playerName: string;
  secretHash: string;
  pinSalt: string | null;
  pinHash: string | null;
  profileSnapshot: Record<string, unknown>;
}

export interface StoredMarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerEra: string;
  item: string;
  quantity: number;
  pricePerUnit: number;
  createdAt: string;
}

export interface StoredFishExhibit {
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

export interface StoredFishAuction {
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

interface DiskWorldStore {
  version: 1;
  signingSecret: string;
  accounts: Record<string, StoredAccount>;
  economies: Record<string, StoredEconomy>;
  parcels: Record<string, StoredParcel[]>;
  marketListings: StoredMarketListing[];
  fishExhibits: StoredFishExhibit[];
  fishAuctions: StoredFishAuction[];
  chat: StoredChatMessage[];
}

let pool: pg.Pool | null = null;
export let databaseEnabled = false;

const DEFAULT_DATA_PATH = path.resolve(process.cwd(), '.data', 'techonline-world.json');
let diskStorePath = process.env.WORLD_DATA_FILE?.trim()
  ? path.resolve(process.env.WORLD_DATA_FILE.trim())
  : DEFAULT_DATA_PATH;

let diskStore: DiskWorldStore = {
  version: 1,
  signingSecret: '',
  accounts: {},
  economies: {},
  parcels: {},
  marketListings: [],
  fishExhibits: [],
  fishAuctions: [],
  chat: [],
};

let diskLoaded = false;

function ensureDiskLoaded(): void {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    if (fs.existsSync(diskStorePath)) {
      const raw = fs.readFileSync(diskStorePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DiskWorldStore>;
      diskStore = {
        version: 1,
        signingSecret:
          typeof parsed.signingSecret === 'string' && parsed.signingSecret.length >= 32
            ? parsed.signingSecret
            : crypto.randomBytes(32).toString('hex'),
        accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
        economies: parsed.economies && typeof parsed.economies === 'object' ? parsed.economies : {},
        parcels: parsed.parcels && typeof parsed.parcels === 'object' ? parsed.parcels : {},
        marketListings: Array.isArray(parsed.marketListings) ? parsed.marketListings : [],
        fishExhibits: Array.isArray(parsed.fishExhibits) ? parsed.fishExhibits : [],
        fishAuctions: Array.isArray(parsed.fishAuctions) ? parsed.fishAuctions : [],
        chat: Array.isArray(parsed.chat) ? parsed.chat : [],
      };
      return;
    }
  } catch (err) {
    console.warn('[TechOnline] Gagal membaca file penyimpanan lokal, membuat berkas baru:', err);
  }
  diskStore = {
    version: 1,
    signingSecret: crypto.randomBytes(32).toString('hex'),
    accounts: {},
    economies: {},
    parcels: {},
    marketListings: [],
    fishExhibits: [],
    fishAuctions: [],
    chat: [],
  };
  flushDiskStore();
}

function flushDiskStore(): void {
  try {
    const dir = path.dirname(diskStorePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${diskStorePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(diskStore), 'utf8');
    fs.renameSync(tmpPath, diskStorePath);
  } catch (err) {
    console.warn('[TechOnline] Gagal menulis penyimpanan lokal:', err);
  }
}

export function setLocalStorePathForTesting(customPath: string): void {
  diskStorePath = path.resolve(customPath);
  diskLoaded = false;
  ensureDiskLoaded();
}

export function getServerSigningSecret(): string {
  ensureDiskLoaded();
  if (!diskStore.signingSecret) {
    diskStore.signingSecret = crypto.randomBytes(32).toString('hex');
    flushDiskStore();
  }
  return diskStore.signingSecret;
}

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
  ensureDiskLoaded();
  console.info(`[TechOnline] ${reason}`);
}

export async function initializeDatabase(): Promise<void> {
  ensureDiskLoaded();
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    databaseEnabled = false;
    return;
  }

  try {
    pool = new Pool({
      connectionString,
      ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
      max: 10,
      connectionTimeoutMillis: 2500,
      idleTimeoutMillis: 15000,
    });

    pool.on('error', () => {
      void disablePool('Koneksi PostgreSQL terputus, beralih ke penyimpanan disk lokal.');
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

      CREATE TABLE IF NOT EXISTS world_kv (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'player_accounts'
            AND column_name = 'profile'
        ) THEN
          UPDATE player_accounts
          SET profile_snapshot = profile
          WHERE profile_snapshot = '{}'::jsonb
            AND profile IS NOT NULL;
        END IF;
      END $$;
    `);

    databaseEnabled = true;
  } catch {
    await disablePool('PostgreSQL tidak terjangkau — menggunakan penyimpanan disk lokal.');
  }
}

export async function loadChatHistory(limit = 40): Promise<StoredChatMessage[]> {
  ensureDiskLoaded();
  if (!pool) {
    return diskStore.chat.slice(-limit);
  }
  try {
    const result = await pool.query<{
      id: string;
      sender_id: string;
      sender_name: string;
      text: string;
      created_at: Date;
    }>(
      `
      SELECT id, sender_id, sender_name, text, created_at
      FROM world_chat
      ORDER BY created_at DESC
      LIMIT $1
    `,
      [limit],
    );
    return result.rows.reverse().map((row) => ({
      id: row.id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      channel: 'dunia' as const,
      text: row.text,
      timestamp: row.created_at.toISOString(),
    }));
  } catch {
    await disablePool('Gagal membaca riwayat chat PostgreSQL — beralih ke penyimpanan disk lokal.');
    return diskStore.chat.slice(-limit);
  }
}

export async function saveChatMessage(message: StoredChatMessage): Promise<void> {
  ensureDiskLoaded();
  if (!diskStore.chat.some((m) => m.id === message.id)) {
    diskStore.chat.push(message);
    if (diskStore.chat.length > 80) {
      diskStore.chat.splice(0, diskStore.chat.length - 80);
    }
    flushDiskStore();
  }
  if (!pool) return;
  try {
    await pool.query(
      `
      INSERT INTO world_chat (id, sender_id, sender_name, text, created_at)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (id) DO NOTHING
    `,
      [message.id, message.senderId, message.senderName, message.text, message.timestamp],
    );
  } catch {
    await disablePool('Gagal menyimpan chat ke PostgreSQL — beralih ke penyimpanan disk lokal.');
  }
}

export async function loadEconomy(personalId: string): Promise<StoredEconomy | null> {
  ensureDiskLoaded();
  if (!pool) {
    const local = diskStore.economies[personalId];
    return local
      ? {
          coins: Math.max(0, Math.floor(Number(local.coins) || 0)),
          inventory: { ...(local.inventory || {}) },
        }
      : null;
  }
  try {
    const result = await pool.query<{ coins: string; inventory: Record<string, number> }>(
      `
      SELECT coins, inventory
      FROM player_economies
      WHERE personal_id = $1
    `,
      [personalId],
    );
    if (result.rows.length === 0) return null;
    return {
      coins: Number(result.rows[0].coins),
      inventory: result.rows[0].inventory || {},
    };
  } catch {
    await disablePool('Gagal memuat ekonomi PostgreSQL — beralih ke penyimpanan disk lokal.');
    const local = diskStore.economies[personalId];
    return local
      ? {
          coins: Math.max(0, Math.floor(Number(local.coins) || 0)),
          inventory: { ...(local.inventory || {}) },
        }
      : null;
  }
}

export async function upsertEconomy(
  personalId: string,
  playerName: string,
  economy: StoredEconomy,
): Promise<void> {
  ensureDiskLoaded();
  const normalized: StoredEconomy = {
    coins: Math.max(0, Math.floor(Number(economy.coins) || 0)),
    inventory: { ...(economy.inventory || {}) },
  };
  diskStore.economies[personalId] = normalized;
  flushDiskStore();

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
      [personalId, playerName, normalized.coins, JSON.stringify(normalized.inventory)],
    );
  } catch {
    await disablePool('Gagal menyinkronkan ekonomi ke PostgreSQL — beralih ke penyimpanan disk lokal.');
  }
}

export function loadAllDiskEconomies(): Record<string, StoredEconomy> {
  ensureDiskLoaded();
  return Object.fromEntries(
    Object.entries(diskStore.economies).map(([id, eco]) => [
      id,
      {
        coins: Math.max(0, Math.floor(Number(eco.coins) || 0)),
        inventory: { ...(eco.inventory || {}) },
      },
    ]),
  );
}

export function loadAllDiskAccounts(): Record<string, StoredAccount> {
  ensureDiskLoaded();
  return { ...diskStore.accounts };
}

export function loadDiskMarketListings(): StoredMarketListing[] {
  ensureDiskLoaded();
  return [...diskStore.marketListings];
}

export function saveDiskMarketListings(listings: StoredMarketListing[]): void {
  ensureDiskLoaded();
  diskStore.marketListings = listings.map((item) => ({ ...item }));
  flushDiskStore();
}

export async function loadFishExhibits(): Promise<StoredFishExhibit[]> {
  ensureDiskLoaded();
  if (!pool) {
    return (diskStore.fishExhibits || []).map((item) => ({ ...item, likes: [...(item.likes || [])] }));
  }
  try {
    const result = await pool.query<{ value: StoredFishExhibit[] }>(
      `SELECT value FROM world_kv WHERE key = 'fish_exhibits'`,
    );
    if (result.rows.length > 0 && Array.isArray(result.rows[0].value)) {
      return result.rows[0].value.map((item) => ({ ...item, likes: [...(item.likes || [])] }));
    }
  } catch {
    await disablePool('Gagal memuat galeri ikan PostgreSQL — beralih ke disk lokal.');
  }
  return (diskStore.fishExhibits || []).map((item) => ({ ...item, likes: [...(item.likes || [])] }));
}

export async function saveFishExhibits(exhibits: StoredFishExhibit[]): Promise<void> {
  ensureDiskLoaded();
  const normalized = exhibits.map((item) => ({ ...item, likes: [...(item.likes || [])] }));
  diskStore.fishExhibits = normalized;
  flushDiskStore();
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO world_kv (key, value, updated_at) VALUES ('fish_exhibits', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(normalized)],
    );
  } catch {
    await disablePool('Gagal menyimpan galeri ikan PostgreSQL — beralih ke disk lokal.');
  }
}

export async function loadFishAuctions(): Promise<StoredFishAuction[]> {
  ensureDiskLoaded();
  if (!pool) {
    return (diskStore.fishAuctions || []).map((item) => ({ ...item }));
  }
  try {
    const result = await pool.query<{ value: StoredFishAuction[] }>(
      `SELECT value FROM world_kv WHERE key = 'fish_auctions'`,
    );
    if (result.rows.length > 0 && Array.isArray(result.rows[0].value)) {
      return result.rows[0].value.map((item) => ({ ...item }));
    }
  } catch {
    await disablePool('Gagal memuat lelang ikan PostgreSQL — beralih ke disk lokal.');
  }
  return (diskStore.fishAuctions || []).map((item) => ({ ...item }));
}

export async function saveFishAuctions(auctions: StoredFishAuction[]): Promise<void> {
  ensureDiskLoaded();
  const normalized = auctions.map((item) => ({ ...item }));
  diskStore.fishAuctions = normalized;
  flushDiskStore();
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO world_kv (key, value, updated_at) VALUES ('fish_auctions', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(normalized)],
    );
  } catch {
    await disablePool('Gagal menyimpan lelang ikan PostgreSQL — beralih ke disk lokal.');
  }
}

export async function loadPendingParcels(recipientId: string): Promise<StoredParcel[]> {
  ensureDiskLoaded();
  if (!pool) {
    return [...(diskStore.parcels[recipientId] || [])];
  }
  try {
    const result = await pool.query<{
      id: string;
      from_name: string;
      item: string;
      quantity: number;
      message: string;
      sent_at: Date;
    }>(
      `
      SELECT id, from_name, item, quantity, message, sent_at
      FROM parcels
      WHERE recipient_id = $1 AND claimed_at IS NULL
      ORDER BY sent_at ASC
    `,
      [recipientId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      fromName: row.from_name,
      item: row.item,
      quantity: row.quantity,
      message: row.message,
      sentAt: row.sent_at.toISOString(),
    }));
  } catch {
    await disablePool('Gagal memuat paket PostgreSQL — beralih ke penyimpanan disk lokal.');
    return [...(diskStore.parcels[recipientId] || [])];
  }
}

export async function createParcel(recipientId: string, parcel: StoredParcel): Promise<void> {
  ensureDiskLoaded();
  const list = diskStore.parcels[recipientId] || [];
  if (!list.some((p) => p.id === parcel.id)) {
    list.push({ ...parcel });
    diskStore.parcels[recipientId] = list;
    flushDiskStore();
  }
  if (!pool) return;
  try {
    await pool.query(
      `
      INSERT INTO parcels (id, recipient_id, from_name, item, quantity, message, sent_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
      [
        parcel.id,
        recipientId,
        parcel.fromName,
        parcel.item,
        parcel.quantity,
        parcel.message,
        parcel.sentAt,
      ],
    );
  } catch {
    await disablePool('Gagal menyimpan paket ke PostgreSQL — beralih ke penyimpanan disk lokal.');
  }
}

export async function claimParcel(
  recipientId: string,
  parcelId: string,
): Promise<StoredParcel | null> {
  ensureDiskLoaded();
  if (!pool) {
    const list = diskStore.parcels[recipientId] || [];
    const idx = list.findIndex((p) => p.id === parcelId);
    if (idx < 0) return null;
    const [claimed] = list.splice(idx, 1);
    diskStore.parcels[recipientId] = list;
    flushDiskStore();
    return claimed;
  }
  let client: pg.PoolClient | null = null;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const parcelResult = await client.query<{
      id: string;
      from_name: string;
      item: string;
      quantity: number;
      message: string;
      sent_at: Date;
    }>(
      `
      SELECT id, from_name, item, quantity, message, sent_at
      FROM parcels
      WHERE id = $1 AND recipient_id = $2 AND claimed_at IS NULL
      FOR UPDATE
    `,
      [parcelId, recipientId],
    );
    if (parcelResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const row = parcelResult.rows[0];
    await client.query(
      `
      UPDATE player_economies
      SET inventory = jsonb_set(
        COALESCE(inventory, '{}'::jsonb),
        ARRAY[$2],
        to_jsonb(COALESCE((inventory ->> $2)::integer, 0) + $3)
      ),
      updated_at = NOW()
      WHERE personal_id = $1
    `,
      [recipientId, row.item, row.quantity],
    );
    await client.query(
      `
      UPDATE parcels
      SET claimed_at = NOW()
      WHERE id = $1
    `,
      [parcelId],
    );
    await client.query('COMMIT');
    return {
      id: row.id,
      fromName: row.from_name,
      item: row.item,
      quantity: row.quantity,
      message: row.message,
      sentAt: row.sent_at.toISOString(),
    };
  } catch {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore rollback error
      }
    }
    await disablePool('Gagal klaim paket di PostgreSQL — beralih ke penyimpanan disk lokal.');
    const list = diskStore.parcels[recipientId] || [];
    const idx = list.findIndex((p) => p.id === parcelId);
    if (idx < 0) return null;
    const [claimed] = list.splice(idx, 1);
    diskStore.parcels[recipientId] = list;
    flushDiskStore();
    return claimed;
  } finally {
    client?.release();
  }
}

export async function loadAccount(personalId: string): Promise<StoredAccount | null> {
  ensureDiskLoaded();
  if (!pool) {
    return diskStore.accounts[personalId] ? { ...diskStore.accounts[personalId] } : null;
  }
  try {
    const result = await pool.query<{
      personal_id: string;
      player_name: string;
      secret_hash: string;
      pin_salt: string | null;
      pin_hash: string | null;
      profile_snapshot: Record<string, unknown> | null;
    }>(
      `
      SELECT personal_id, player_name, secret_hash, pin_salt, pin_hash, profile_snapshot
      FROM player_accounts
      WHERE personal_id = $1
    `,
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
    };
  } catch {
    await disablePool('Gagal memuat akun PostgreSQL — beralih ke penyimpanan disk lokal.');
    return diskStore.accounts[personalId] ? { ...diskStore.accounts[personalId] } : null;
  }
}

export async function upsertAccount(account: StoredAccount): Promise<void> {
  ensureDiskLoaded();
  diskStore.accounts[account.personalId] = {
    personalId: account.personalId,
    playerName: account.playerName,
    secretHash: account.secretHash,
    pinSalt: account.pinSalt,
    pinHash: account.pinHash,
    profileSnapshot: { ...(account.profileSnapshot || {}) },
  };
  flushDiskStore();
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
    await disablePool('Gagal menyimpan akun ke PostgreSQL — beralih ke penyimpanan disk lokal.');
  }
}

export async function closeDatabase(): Promise<void> {
  const activePool = pool;
  pool = null;
  databaseEnabled = false;
  await activePool?.end().catch(() => {});
}
