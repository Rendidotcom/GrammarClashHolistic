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
  item: string;
  quantity: number;
  price: number;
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

  const [wsConnected, setWsConnected] = useState(false);
  const [httpConnected, setHttpConnected] = useState(false);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('connecting');
  const [players, setPlayers] = useState<WorldPlayer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tradeOffers, setTradeOffers] = useState<TradeOffer[]>([]);
  const [marketListings, setMarketListings] = useState<MarketListing[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [notice, setNotice] = useState('');
  const [economyUpdate, setEconomyUpdate] = useState<EconomyUpdate | null>(null);
  const [worldMetrics, setWorldMetrics] = useState<WorldMetrics>(() => computeWorldMetrics(1, 1));

  const connected = wsConnected || httpConnected;

  useEffect(() => {
    economyRef.current = economy;
  }, [economy]);

  useEffect(() => {
    visualRef.current = visualProfile;
  }, [visualProfile]);

  useEffect(() => {
    if (!playerId || !playerName || !accountSecret || !sessionToken) return;
    let disposed = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let httpPollTimer: number | null = null;
    conflictRef.current = false;
    setConnectionMode('connecting');

    const releaseOnPageHide = () => {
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
          setNotice(errMsg);
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          players?: WorldPlayer[];
          chatHistory?: ChatMessage[];
          marketListings?: MarketListing[];
          economy?: EconomyUpdate;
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
        if (data.economy) setEconomyUpdate(data.economy);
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
      }, 1300);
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
        } else if (message.type === 'market:state') {
          setMarketListings((message.listings || []) as MarketListing[]);
        } else if (message.type === 'chat:message') {
          const incomingRaw = message.message as ChatMessage;
          const incoming = { ...incomingRaw, text: sanitizeDisplayChatText(incomingRaw.text) };
          setMessages((current) => {
            if (current.some((item) => item.id === incoming.id)) return current;
            return [...current.slice(-59), incoming];
          });
        } else if (message.type === 'trade:offer') {
          const offer = message.offer as TradeOffer;
          setTradeOffers((current) => {
            if (current.some((item) => item.id === offer.id)) return current;
            return [...current, offer];
          });
        } else if (message.type === 'post:mail') {
          const parcel = message.parcel as Parcel;
          setParcels((current) => {
            if (current.some((item) => item.id === parcel.id)) return current;
            return [...current, parcel];
          });
        } else if (message.type === 'trade:resolved') {
          setTradeOffers((current) => current.filter((offer) => offer.id !== String(message.offerId)));
        } else if (message.type === 'post:resolved') {
          setParcels((current) => current.filter((parcel) => parcel.id !== String(message.parcelId)));
        } else if (message.type === 'economy:state') {
          setEconomyUpdate({
            coins: Number(message.coins) || 0,
            inventory: (message.inventory || {}) as Record<string, number>,
          });
        } else if (message.type === 'economy:notice') {
          setNotice(String(message.text || ''));
        } else if (message.type === 'lobby:zone_full') {
          setNotice(String(message.text || 'Zona penuh.'));
          setWsConnected(false);
        } else if (message.type === 'lobby:zone') {
          if (message.worldMetrics) {
            setWorldMetrics(message.worldMetrics as WorldMetrics);
          }
          setNotice(`Terhubung ke Bumi Nusantara (${String(message.current || 1)}/${String(message.capacity || 200)} penjelajah).`);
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
          setNotice(
            ev.code === 4001
              ? 'Sesi akun ini dipindahkan ke perangkat atau tab lain.'
              : 'ID Perintis ini sudah dipakai di perangkat lain. Gunakan ID berbeda.',
          );
          return;
        }
        if (!disposed) {
          startHttpFallback();
          reconnectTimer = window.setTimeout(connect, 5000);
        }
      });
      socket.addEventListener('error', () => {
        setWsConnected(false);
        startHttpFallback();
      });
    };

    connect();

    return () => {
      disposed = true;
      window.removeEventListener('pagehide', releaseOnPageHide);
      window.removeEventListener('beforeunload', releaseOnPageHide);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      stopHttpFallback();
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [playerId, playerName, accountSecret, sessionToken]);

  useEffect(() => {
    if (!wsConnected) return;
    socketRef.current?.send(JSON.stringify({
      type: 'economy:sync',
      inventory: economy.inventory,
    }));
  }, [wsConnected, economy.inventory]);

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
        setNotice(mod.alasan_singkat);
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
            setNotice(errMsg);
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
    [send, playerId, playerName, accountSecret, sessionToken],
  );

  const listMarketItem = useCallback((item: string, quantity: number, pricePerUnit: number) => {
    return send({ type: 'market:list', item, quantity, pricePerUnit });
  }, [send]);

  const buyMarketItem = useCallback((listingId: string, quantity: number) => {
    return send({ type: 'market:buy', listingId, quantity });
  }, [send]);

  const cancelMarketItem = useCallback((listingId: string) => {
    return send({ type: 'market:cancel', listingId });
  }, [send]);

  const sendTrade = useCallback((targetPersonalId: string, item: string, quantity: number, price: number) => {
    return send({ type: 'trade:create', targetPersonalId, item, quantity, price });
  }, [send]);

  const acceptTrade = useCallback((offerId: string) => {
    return send({ type: 'trade:accept', offerId });
  }, [send]);

  const declineTrade = useCallback((offerId: string) => {
    return send({ type: 'trade:decline', offerId });
  }, [send]);

  const sendParcel = useCallback((targetPersonalId: string, item: string, quantity: number, message: string) => {
    return send({ type: 'post:send', targetPersonalId, item, quantity, message });
  }, [send]);

  const claimParcel = useCallback((parcelId: string) => {
    return send({ type: 'post:claim', parcelId });
  }, [send]);

  const mintCoins = useCallback(() => {
    return send({ type: 'economy:mint_coins' });
  }, [send]);

  const spendTechCoins = useCallback((techId: string) => {
    return send({ type: 'economy:spend_tech', techId });
  }, [send]);

  return {
    connected,
    connectionMode,
    players,
    messages,
    tradeOffers,
    marketListings,
    parcels,
    notice,
    economyUpdate,
    worldMetrics,
    sendMove,
    sendChat,
    listMarketItem,
    buyMarketItem,
    cancelMarketItem,
    sendTrade,
    acceptTrade,
    declineTrade,
    sendParcel,
    claimParcel,
    mintCoins,
    spendTechCoins,
  };
}
