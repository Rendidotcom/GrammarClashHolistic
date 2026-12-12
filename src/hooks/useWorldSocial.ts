import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorldPlayer } from '../components/WorldScene';
import { serverApiUrl, serverWsUrl } from '../services/serverApi';
import { moderateChatMessage, sanitizeDisplayChatText } from '../utils/chatModeration';
import { computeWorldMetrics, type WorldMetrics } from '../utils/worldMath';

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

export interface PlayerVisualProfile {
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
  profileSnapshot?: Record<string, unknown>;
}

interface EconomySnapshot {
  coins: number;
  inventory: Record<string, number>;
}

export interface EconomyUpdate {
  coins: number;
  inventory: Record<string, number>;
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
  const [parcels, setParcels] = useState<Parcel[]>([]);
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

  const forceSyncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!playerId || !playerName || !accountSecret || !sessionToken) return;
    let disposed = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let httpPollTimer: number | null = null;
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

    const runHttpSync = async () => {
      if (disposed || conflictRef.current) return;
      try {
        const res = await fetch(serverApiUrl('/api/world/sync'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalId: playerId,
            playerName,
            accountSecret,
            sessionToken,
            forceHttpFallback: socketRef.current?.readyState !== WebSocket.OPEN,
            x: posRef.current.x,
            y: posRef.current.y,
            inventory: economyRef.current.inventory,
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
          tradeOffers?: TradeOffer[];
          outgoingTradeOffers?: TradeOffer[];
          parcels?: Parcel[];
          notices?: string[];
          economy?: EconomyUpdate;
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
        if (data.economy) setEconomyUpdate(data.economy);
        if (Array.isArray(data.claimedMilestones)) setClaimedMilestones(data.claimedMilestones);
        if (data.worldMetrics) setWorldMetrics(data.worldMetrics);
      } catch {
        setHttpConnected(false);
      }
    };

    const startHttpFallback = () => {
      if (httpPollTimer || disposed || conflictRef.current) return;
      void runHttpSync();
      httpPollTimer = window.setInterval(() => {
        if (!disposed && socketRef.current?.readyState !== WebSocket.OPEN) {
          void runHttpSync();
        }
      }, 1000);
    };

    const stopHttpFallback = () => {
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
      }, 2200);

      socket.addEventListener('open', () => {
        window.clearTimeout(fallbackGuard);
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
        } else if (message.type === 'market:state') {
          setMarketListings((message.listings || []) as MarketListing[]);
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
          knownOfferIdsRef.current = new Set(incoming.map((o) => o.id));
          setTradeOffers(incoming);
          setOutgoingTradeOffers(outgoing);
          if (incoming.length > 0) {
            const latest = incoming[incoming.length - 1];
            emitNotice(
              `${latest.fromName} mengajak berdagang: ${latest.quantity}x ${latest.item} (${latest.price} koin).`,
            );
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
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      });
      socket.addEventListener('error', () => {
        setWsConnected(false);
        startHttpFallback();
      });
    };

    const syncImmediately = () => {
      if (disposed || conflictRef.current) return;
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: 'ping' }));
        socketRef.current.send(JSON.stringify({
          type: 'economy:sync',
          inventory: economyRef.current.inventory,
        }));
      } else {
        void runHttpSync();
      }
    };
    forceSyncRef.current = syncImmediately;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      syncImmediately();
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
    visualProfile.equippedTool,
    visualProfile.activeVehicle,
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
          claimedMilestones?: string[];
          marketListings?: MarketListing[];
          tradeOffers?: TradeOffer[];
          outgoingTradeOffers?: TradeOffer[];
          parcels?: Parcel[];
        };
        if (Array.isArray(data.players)) setPlayers(data.players);
        if (data.economy) setEconomyUpdate(data.economy);
        if (Array.isArray(data.claimedMilestones)) setClaimedMilestones(data.claimedMilestones);
        if (Array.isArray(data.marketListings)) setMarketListings(data.marketListings);
        if (Array.isArray(data.tradeOffers)) setTradeOffers(data.tradeOffers);
        if (Array.isArray(data.outgoingTradeOffers)) setOutgoingTradeOffers(data.outgoingTradeOffers);
        if (Array.isArray(data.parcels)) setParcels(data.parcels);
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
            action === 'economy:mint_coins'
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

  const refreshNow = useCallback(() => {
    forceSyncRef.current?.();
  }, []);

  return {
    connected,
    connectionMode,
    players,
    messages,
    tradeOffers,
    outgoingTradeOffers,
    marketListings,
    parcels,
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
    refreshNow,
  };
}
