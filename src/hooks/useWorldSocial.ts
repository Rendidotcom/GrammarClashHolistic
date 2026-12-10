import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorldPlayer } from '../components/WorldScene';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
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

export interface Parcel {
  id: string;
  fromName: string;
  item: string;
  quantity: number;
  message: string;
  sentAt: string;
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
  economy: EconomySnapshot,
) {
  const socketRef = useRef<WebSocket | null>(null);
  const economyRef = useRef(economy);
  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState<WorldPlayer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tradeOffers, setTradeOffers] = useState<TradeOffer[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [notice, setNotice] = useState('');
  const [economyUpdate, setEconomyUpdate] = useState<EconomyUpdate | null>(null);

  useEffect(() => {
    economyRef.current = economy;
  }, [economy]);

  useEffect(() => {
    if (!playerId || !playerName) return;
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
        coins: economyRef.current.coins,
        inventory: economyRef.current.inventory,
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
      } else if (message.type === 'chat:message') {
        setMessages((current) => [...current.slice(-39), message.message as ChatMessage]);
      } else if (message.type === 'trade:offer') {
        setTradeOffers((current) => [...current, message.offer as TradeOffer]);
      } else if (message.type === 'post:mail') {
        setParcels((current) => [...current, message.parcel as Parcel]);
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
        setNotice(`Hutan Fajar: ${String(message.current || 0)}/${String(message.capacity || 10)} pemain.`);
      }
    });

    socket.addEventListener('close', () => setConnected(false));
    socket.addEventListener('error', () => setConnected(false));

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [playerId, playerName]);

  useEffect(() => {
    if (!connected) return;
    socketRef.current?.send(JSON.stringify({
      type: 'economy:sync',
      coins: economy.coins,
      inventory: economy.inventory,
    }));
  }, [connected, economy]);

  const send = useCallback((payload: Record<string, unknown>) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return false;
    socketRef.current.send(JSON.stringify(payload));
    return true;
  }, []);

  const sendMove = useCallback((x: number, y: number) => {
    send({ type: 'lobby:move', x, y });
  }, [send]);

  const sendChat = useCallback((text: string) => {
    return send({ type: 'chat:send', text });
  }, [send]);

  const sendTrade = useCallback((targetPersonalId: string, item: string, quantity: number, price: number) => {
    return send({ type: 'trade:create', targetPersonalId, item, quantity, price });
  }, [send]);

  const acceptTrade = useCallback((offerId: string) => {
    return send({ type: 'trade:accept', offerId });
  }, [send]);

  const sendParcel = useCallback((targetPersonalId: string, item: string, quantity: number, message: string) => {
    return send({ type: 'post:send', targetPersonalId, item, quantity, message });
  }, [send]);

  const claimParcel = useCallback((parcelId: string) => {
    return send({ type: 'post:claim', parcelId });
  }, [send]);

  return {
    connected,
    players,
    messages,
    tradeOffers,
    parcels,
    notice,
    economyUpdate,
    sendMove,
    sendChat,
    sendTrade,
    acceptTrade,
    sendParcel,
    claimParcel,
  };
}
