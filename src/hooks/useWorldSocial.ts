import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorldPlayer } from '../components/WorldScene';

export type ChatChannel = 'dunia' | 'bursa' | 'area';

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
  economy: EconomySnapshot,
  visualProfile: PlayerVisualProfile,
) {
  const socketRef = useRef<WebSocket | null>(null);
  const economyRef = useRef(economy);
  const visualRef = useRef(visualProfile);
  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState<WorldPlayer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tradeOffers, setTradeOffers] = useState<TradeOffer[]>([]);
  const [marketListings, setMarketListings] = useState<MarketListing[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [notice, setNotice] = useState('');
  const [economyUpdate, setEconomyUpdate] = useState<EconomyUpdate | null>(null);

  useEffect(() => {
    economyRef.current = economy;
  }, [economy]);

  useEffect(() => {
    visualRef.current = visualProfile;
  }, [visualProfile]);

  useEffect(() => {
    if (!playerId || !playerName) return;
    let disposed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      const configuredUrl = import.meta.env.VITE_WORLD_WS_URL?.trim();
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socketUrl = configuredUrl || `${protocol}//${window.location.host}/ws`;
      const socket = new WebSocket(socketUrl);
      socketRef.current = socket;

      socket.addEventListener('open', () => {
        setConnected(true);
        socket.send(JSON.stringify({
          type: 'lobby:join',
          personalId: playerId,
          playerName,
          accountSecret,
          inventory: economyRef.current.inventory,
          ...visualRef.current,
        }));
      });

      socket.addEventListener('message', (event) => {
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        if (message.type === 'lobby:state') {
          setPlayers((message.players || []) as WorldPlayer[]);
          setMessages((message.chatHistory || []) as ChatMessage[]);
          if (Array.isArray(message.marketListings)) {
            setMarketListings(message.marketListings as MarketListing[]);
          }
        } else if (message.type === 'market:state') {
          setMarketListings((message.listings || []) as MarketListing[]);
        } else if (message.type === 'chat:message') {
          const incoming = message.message as ChatMessage;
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
          setConnected(false);
        } else if (message.type === 'lobby:zone') {
          setNotice(`Terhubung ke Bumi Nusantara (${String(message.current || 1)}/${String(message.capacity || 40)} penjelajah).`);
        }
      });

      socket.addEventListener('close', () => {
        setConnected(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 2800);
        }
      });
      socket.addEventListener('error', () => {
        setConnected(false);
      });
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [playerId, playerName, accountSecret]);

  useEffect(() => {
    if (!connected) return;
    socketRef.current?.send(JSON.stringify({
      type: 'economy:sync',
      inventory: economy.inventory,
    }));
  }, [connected, economy.inventory]);

  useEffect(() => {
    if (!connected) return;
    socketRef.current?.send(JSON.stringify({
      type: 'player:profile_update',
      ...visualProfile,
    }));
  }, [
    connected,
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
    send({ type: 'lobby:move', x, y });
  }, [send]);

  const sendChat = useCallback((text: string, channel: ChatChannel = 'dunia') => {
    return send({ type: 'chat:send', text, channel });
  }, [send]);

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
    players,
    messages,
    tradeOffers,
    marketListings,
    parcels,
    notice,
    economyUpdate,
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
