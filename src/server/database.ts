import dotenv from 'dotenv';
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

let pool: pg.Pool | null = null;
export let databaseEnabled = false;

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
  console.info(`[TechOnline] ${reason}`);
}

export async function initializeDatabase(): Promise<void> {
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
    `);

    databaseEnabled = true;
  } catch {
    await disablePool('PostgreSQL tidak terjangkau — menggunakan penyimpanan lokal in-memory.');
  }
}

export async function loadChatHistory(limit = 40): Promise<StoredChatMessage[]> {
  if (!pool) return [];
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
    await disablePool('Gagal membaca riwayat chat PostgreSQL — beralih ke penyimpanan lokal.');
    return [];
  }
}

export async function saveChatMessage(message: StoredChatMessage): Promise<void> {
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
    await disablePool('Gagal menyimpan chat ke PostgreSQL — beralih ke penyimpanan lokal.');
  }
}

export async function loadEconomy(personalId: string): Promise<StoredEconomy | null> {
  if (!pool) return null;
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
    await disablePool('Gagal memuat ekonomi PostgreSQL — beralih ke penyimpanan lokal.');
    return null;
  }
}

export async function upsertEconomy(
  personalId: string,
  playerName: string,
  economy: StoredEconomy,
): Promise<void> {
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
    await disablePool('Gagal menyinkronkan ekonomi ke PostgreSQL — beralih ke penyimpanan lokal.');
  }
}

export async function loadPendingParcels(recipientId: string): Promise<StoredParcel[]> {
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
    await disablePool('Gagal memuat paket PostgreSQL — beralih ke penyimpanan lokal.');
    return [];
  }
}

export async function createParcel(recipientId: string, parcel: StoredParcel): Promise<void> {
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
    await disablePool('Gagal menyimpan paket ke PostgreSQL — beralih ke penyimpanan lokal.');
  }
}

export async function claimParcel(
  recipientId: string,
  parcelId: string,
): Promise<StoredParcel | null> {
  if (!pool) return null;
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
    await disablePool('Gagal klaim paket di PostgreSQL — beralih ke penyimpanan lokal.');
    return null;
  } finally {
    client?.release();
  }
}

export async function closeDatabase(): Promise<void> {
  const activePool = pool;
  pool = null;
  databaseEnabled = false;
  await activePool?.end().catch(() => {});
}
