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
import type { QuestionItem } from './src/types/game.ts';
import {
  claimParcel,
  createParcel,
  databaseEnabled,
  initializeDatabase,
  loadChatHistory,
  loadEconomy,
  loadPendingParcels,
  saveChatMessage,
  upsertEconomy,
} from './src/server/database.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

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
  roomId: string | null;
  ws: WebSocket;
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
  item: string;
  quantity: number;
  price: number;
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

const players = new Map<string, OnlinePlayer>();
const economies = new Map<string, EconomyState>();
const tradeOffers = new Map<string, TradeOffer>();
const parcels = new Map<string, Parcel[]>();
const pendingChallenges = new Map<string, PendingChallenge>();
const duelRooms = new Map<string, ServerDuelRoom>();
const chatHistory: PlazaChatMessage[] = [];
const WORLD_ZONE = 'hutan-fajar';
const WORLD_CAPACITY = 10;
let quickMatchWaiterId: string | null = null;

function sendWs(ws: WebSocket | undefined, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function sanitizeInventory(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, count]) => /^[a-z0-9_-]{1,32}$/i.test(key) && Number.isFinite(Number(count)))
      .map(([key, count]) => [key, Math.max(0, Math.floor(Number(count)))]),
  );
}

function sendEconomyState(player: OnlinePlayer): void {
  const economy = economies.get(player.personalId);
  if (!economy) return;
  sendWs(player.ws, { type: 'economy:state', ...economy });
}

function sendEconomyNotice(player: OnlinePlayer, text: string): void {
  sendWs(player.ws, { type: 'economy:notice', text });
}

function serializePlayers() {
  return Array.from(players.values()).map((p) => ({
    socketId: p.socketId,
    personalId: p.personalId,
    playerName: p.playerName,
    x: p.x,
    y: p.y,
    status: p.status,
    wins: p.wins,
    matches: p.matches,
  }));
}

function getZonePlayerCount(): number {
  return players.size;
}

function broadcastLobbyState(): void {
  const payload = {
    type: 'lobby:state',
    players: serializePlayers(),
    chatHistory: chatHistory.slice(-25),
    quickMatchWaiting: Boolean(quickMatchWaiterId && players.has(quickMatchWaiterId)),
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
  if (databaseEnabled) {
    const storedChat = await loadChatHistory();
    chatHistory.push(...storedChat);
  }
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      database: databaseEnabled ? 'postgresql' : 'memory',
      onlinePlayers: players.size,
      activeRooms: duelRooms.size,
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

    const token = issueAdminToken();
    res.status(201).json({ token, authenticated: true });
  });

  app.post('/api/admin/login', (req, res) => {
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
    const rawList = Array.isArray(req.body?.questions) ? req.body.questions : [];
    const validated: QuestionItem[] = [];
    for (const item of rawList) {
      if (
        item &&
        typeof item.prompt === 'string' &&
        Array.isArray(item.options) &&
        item.options.length === 4 &&
        typeof item.correct === 'number' &&
        item.correct >= 0 &&
        item.correct <= 3
      ) {
        validated.push({
          id: String(item.id || `srv_${validated.length + 1}`),
          deck: String(item.deck || 'custom'),
          topic: String(item.topic || 'ENGLISH GRADE SEVEN'),
          prompt: item.prompt.trim(),
          options: [
            String(item.options[0]),
            String(item.options[1]),
            String(item.options[2]),
            String(item.options[3]),
          ],
          correct: item.correct,
          rationale: String(item.rationale || 'Jawaban sesuai kaidah tata bahasa.'),
          source: 'drive',
        });
      }
    }
    serverCustomQuestions = validated;
    res.json({ ok: true, count: serverCustomQuestions.length });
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
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const socketId = `plr_${crypto.randomBytes(4).toString('hex')}`;
    let currentPlayer: OnlinePlayer | null = null;

    ws.on('message', (raw) => {
      void (async () => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'lobby:join') {
        const personalId = String(msg.personalId || '').trim().slice(0, 40);
        const playerName = String(msg.playerName || personalId).trim().slice(0, 50);
        if (!personalId) return;

        if (getZonePlayerCount() >= WORLD_CAPACITY) {
          sendWs(ws, {
            type: 'lobby:zone_full',
            zone: WORLD_ZONE,
            capacity: WORLD_CAPACITY,
            text: 'Hutan Fajar penuh. Coba lagi ketika ada slot.',
          });
          ws.close(1013, 'Zone capacity reached');
          return;
        }

        // Place avatar cleanly in the Cyber-Dojo Arena Plaza
        const spawnX = 18 + Math.floor(Math.random() * 64);
        const spawnY = 24 + Math.floor(Math.random() * 54);

        currentPlayer = {
          socketId,
          personalId,
          playerName: playerName || personalId,
          x: spawnX,
          y: spawnY,
          status: 'idle',
          wins: Number(msg.wins) || 0,
          matches: Number(msg.matches) || 0,
          roomId: null,
          ws,
        };
        players.set(socketId, currentPlayer);
        const clientEconomy = {
          coins: Math.max(0, Math.floor(Number(msg.coins) || 0)),
          inventory: sanitizeInventory(msg.inventory),
        };
        const storedEconomy = await loadEconomy(personalId);
        const economy = storedEconomy || clientEconomy;
        economies.set(personalId, economy);
        if (databaseEnabled) {
          await upsertEconomy(personalId, playerName, economy);
        }
        sendWs(ws, { type: 'lobby:welcome', socketId });
        sendWs(ws, {
          type: 'lobby:zone',
          zone: WORLD_ZONE,
          capacity: WORLD_CAPACITY,
          current: getZonePlayerCount(),
        });
        sendEconomyState(currentPlayer);
        const storedParcels = await loadPendingParcels(personalId);
        parcels.set(personalId, storedParcels);
        for (const parcel of storedParcels) {
          sendWs(ws, { type: 'post:mail', parcel });
        }
        broadcastLobbyState();
        return;
      }

      if (!currentPlayer) return;

      if (type === 'lobby:move') {
        if (currentPlayer.status !== 'idle') return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        currentPlayer.x = Math.max(8, Math.min(92, Math.round(x)));
        currentPlayer.y = Math.max(14, Math.min(86, Math.round(y)));
        broadcastLobbyState();
        return;
      }

      if (type === 'economy:sync') {
        const economy = {
          coins: Math.max(0, Math.floor(Number(msg.coins) || 0)),
          inventory: sanitizeInventory(msg.inventory),
        };
        economies.set(currentPlayer.personalId, economy);
        if (databaseEnabled) {
          await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, economy);
        }
        return;
      }

      if (type === 'chat:send') {
        const text = String(msg.text || '').trim().slice(0, 140);
        if (!text) return;
        const chatMsg: PlazaChatMessage = {
          id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          senderId: currentPlayer.personalId,
          senderName: currentPlayer.playerName,
          text,
          timestamp: new Date().toISOString(),
        };
        chatHistory.push(chatMsg);
        if (chatHistory.length > 40) chatHistory.shift();
        if (databaseEnabled) {
          await saveChatMessage(chatMsg);
        }
        for (const p of players.values()) {
          sendWs(p.ws, { type: 'chat:message', message: chatMsg });
        }
        return;
      }

      if (type === 'trade:create') {
        const targetPersonalId = String(msg.targetPersonalId || '').trim().slice(0, 40);
        const item = String(msg.item || '').trim().toLowerCase().slice(0, 32);
        const quantity = Math.floor(Number(msg.quantity));
        const price = Math.floor(Number(msg.price));
        const target = Array.from(players.values()).find((player) => player.personalId === targetPersonalId);
        const senderEconomy = economies.get(currentPlayer.personalId);
        if (!target || target.socketId === socketId || !senderEconomy) {
          sendEconomyNotice(currentPlayer, 'Pemain tujuan tidak tersedia.');
          return;
        }
        if (!/^[a-z0-9_-]+$/.test(item) || quantity < 1 || quantity > 99 || price < 0 || price > 1000000) {
          sendEconomyNotice(currentPlayer, 'Penawaran perdagangan tidak valid.');
          return;
        }
        if ((senderEconomy.inventory[item] || 0) < quantity) {
          sendEconomyNotice(currentPlayer, 'Barang yang ditawarkan tidak cukup.');
          return;
        }
        const offer: TradeOffer = {
          id: `trade_${crypto.randomBytes(5).toString('hex')}`,
          fromSocketId: socketId,
          fromPersonalId: currentPlayer.personalId,
          fromName: currentPlayer.playerName,
          toPersonalId: targetPersonalId,
          item,
          quantity,
          price,
        };
        tradeOffers.set(offer.id, offer);
        sendWs(target.ws, { type: 'trade:offer', offer });
        sendEconomyNotice(currentPlayer, `Penawaran dikirim kepada ${target.playerName}.`);
        return;
      }

      if (type === 'trade:accept') {
        const offerId = String(msg.offerId || '');
        const offer = tradeOffers.get(offerId);
        if (!offer || offer.toPersonalId !== currentPlayer.personalId) {
          sendEconomyNotice(currentPlayer, 'Penawaran perdagangan tidak ditemukan.');
          return;
        }
        const seller = players.get(offer.fromSocketId);
        const sellerEconomy = economies.get(offer.fromPersonalId);
        const buyerEconomy = economies.get(currentPlayer.personalId);
        if (!seller || !sellerEconomy || !buyerEconomy) {
          tradeOffers.delete(offerId);
          sendEconomyNotice(currentPlayer, 'Penjual sudah tidak tersedia.');
          return;
        }
        if ((sellerEconomy.inventory[offer.item] || 0) < offer.quantity || buyerEconomy.coins < offer.price) {
          tradeOffers.delete(offerId);
          sendEconomyNotice(currentPlayer, 'Barang atau koin tidak lagi mencukupi.');
          return;
        }
        sellerEconomy.inventory[offer.item] -= offer.quantity;
        sellerEconomy.coins += offer.price;
        buyerEconomy.coins -= offer.price;
        buyerEconomy.inventory[offer.item] = (buyerEconomy.inventory[offer.item] || 0) + offer.quantity;
        tradeOffers.delete(offerId);
        sendEconomyState(seller);
        sendEconomyState(currentPlayer);
        if (databaseEnabled) {
          await upsertEconomy(seller.personalId, seller.playerName, sellerEconomy);
          await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, buyerEconomy);
        }
        sendWs(seller.ws, { type: 'trade:resolved', offerId });
        sendWs(currentPlayer.ws, { type: 'trade:resolved', offerId });
        sendEconomyNotice(seller, `${currentPlayer.playerName} menerima perdagangan ${offer.item}.`);
        sendEconomyNotice(currentPlayer, `Perdagangan berhasil: ${offer.quantity} ${offer.item}.`);
        return;
      }

      if (type === 'post:send') {
        const targetPersonalId = String(msg.targetPersonalId || '').trim().slice(0, 40);
        const item = String(msg.item || '').trim().toLowerCase().slice(0, 32);
        const quantity = Math.floor(Number(msg.quantity));
        const message = String(msg.message || '').trim().slice(0, 140);
        const senderEconomy = economies.get(currentPlayer.personalId);
        if (!targetPersonalId || targetPersonalId === currentPlayer.personalId || !senderEconomy) {
          sendEconomyNotice(currentPlayer, 'Penerima paket tidak valid.');
          return;
        }
        if (!/^[a-z0-9_-]+$/.test(item) || quantity < 1 || quantity > 99) {
          sendEconomyNotice(currentPlayer, 'Paket tidak valid.');
          return;
        }
        if ((senderEconomy.inventory[item] || 0) < quantity) {
          sendEconomyNotice(currentPlayer, 'Barang untuk paket tidak cukup.');
          return;
        }
        senderEconomy.inventory[item] -= quantity;
        const parcel: Parcel = {
          id: `pkg_${crypto.randomBytes(5).toString('hex')}`,
          fromName: currentPlayer.playerName,
          item,
          quantity,
          message,
          sentAt: new Date().toISOString(),
        };
        const targetParcels = parcels.get(targetPersonalId) || [];
        targetParcels.push(parcel);
        parcels.set(targetPersonalId, targetParcels);
        if (databaseEnabled) {
          await createParcel(targetPersonalId, parcel);
          await upsertEconomy(currentPlayer.personalId, currentPlayer.playerName, senderEconomy);
        }
        const target = Array.from(players.values()).find((player) => player.personalId === targetPersonalId);
        if (target) sendWs(target.ws, { type: 'post:mail', parcel });
        sendEconomyState(currentPlayer);
        sendEconomyNotice(currentPlayer, `Paket dikirim kepada ${targetPersonalId}.`);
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
        const parcel = databaseEnabled
          ? await claimParcel(currentPlayer.personalId, parcelId)
          : inMemoryParcel;
        if (!parcel) {
          sendEconomyNotice(currentPlayer, 'Paket tidak ditemukan.');
          return;
        }
        const economy = economies.get(currentPlayer.personalId);
        if (!economy) return;
        economy.inventory[parcel.item] = (economy.inventory[parcel.item] || 0) + parcel.quantity;
        parcels.set(currentPlayer.personalId, targetParcels);
        sendEconomyState(currentPlayer);
        sendWs(currentPlayer.ws, { type: 'post:resolved', parcelId });
        sendEconomyNotice(currentPlayer, `Paket diterima: ${parcel.quantity} ${parcel.item}.`);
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

    ws.on('close', () => {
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
      broadcastLobbyState();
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
