import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorldPlayer } from '../components/WorldScene';
import { serverApiUrl, serverWsUrl } from '../services/serverApi';
import { moderateChatMessage, sanitizeDisplayChatText } from '../utils/chatModeration';
import { computeWorldMetrics, type CaveId, type WorldMetrics } from '../utils/worldMath';

export type ChatChannel = 'dunia' | 'bursa' | 'area';
export type ConnectionMode = 'connecting' | 'ws' | 'http' | 'conflict';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderEra?: string;
  channel?: ChatChannel;
  text: string;
  timestamp: string;
}

export interface TradeOffer {
  id: string;
  fromSocketId: string;
  fromPersonalId: string;
  fromName: string;
  toPersonalId: string;
  toName?: string;
  item: string;
  quantity: number;
  price: number;
  createdAt?: string;
}

export interface TransactionRecord {
  id: string;
  text: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'parcel';
  timestamp: string;
}

export interface MarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerEra: string;
  item: string;
  quantity: number;
  pricePerUnit: number;
  createdAt: string;
}

export interface Parcel {
  id: string;
  fromName: string;
  item: string;
  quantity: number;
  message: string;
  sentAt: string;
}

export interface FishExhibit {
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

export interface FishAuction {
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

export interface PendingBossLoot {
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

export interface PartyState {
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

export interface RaidBossState {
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

export interface PlayerVisualProfile {
  era: string;
  level: number;
  equippedWeapon: string;
  equippedArmor: string;
  equippedAccessory?: string;
  equippedTool: string;
  activeVehicle: string | null;
  activeCaveId?: CaveId | null;
  homeTier: number;
  homePos: { x: number; z: number } | null;
  torchLit: boolean;
  resourceScore: number;
  profileSnapshot?: Record<string, unknown>;
}

interface EconomySnapshot {
  coins: number;
  inventory: Record<string, number>;
  claimedMilestones?: string[];
  economyProof?: string;
}

export interface EconomyUpdate {
  coins: number;
  inventory: Record<string, number>;
  economyProof?: string;
}

export function useWorldSocial(
  playerId: string,
  playerName: string,
  accountSecret: string,
  sessionToken: string,
  economy: EconomySnapshot,
  visualProfile: PlayerVisualProfile,
) {
  const socketRef = useRef<WebSocket | null>(null);
  const economyRef = useRef(economy);
  const visualRef = useRef(visualProfile);
  const posRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const conflictRef = useRef(false);
  const knownOfferIdsRef = useRef<Set<string>>(new Set());
  const knownParcelIdsRef = useRef<Set<string>>(new Set());
  const noticeSeqRef = useRef(0);

  const [wsConnected, setWsConnected] = useState(false);
  const [httpConnected, setHttpConnected] = useState(false);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('connecting');
  const [players, setPlayers] = useState<WorldPlayer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tradeOffers, setTradeOffers] = useState<TradeOffer[]>([]);
  const [outgoingTradeOffers, setOutgoingTradeOffers] = useState<TradeOffer[]>([]);
  const [marketListings, setMarketListings] = useState<MarketListing[]>([]);
  const [fishExhibits, setFishExhibits] = useState<FishExhibit[]>([]);
  const [fishAuctions, setFishAuctions] = useState<FishAuction[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [party, setParty] = useState<PartyState | null>(null);
  const [allParties, setAllParties] = useState<PartyState[]>([]);
  const [raidBoss, setRaidBoss] = useState<RaidBossState | null>(null);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [notice, setNotice] = useState('');
  const [noticeEvent, setNoticeEvent] = useState<{ id: number; text: string } | null>(null);
  const [economyUpdate, setEconomyUpdate] = useState<EconomyUpdate | null>(null);
  const [claimedMilestones, setClaimedMilestones] = useState<string[]>([]);
  const [worldMetrics, setWorldMetrics] = useState<WorldMetrics>(() => computeWorldMetrics(1, 1));

  const connected = wsConnected || httpConnected;

  const emitNotice = useCallback((rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    noticeSeqRef.current += 1;
    setNotice(text);
    setNoticeEvent({ id: noticeSeqRef.current, text });
  }, []);

  const appendTransaction = useCallback((text: string, status: TransactionRecord['status']) => {
    const clean = text.trim();
    if (!clean) return;
    setTransactions((current) => {
      if (current[0]?.text === clean && current[0]?.status === status) return current;
      const entry: TransactionRecord = {
        id: `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        text: clean,
        status,
        timestamp: new Date().toISOString(),
      };
      return [entry, ...current].slice(0, 20);
    });
  }, []);

  useEffect(() => {
    economyRef.current = economy;
  }, [economy]);

  useEffect(() => {
    visualRef.current = visualProfile;
  }, [visualProfile]);

  const forceSyncRef = useRef<((alsoHttp?: boolean) => void) | null>(null);

  useEffect(() => {
    if (!playerId || !playerName || !accountSecret || !sessionToken) {
      setWsConnected(false);
      setHttpConnected(false);
      setPlayers([]);
      setTradeOffers([]);
      setOutgoingTradeOffers([]);
      setParcels([]);
      setEconomyUpdate(null);
      setClaimedMilestones([]);
      knownOfferIdsRef.current.clear();
      knownParcelIdsRef.current.clear();
      return;
    }
    let disposed = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let httpPollTimer: number | null = null;
    let httpFallbackActive = false;
    let reconnectAttempts = 0;
    conflictRef.current = false;
    setConnectionMode('connecting');

    const releaseOnPageHide = (ev: Event) => {
      if (typeof PageTransitionEvent !== 'undefined' && ev instanceof PageTransitionEvent && ev.persisted) {
        try {
          if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
            socketRef.current.close(1000, 'Page unload');
          }
        } catch {
          // ignore
        }
        return;
      }
      try {
        if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
          socketRef.current.close(1000, 'Page unload');
        }
      } catch {
        // ignore close failure
      }
      try {
        const blob = new Blob(
          [JSON.stringify({ personalId: playerId, sessionToken, accountSecret })],
          { type: 'application/json' },
        );
        navigator.sendBeacon(serverApiUrl('/api/auth/logout'), blob);
      } catch {
        // ignore beacon failure
      }
    };
    window.addEventListener('pagehide', releaseOnPageHide);
    window.addEventListener('beforeunload', releaseOnPageHide);

    const runHttpSync = async (passiveOnly = false) => {
      if (disposed || conflictRef.current) return;
      try {
        const wsState = socketRef.current?.readyState;
        const res = await fetch(serverApiUrl('/api/world/sync'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: playerId,
            playerName,
            accountSecret,
            sessionToken,
            forceHttpFallback:
              !passiveOnly &&
              httpFallbackActive &&
              wsState !== WebSocket.OPEN &&
              wsState !== WebSocket.CONNECTING,
            x: posRef.current.x,
            y: posRef.current.y,
            inventory: economyRef.current.inventory,
            economyRestore: {
              coins: economyRef.current.coins,
              claimedMilestones: economyRef.current.claimedMilestones || [],
              economyProof: economyRef.current.economyProof || '',
            },
            ...visualRef.current,
          }),
        });
        if (res.status === 403 || res.status === 409) {
          let errMsg = 'ID Perintis ini sedang dipakai di perangkat atau tab lain.';
          try {
            const errBody = (await res.json()) as { error?: string };
            if (errBody.error) errMsg = errBody.error;
          } catch {
            // ignore
          }
          conflictRef.current = true;
          setHttpConnected(false);
          setWsConnected(false);
          setConnectionMode('conflict');
          try {
            socketRef.current?.close(1000, 'Session conflict');
          } catch {
            // ignore
          }
          emitNotice(errMsg);
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          players?: WorldPlayer[];
          chatHistory?: ChatMessage[];
          marketListings?: MarketListing[];
          fishExhibits?: FishExhibit[];
          fishAuctions?: FishAuction[];
          tradeOffers?: TradeOffer[];
          outgoingTradeOffers?: TradeOffer[];
          parcels?: Parcel[];
          party?: PartyState | null;
          allParties?: PartyState[];
          raidBoss?: RaidBossState | null;
          notices?: string[];
          economy?: EconomyUpdate;
          economyProof?: string;
          claimedMilestones?: string[];
          worldMetrics?: WorldMetrics;
        };
        if (disposed) return;
        setHttpConnected(true);
        setConnectionMode((prev) => (prev === 'ws' ? 'ws' : 'http'));
        if (Array.isArray(data.players)) setPlayers(data.players);
        if (Array.isArray(data.chatHistory)) {
          setMessages(
            data.chatHistory.map((m) => ({
              ...m,
              text: sanitizeDisplayChatText(m.text),
            })),
          );
        }
        if (Array.isArray(data.marketListings)) setMarketListings(data.marketListings);
        if (Array.isArray(data.fishExhibits)) setFishExhibits(data.fishExhibits);
        if (Array.isArray(data.fishAuctions)) setFishAuctions(data.fishAuctions);
        if ('party' in data) setParty(data.party ?? null);
        if (Array.isArray(data.allParties)) setAllParties(data.allParties);
        if ('raidBoss' in data) setRaidBoss(data.raidBoss ?? null);
        if (Array.isArray(data.tradeOffers)) {
          const nextIds = new Set(data.tradeOffers.map((o) => o.id));
          for (const id of Array.from(knownOfferIdsRef.current)) {
            if (!nextIds.has(id)) knownOfferIdsRef.current.delete(id);
          }
          setTradeOffers(data.tradeOffers);
          for (const offer of data.tradeOffers) {
            if (!knownOfferIdsRef.current.has(offer.id)) {
              knownOfferIdsRef.current.add(offer.id);
              emitNotice(
                `${offer.fromName} mengajak berdagang: ${offer.quantity}x ${offer.item} (${offer.price} koin).`,
              );
            }
          }
        }
        if (Array.isArray(data.outgoingTradeOffers)) {
          setOutgoingTradeOffers(data.outgoingTradeOffers);
        }
        if (Array.isArray(data.parcels)) {
          const nextParcelIds = new Set(data.parcels.map((p) => p.id));
          for (const id of Array.from(knownParcelIdsRef.current)) {
            if (!nextParcelIds.has(id)) knownParcelIdsRef.current.delete(id);
          }
          setParcels(data.parcels);
          for (const parcel of data.parcels) {
            if (!knownParcelIdsRef.current.has(parcel.id)) {
              knownParcelIdsRef.current.add(parcel.id);
              emitNotice(`Paket masuk dari ${parcel.fromName}: ${parcel.quantity}x ${parcel.item}.`);
            }
          }
        }
        if (Array.isArray(data.notices)) {
          for (const rawNotice of data.notices) {
            const text = String(rawNotice || '').trim();
            if (!text) continue;
            emitNotice(text);
            if (text.includes('MENERIMA') || text.includes('Perdagangan berhasil')) {
              appendTransaction(text, 'accepted');
            } else if (text.includes('menolak tawaran')) {
              appendTransaction(text, 'declined');
            } else if (text.includes('membatalkan tawaran') || text.includes('dibatalkan')) {
              appendTransaction(text, 'cancelled');
            } else if (text.startsWith('+') && text.includes('Koin')) {
              appendTransaction(text, 'accepted');
            }
          }
        }
        if (data.economy) {
          setEconomyUpdate({
            coins: data.economy.coins,
            inventory: data.economy.inventory,
            economyProof: data.economyProof ?? data.economy.economyProof,
          });
        }
        if (Array.isArray(data.claimedMilestones)) setClaimedMilestones(data.claimedMilestones);
        if (data.worldMetrics) setWorldMetrics(data.worldMetrics);
      } catch {
        setHttpConnected(false);
      }
    };

    const startHttpFallback = () => {
      httpFallbackActive = true;
      if (httpPollTimer || disposed || conflictRef.current) return;
      void runHttpSync(false);
      httpPollTimer = window.setInterval(() => {
        if (!disposed && socketRef.current?.readyState !== WebSocket.OPEN) {
          void runHttpSync(false);
        }
      }, 1000);
    };

    const stopHttpFallback = () => {
      httpFallbackActive = false;
      if (httpPollTimer) {
        window.clearInterval(httpPollTimer);
        httpPollTimer = null;
      }
      setHttpConnected(false);
    };

    const connect = () => {
      if (disposed || conflictRef.current) return;
      const socketUrl = serverWsUrl();
      const socket = new WebSocket(socketUrl);
      socketRef.current = socket;

      const fallbackGuard = window.setTimeout(() => {
        if (!disposed && socket.readyState !== WebSocket.OPEN) {
          startHttpFallback();
        }
      }, 4000);

      socket.addEventListener('open', () => {
        window.clearTimeout(fallbackGuard);
        reconnectAttempts = 0;
        stopHttpFallback();
        setWsConnected(true);
        setConnectionMode('ws');
        socket.send(JSON.stringify({
          type: 'lobby:join',
          personalId: playerId,
          playerName,
          accountSecret,
          sessionToken,
          x: posRef.current.x,
          y: posRef.current.y,
          inventory: economyRef.current.inventory,
          economyRestore: {
            coins: economyRef.current.coins,
            claimedMilestones: economyRef.current.claimedMilestones || [],
            economyProof: economyRef.current.economyProof || '',
          },
          ...visualRef.current,
        }));
        if (heartbeatTimer) window.clearInterval(heartbeatTimer);
        heartbeatTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping' }));
          }
        }, 5000);
      });

      socket.addEventListener('message', (event) => {
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        if (message.type === 'pong') return;
        if (message.type === 'lobby:state') {
          setPlayers((message.players || []) as WorldPlayer[]);
          const rawHist = (message.chatHistory || []) as ChatMessage[];
          setMessages(rawHist.map((m) => ({ ...m, text: sanitizeDisplayChatText(m.text) })));
          if (Array.isArray(message.marketListings)) {
            setMarketListings(message.marketListings as MarketListing[]);
          }
          if (Array.isArray(message.fishExhibits)) {
            setFishExhibits(message.fishExhibits as FishExhibit[]);
          }
          if (Array.isArray(message.fishAuctions)) {
            setFishAuctions(message.fishAuctions as FishAuction[]);
          }
          if ('party' in message) {
            setParty((message.party as PartyState | null) ?? null);
          }
          if (Array.isArray(message.allParties)) {
            setAllParties(message.allParties as PartyState[]);
          }
          if ('raidBoss' in message) {
            setRaidBoss((message.raidBoss as RaidBossState | null) ?? null);
          }
          if (message.worldMetrics) {
            setWorldMetrics(message.worldMetrics as WorldMetrics);
          }
        } else if (message.type === 'lobby:positions') {
          if (Array.isArray(message.players)) {
            setPlayers(message.players as WorldPlayer[]);
          }
          if (message.worldMetrics) {
            setWorldMetrics(message.worldMetrics as WorldMetrics);
          }
        } else if (message.type === 'party:state') {
          if ('party' in message) {
            setParty((message.party as PartyState | null) ?? null);
          }
          if (Array.isArray(message.allParties)) {
            setAllParties(message.allParties as PartyState[]);
          }
          if ('raidBoss' in message) {
            setRaidBoss((message.raidBoss as RaidBossState | null) ?? null);
          }
        } else if (message.type === 'market:state') {
          setMarketListings((message.listings || []) as MarketListing[]);
        } else if (message.type === 'gallery:state') {
          if (Array.isArray(message.exhibits)) {
            setFishExhibits(message.exhibits as FishExhibit[]);
          }
          if (Array.isArray(message.auctions)) {
            setFishAuctions(message.auctions as FishAuction[]);
          }
        } else if (message.type === 'chat:message') {
          const incomingRaw = message.message as ChatMessage;
          const incoming = { ...incomingRaw, text: sanitizeDisplayChatText(incomingRaw.text) };
          setMessages((current) => {
            if (current.some((item) => item.id === incoming.id)) return current;
            return [...current.slice(-59), incoming];
          });
        } else if (message.type === 'trade:offers_sync') {
          const incoming = Array.isArray(message.incoming) ? (message.incoming as TradeOffer[]) : [];
          const outgoing = Array.isArray(message.outgoing) ? (message.outgoing as TradeOffer[]) : [];
          const nextIds = new Set(incoming.map((o) => o.id));
          for (const id of Array.from(knownOfferIdsRef.current)) {
            if (!nextIds.has(id)) knownOfferIdsRef.current.delete(id);
          }
          setTradeOffers(incoming);
          setOutgoingTradeOffers(outgoing);
          for (const offer of incoming) {
            if (!knownOfferIdsRef.current.has(offer.id)) {
              knownOfferIdsRef.current.add(offer.id);
              emitNotice(
                `${offer.fromName} mengajak berdagang: ${offer.quantity}x ${offer.item} (${offer.price} koin).`,
              );
            }
          }
        } else if (message.type === 'parcels:sync') {
          const nextParcels = Array.isArray(message.parcels) ? (message.parcels as Parcel[]) : [];
          const nextParcelIds = new Set(nextParcels.map((p) => p.id));
          for (const id of Array.from(knownParcelIdsRef.current)) {
            if (!nextParcelIds.has(id)) knownParcelIdsRef.current.delete(id);
          }
          setParcels(nextParcels);
          for (const parcel of nextParcels) {
            if (!knownParcelIdsRef.current.has(parcel.id)) {
              knownParcelIdsRef.current.add(parcel.id);
              emitNotice(`Paket masuk dari ${parcel.fromName}: ${parcel.quantity}x ${parcel.item}.`);
            }
          }
        } else if (message.type === 'trade:outgoing') {
          const offer = message.offer as TradeOffer;
          setOutgoingTradeOffers((current) => {
            if (current.some((item) => item.id === offer.id)) return current;
            return [...current, offer];
          });
        } else if (message.type === 'trade:offer') {
          const offer = message.offer as TradeOffer;
          if (!knownOfferIdsRef.current.has(offer.id)) {
            knownOfferIdsRef.current.add(offer.id);
            emitNotice(
              `${offer.fromName} mengajak berdagang: ${offer.quantity}x ${offer.item} (${offer.price} koin).`,
            );
          }
          setTradeOffers((current) => {
            if (current.some((item) => item.id === offer.id)) return current;
            return [...current, offer];
          });
        } else if (message.type === 'post:mail') {
          const parcel = message.parcel as Parcel;
          if (!knownParcelIdsRef.current.has(parcel.id)) {
            knownParcelIdsRef.current.add(parcel.id);
            emitNotice(
              `Paket masuk dari ${parcel.fromName}: ${parcel.quantity}x ${parcel.item}.`,
            );
          }
          setParcels((current) => {
            if (current.some((item) => item.id === parcel.id)) return current;
            return [...current, parcel];
          });
        } else if (message.type === 'trade:resolved') {
          const resolvedId = String(message.offerId || '');
          knownOfferIdsRef.current.delete(resolvedId);
          setTradeOffers((current) => current.filter((offer) => offer.id !== resolvedId));
          setOutgoingTradeOffers((current) => current.filter((offer) => offer.id !== resolvedId));
          if (typeof message.summary === 'string' && message.summary.trim()) {
            const status =
              message.status === 'accepted' || message.status === 'declined' || message.status === 'cancelled'
                ? message.status
                : 'accepted';
            appendTransaction(message.summary, status);
          }
        } else if (message.type === 'post:resolved') {
          const resolvedParcelId = String(message.parcelId || '');
          knownParcelIdsRef.current.delete(resolvedParcelId);
          setParcels((current) => current.filter((parcel) => parcel.id !== resolvedParcelId));
          if (typeof message.summary === 'string' && message.summary.trim()) {
            appendTransaction(message.summary, 'parcel');
          }
        } else if (message.type === 'economy:state') {
          setEconomyUpdate({
            coins: Number(message.coins) || 0,
            inventory: (message.inventory || {}) as Record<string, number>,
            economyProof: typeof message.economyProof === 'string' ? message.economyProof : undefined,
          });
          if (Array.isArray(message.claimedMilestones)) {
            setClaimedMilestones(message.claimedMilestones as string[]);
          }
        } else if (message.type === 'economy:notice') {
          const noticeText = String(message.text || '');
          emitNotice(noticeText);
          if (noticeText.startsWith('Paket ') && noticeText.includes('dikirim kepada')) {
            appendTransaction(noticeText, 'parcel');
          } else if (noticeText.startsWith('+') && noticeText.includes('Koin')) {
            appendTransaction(noticeText, 'accepted');
          }
        } else if (message.type === 'lobby:zone_full') {
          emitNotice(String(message.text || 'Zona penuh.'));
          setWsConnected(false);
        } else if (message.type === 'lobby:zone') {
          if (message.worldMetrics) {
            setWorldMetrics(message.worldMetrics as WorldMetrics);
          }
          emitNotice(`Terhubung ke Bumi Nusantara (${String(message.current || 1)}/${String(message.capacity || 200)} penjelajah).`);
        }
      });

      socket.addEventListener('close', (ev) => {
        window.clearTimeout(fallbackGuard);
        if (heartbeatTimer) {
          window.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        setWsConnected(false);
        if (ev.code === 1008 || ev.code === 4001) {
          conflictRef.current = true;
          setConnectionMode('conflict');
          stopHttpFallback();
          emitNotice(
            ev.code === 4001
              ? 'Sesi akun ini dipindahkan ke perangkat atau tab lain.'
              : 'ID Perintis ini sudah dipakai di perangkat lain. Gunakan ID berbeda.',
          );
          return;
        }
        if (!disposed) {
          startHttpFallback();
          const backoffMs = Math.min(15000, 2000 * Math.pow(2, reconnectAttempts));
          reconnectAttempts = Math.min(reconnectAttempts + 1, 4);
          reconnectTimer = window.setTimeout(connect, backoffMs);
        }
      });
      socket.addEventListener('error', () => {
        setWsConnected(false);
        startHttpFallback();
      });
    };

    const syncImmediately = (alsoHttp = false) => {
      if (disposed || conflictRef.current) return;
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: 'ping' }));
        socketRef.current.send(JSON.stringify({
          type: 'economy:sync',
          inventory: economyRef.current.inventory,
        }));
        socketRef.current.send(JSON.stringify({ type: 'world:sync_request' }));
        if (alsoHttp) {
          void runHttpSync(true);
        }
      } else {
        void runHttpSync(false);
      }
    };
    forceSyncRef.current = syncImmediately;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      syncImmediately(false);
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    connect();

    return () => {
      disposed = true;
      forceSyncRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('pagehide', releaseOnPageHide);
      window.removeEventListener('beforeunload', releaseOnPageHide);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      stopHttpFallback();
      try {
        socketRef.current?.close(1000, 'Client unmount');
      } catch {
        // ignore
      }
      socketRef.current = null;
    };
  }, [playerId, playerName, accountSecret, sessionToken, emitNotice, appendTransaction]);

  // Fast reconciliation watchdog while active trade offers are pending so confirmations never hang
  const hasActiveTrades = tradeOffers.length > 0 || outgoingTradeOffers.length > 0;
  useEffect(() => {
    if (!connected || !hasActiveTrades || conflictRef.current) return;
    const timer = window.setInterval(() => {
      forceSyncRef.current?.(false);
    }, 1200);
    return () => window.clearInterval(timer);
  }, [connected, hasActiveTrades]);

  useEffect(() => {
    if (!wsConnected) return;
    socketRef.current?.send(JSON.stringify({
      type: 'economy:sync',
      inventory: economy.inventory,
    }));
  }, [wsConnected, economy.inventory]);

  const syncedUnlockedTechsKey = Array.isArray(visualProfile.profileSnapshot?.unlockedTechs)
    ? (visualProfile.profileSnapshot?.unlockedTechs as string[]).join(',')
    : '';

  useEffect(() => {
    if (!wsConnected) return;
    socketRef.current?.send(JSON.stringify({
      type: 'player:profile_update',
      ...visualProfile,
    }));
  }, [
    wsConnected,
    visualProfile.era,
    visualProfile.level,
    visualProfile.equippedWeapon,
    visualProfile.equippedArmor,
    visualProfile.equippedAccessory,
    visualProfile.equippedTool,
    visualProfile.activeVehicle,
    visualProfile.activeCaveId,
    visualProfile.homeTier,
    visualProfile.homePos?.x,
    visualProfile.homePos?.z,
    visualProfile.torchLit,
    visualProfile.resourceScore,
    syncedUnlockedTechsKey,
  ]);

  const send = useCallback((payload: Record<string, unknown>) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return false;
    socketRef.current.send(JSON.stringify(payload));
    return true;
  }, []);

  const sendMove = useCallback((x: number, y: number) => {
    posRef.current = { x, y };
    send({ type: 'lobby:move', x, y });
  }, [send]);

  const sendChat = useCallback(
    async (text: string, channel: ChatChannel = 'dunia'): Promise<{ ok: boolean; error?: string }> => {
      const mod = moderateChatMessage(text);
      if (mod.keputusan === 'BLOKIR' || !mod.allowed) {
        return { ok: false, error: mod.alasan_singkat || 'Pesan tidak sesuai ketentuan adab obrolan.' };
      }
      if (mod.keputusan === 'SENSOR') {
        emitNotice(mod.alasan_singkat);
      }
      const trimmed = mod.pesan_bersih;
      if (conflictRef.current) {
        return {
          ok: false,
          error: 'Sesi akun ini konflik atau sedang aktif di tempat lain. Keluar dan masuk ulang.',
        };
      }
      if (send({ type: 'chat:send', text: trimmed, channel })) {
        return { ok: true };
      }
      try {
        const res = await fetch(serverApiUrl('/api/world/chat'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: playerId,
            playerName,
            accountSecret,
            sessionToken,
            text: trimmed,
            channel,
          }),
        });
        if (!res.ok) {
          let errMsg = 'Server belum merespons. Periksa koneksi internetmu.';
          try {
            const errData = (await res.json()) as { error?: string };
            if (errData.error) errMsg = errData.error;
          } catch {
            // ignore
          }
          if (res.status === 403 || res.status === 409) {
            conflictRef.current = true;
            setConnectionMode('conflict');
            emitNotice(errMsg);
          }
          return { ok: false, error: errMsg };
        }
        const data = (await res.json()) as { message?: ChatMessage };
        if (data.message) {
          const incoming = data.message;
          setMessages((current) => {
            if (current.some((item) => item.id === incoming.id)) return current;
            return [...current.slice(-59), incoming];
          });
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Koneksi jaringan terputus saat mengirim pesan.' };
      }
    },
    [send, playerId, playerName, accountSecret, sessionToken, emitNotice],
  );

  const sendEconomyAction = useCallback(
    async (
      action: string,
      payload: Record<string, unknown> = {},
      syncInventoryBefore = false,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (conflictRef.current) {
        return {
          ok: false,
          error: 'Sesi akun ini konflik atau sedang aktif di tempat lain. Ambil alih sesi atau keluar & masuk ulang.',
        };
      }
      try {
        const res = await fetch(serverApiUrl('/api/world/economy-action'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: playerId,
            playerName,
            accountSecret,
            sessionToken,
            action,
            economyRestore: {
              coins: economyRef.current.coins,
              claimedMilestones: economyRef.current.claimedMilestones || [],
              economyProof: economyRef.current.economyProof || '',
            },
            ...(syncInventoryBefore ? { inventory: economyRef.current.inventory } : {}),
            ...payload,
          }),
        });
        if (res.status === 403 || res.status === 409) {
          let err = 'Sesi akun ini konflik atau sudah digantikan perangkat lain.';
          try {
            const errData = (await res.json()) as { error?: string; notice?: string };
            err = errData.error || errData.notice || err;
          } catch {
            // ignore
          }
          conflictRef.current = true;
          setHttpConnected(false);
          setWsConnected(false);
          setConnectionMode('conflict');
          try {
            socketRef.current?.close(1000, 'Session conflict');
          } catch {
            // ignore
          }
          emitNotice(err);
          return { ok: false, error: err };
        }
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          notice?: string;
          players?: WorldPlayer[];
          economy?: EconomyUpdate;
          economyProof?: string;
          claimedMilestones?: string[];
          marketListings?: MarketListing[];
          fishExhibits?: FishExhibit[];
          fishAuctions?: FishAuction[];
          tradeOffers?: TradeOffer[];
          outgoingTradeOffers?: TradeOffer[];
          parcels?: Parcel[];
          party?: PartyState | null;
          allParties?: PartyState[];
          raidBoss?: RaidBossState | null;
        };
        if (Array.isArray(data.players)) setPlayers(data.players);
        if (data.economy) {
          setEconomyUpdate({
            coins: data.economy.coins,
            inventory: data.economy.inventory,
            economyProof: data.economyProof ?? data.economy.economyProof,
          });
        }
        if (Array.isArray(data.claimedMilestones)) setClaimedMilestones(data.claimedMilestones);
        if (Array.isArray(data.marketListings)) setMarketListings(data.marketListings);
        if (Array.isArray(data.fishExhibits)) setFishExhibits(data.fishExhibits);
        if (Array.isArray(data.fishAuctions)) setFishAuctions(data.fishAuctions);
        if ('party' in data) setParty(data.party ?? null);
        if (Array.isArray(data.allParties)) setAllParties(data.allParties);
        if ('raidBoss' in data) setRaidBoss(data.raidBoss ?? null);
        if (Array.isArray(data.tradeOffers)) {
          knownOfferIdsRef.current = new Set(data.tradeOffers.map((o) => o.id));
          setTradeOffers(data.tradeOffers);
        }
        if (Array.isArray(data.outgoingTradeOffers)) setOutgoingTradeOffers(data.outgoingTradeOffers);
        if (Array.isArray(data.parcels)) {
          knownParcelIdsRef.current = new Set(data.parcels.map((p) => p.id));
          setParcels(data.parcels);
        }
        if (!res.ok || data.ok === false) {
          const err = data.error || data.notice || 'Transaksi gagal diproses oleh server.';
          emitNotice(err);
          return { ok: false, error: err };
        }
        if (data.notice) {
          emitNotice(data.notice);
          if (action === 'trade:create') {
            appendTransaction(data.notice, 'pending');
          } else if (
            action === 'trade:accept' ||
            action === 'economy:exchange_coins' ||
            action === 'economy:claim_milestone' ||
            action === 'economy:mint_coins' ||
            action === 'gallery:donate' ||
            action === 'gallery:curate_sell' ||
            action === 'auction:bid' ||
            action === 'auction:settle'
          ) {
            appendTransaction(data.notice, 'accepted');
          } else if (action === 'trade:decline') {
            appendTransaction(data.notice, 'declined');
          } else if (action === 'trade:cancel') {
            appendTransaction(data.notice, 'cancelled');
          } else if (action === 'post:send' || action === 'post:claim') {
            appendTransaction(data.notice, 'parcel');
          }
        }
        return { ok: true };
      } catch {
        const err = 'Koneksi jaringan terputus saat memproses transaksi.';
        emitNotice(err);
        return { ok: false, error: err };
      }
    },
    [playerId, playerName, accountSecret, sessionToken, emitNotice, appendTransaction],
  );

  const listMarketItem = useCallback(
    (item: string, quantity: number, pricePerUnit: number) =>
      sendEconomyAction('market:list', { item, quantity, pricePerUnit }, true),
    [sendEconomyAction],
  );

  const buyMarketItem = useCallback(
    (listingId: string, quantity: number) =>
      sendEconomyAction('market:buy', { listingId, quantity }),
    [sendEconomyAction],
  );

  const cancelMarketItem = useCallback(
    (listingId: string) => sendEconomyAction('market:cancel', { listingId }),
    [sendEconomyAction],
  );

  const sendTrade = useCallback(
    (targetPersonalId: string, item: string, quantity: number, price: number) =>
      sendEconomyAction('trade:create', { targetPersonalId, item, quantity, price }, true),
    [sendEconomyAction],
  );

  const acceptTrade = useCallback(
    (offerId: string) => sendEconomyAction('trade:accept', { offerId }),
    [sendEconomyAction],
  );

  const declineTrade = useCallback(
    (offerId: string) => sendEconomyAction('trade:decline', { offerId }),
    [sendEconomyAction],
  );

  const cancelTrade = useCallback(
    (offerId: string) => sendEconomyAction('trade:cancel', { offerId }),
    [sendEconomyAction],
  );

  const sendParcel = useCallback(
    (targetPersonalId: string, item: string, quantity: number, message: string) =>
      sendEconomyAction('post:send', { targetPersonalId, item, quantity, message }, true),
    [sendEconomyAction],
  );

  const claimParcel = useCallback(
    (parcelId: string) => sendEconomyAction('post:claim', { parcelId }),
    [sendEconomyAction],
  );

  const mintCoins = useCallback(
    () => sendEconomyAction('economy:mint_coins', {}, true),
    [sendEconomyAction],
  );

  const exchangeCoins = useCallback(
    (offerId: string) => sendEconomyAction('economy:exchange_coins', { offerId }, true),
    [sendEconomyAction],
  );

  const claimMilestone = useCallback(
    (milestoneId: string) => sendEconomyAction('economy:claim_milestone', { milestoneId }),
    [sendEconomyAction],
  );

  const spendTechCoins = useCallback(
    (techId: string) => sendEconomyAction('economy:spend_tech', { techId }),
    [sendEconomyAction],
  );

  const exhibitFish = useCallback(
    (fishId: string, caption: string) =>
      sendEconomyAction('gallery:exhibit', { fishId, caption }, true),
    [sendEconomyAction],
  );

  const withdrawExhibit = useCallback(
    (exhibitId: string) => sendEconomyAction('gallery:withdraw', { exhibitId }),
    [sendEconomyAction],
  );

  const likeExhibit = useCallback(
    (exhibitId: string) => sendEconomyAction('gallery:like', { exhibitId }),
    [sendEconomyAction],
  );

  const donateExhibit = useCallback(
    (exhibitId: string, amount: number) =>
      sendEconomyAction('gallery:donate', { exhibitId, amount }),
    [sendEconomyAction],
  );

  const sellExhibitToCurator = useCallback(
    (exhibitId: string) => sendEconomyAction('gallery:curate_sell', { exhibitId }),
    [sendEconomyAction],
  );

  const createFishAuction = useCallback(
    (fishId: string, startingPrice: number, durationMinutes: number) =>
      sendEconomyAction('auction:create', { fishId, startingPrice, durationMinutes }, true),
    [sendEconomyAction],
  );

  const bidFishAuction = useCallback(
    (auctionId: string, amount: number) =>
      sendEconomyAction('auction:bid', { auctionId, amount }),
    [sendEconomyAction],
  );

  const settleFishAuction = useCallback(
    (auctionId: string) => sendEconomyAction('auction:settle', { auctionId }),
    [sendEconomyAction],
  );

  const createParty = useCallback(
    (name: string, lootMode: 'auto' | 'approval', raidLevel = 1) =>
      sendEconomyAction('party:create', { name, lootMode, raidLevel }),
    [sendEconomyAction],
  );

  const joinParty = useCallback(
    (partyId: string) => sendEconomyAction('party:join', { partyId }),
    [sendEconomyAction],
  );

  const leaveParty = useCallback(
    () => sendEconomyAction('party:leave', {}),
    [sendEconomyAction],
  );

  const setPartyLootMode = useCallback(
    (lootMode: 'auto' | 'approval', raidLevel?: number) =>
      sendEconomyAction('party:set_loot_mode', { lootMode, ...(raidLevel !== undefined ? { raidLevel } : {}) }),
    [sendEconomyAction],
  );

  const damageRaidBoss = useCallback(
    (caveId: 'gua_pindul' | 'gua_atap', bossLevel: number, damage: number) =>
      sendEconomyAction('boss:damage', { caveId, bossLevel, damage }),
    [sendEconomyAction],
  );

  const defeatDungeonBoss = useCallback(
    (caveId: 'gua_pindul' | 'gua_atap', bossLevel: number) =>
      sendEconomyAction('boss:defeat', { caveId, bossLevel }),
    [sendEconomyAction],
  );

  const approvePartyLoot = useCallback(
    (lootId: string, recipientId: string) =>
      sendEconomyAction('party:approve_loot', { lootId, recipientId }),
    [sendEconomyAction],
  );

  const refreshNow = useCallback(() => {
    forceSyncRef.current?.(true);
  }, []);

  return {
    connected,
    connectionMode,
    players,
    messages,
    tradeOffers,
    outgoingTradeOffers,
    marketListings,
    fishExhibits,
    fishAuctions,
    parcels,
    party,
    allParties,
    raidBoss,
    transactions,
    notice,
    noticeEvent,
    economyUpdate,
    claimedMilestones,
    worldMetrics,
    sendMove,
    sendChat,
    listMarketItem,
    buyMarketItem,
    cancelMarketItem,
    sendTrade,
    acceptTrade,
    declineTrade,
    cancelTrade,
    sendParcel,
    claimParcel,
    mintCoins,
    exchangeCoins,
    claimMilestone,
    spendTechCoins,
    exhibitFish,
    withdrawExhibit,
    likeExhibit,
    donateExhibit,
    sellExhibitToCurator,
    createFishAuction,
    bidFishAuction,
    settleFishAuction,
    createParty,
    joinParty,
    leaveParty,
    setPartyLootMode,
    damageRaidBoss,
    defeatDungeonBoss,
    approvePartyLoot,
    refreshNow,
  };
}
