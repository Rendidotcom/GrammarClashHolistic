import { FormEvent, MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import { DeckKey, MatchReviewItem } from '../types/game';
import { playArcadeSfx } from '../services/audio';
import { KenAvatar, RyuAvatar } from './FighterAvatars';

interface OnlinePlayerInfo {
  socketId: string;
  personalId: string;
  playerName: string;
  x: number;
  y: number;
  status: 'idle' | 'dueling';
  wins: number;
  matches: number;
}

interface PlazaChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
}

interface IncomingChallenge {
  challengeId: string;
  fromSocketId: string;
  fromPersonalId: string;
  fromName: string;
  deck: string;
}

interface SanitizedQuestion {
  id: string;
  deck: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  source?: string;
}

interface ActiveDuelState {
  roomId: string;
  yourPlayerNum: 1 | 2;
  deck: string;
  p1: { socketId: string; personalId: string; playerName: string };
  p2: { socketId: string; personalId: string; playerName: string };
  roundNumber: number;
  maxRounds: number;
  timeLeft: number;
  p1Hp: number;
  p2Hp: number;
  p1Combo: number;
  p2Combo: number;
  p1Score: number;
  p2Score: number;
  question: SanitizedQuestion;
  isTransitioning: boolean;
  chosenIdx: number | null;
  correctIdx: number | null;
  rationale: { prefix: string; body: string };
  review: MatchReviewItem[];
  matchOver: {
    winner: 0 | 1 | 2;
    winnerText: string;
    reason: string;
  } | null;
}

interface OnlineArenaModeProps {
  personalId: string;
  playerName: string;
  wins: number;
  matches: number;
  deck: DeckKey;
  soundOn: boolean;
  onOnlineMatchComplete: (summary: {
    deck: string;
    yourScore: number;
    opponentScore: number;
    accuracy: number;
    outcome: 'MENANG' | 'KALAH' | 'SERI';
  }) => void;
  onExitOnline: () => void;
}

const KEYS = ['A', 'S', 'D', 'F'] as const;

export function OnlineArenaMode({
  personalId,
  playerName,
  wins,
  matches,
  deck,
  soundOn,
  onOnlineMatchComplete,
  onExitOnline,
}: OnlineArenaModeProps) {
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [mySocketId, setMySocketId] = useState<string | null>(null);
  const [players, setPlayers] = useState<OnlinePlayerInfo[]>([]);
  const [chatMessages, setChatMessages] = useState<PlazaChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [quickMatchWaiting, setQuickMatchWaiting] = useState(false);
  const [incomingChallenge, setIncomingChallenge] = useState<IncomingChallenge | null>(null);
  const [duel, setDuel] = useState<ActiveDuelState | null>(null);
  const [p1Visual, setP1Visual] = useState<'idle' | 'attack' | 'hit'>('idle');
  const [p2Visual, setP2Visual] = useState<'idle' | 'attack' | 'hit'>('idle');
  const [banner, setBanner] = useState<{
    key: number;
    move: string;
    detail: string;
    tone: 'tone-p1' | 'tone-p2' | 'tone-miss' | 'tone-ko';
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const duelRef = useRef(duel);
  duelRef.current = duel;
  const onCompleteRef = useRef(onOnlineMatchComplete);
  onCompleteRef.current = onOnlineMatchComplete;

  const showBanner = useCallback(
    (move: string, detail: string, tone: 'tone-p1' | 'tone-p2' | 'tone-miss' | 'tone-ko') => {
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      setBanner({ key: Date.now(), move, detail, tone });
      bannerTimerRef.current = window.setTimeout(() => setBanner(null), 1220);
    },
    []
  );

  const sendEvent = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(payload));
  }, []);

  useEffect(() => {
    let unmounted = false;
    let retryDelay = 1000;

    const connect = () => {
      if (unmounted) return;
      setWsStatus('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        retryDelay = 1000;
        setWsStatus('connected');
        ws.send(
          JSON.stringify({
            type: 'lobby:join',
            personalId,
            playerName,
            wins,
            matches,
          })
        );
      };

      ws.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'lobby:welcome') {
          setMySocketId(String(msg.socketId || ''));
          return;
        }

        if (type === 'lobby:state') {
          if (Array.isArray(msg.players)) {
            setPlayers(msg.players as OnlinePlayerInfo[]);
          }
          if (Array.isArray(msg.chatHistory)) {
            setChatMessages(msg.chatHistory as PlazaChatMessage[]);
          }
          setQuickMatchWaiting(Boolean(msg.quickMatchWaiting));
          return;
        }

        if (type === 'chat:message') {
          const incoming = msg.message as PlazaChatMessage | undefined;
          if (!incoming?.id) return;
          setChatMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming].slice(-30);
          });
          return;
        }

        if (type === 'lobby:notice') {
          setNotice(String(msg.text || ''));
          window.setTimeout(() => setNotice(null), 4000);
          return;
        }

        if (type === 'duel:invited') {
          setIncomingChallenge({
            challengeId: String(msg.challengeId || ''),
            fromSocketId: String(msg.fromSocketId || ''),
            fromPersonalId: String(msg.fromPersonalId || ''),
            fromName: String(msg.fromName || ''),
            deck: String(msg.deck || 'all'),
          });
          return;
        }

        if (type === 'duel:start') {
          setIncomingChallenge(null);
          setQuickMatchWaiting(false);
          const nextDuel: ActiveDuelState = {
            roomId: String(msg.roomId || ''),
            yourPlayerNum: Number(msg.yourPlayerNum) === 2 ? 2 : 1,
            deck: String(msg.deck || 'all'),
            p1: msg.p1 as ActiveDuelState['p1'],
            p2: msg.p2 as ActiveDuelState['p2'],
            roundNumber: Number(msg.roundNumber) || 1,
            maxRounds: Number(msg.maxRounds) || 12,
            timeLeft: Number(msg.timeLeft) || 15,
            p1Hp: 100,
            p2Hp: 100,
            p1Combo: 0,
            p2Combo: 0,
            p1Score: 0,
            p2Score: 0,
            question: msg.question as SanitizedQuestion,
            isTransitioning: false,
            chosenIdx: null,
            correctIdx: null,
            rationale: {
              prefix: 'Duel Online Dimulai:',
              body: 'Jawab lebih cepat dan tepat dari lawan Anda!',
            },
            review: [],
            matchOver: null,
          };
          setDuel(nextDuel);
          showBanner('ONLINE DUEL!', `${nextDuel.p1.playerName} vs ${nextDuel.p2.playerName}`, 'tone-ko');
          return;
        }

        if (type === 'duel:tick') {
          setDuel((prev) => {
            if (!prev || prev.roomId !== String(msg.roomId || '')) return prev;
            return { ...prev, timeLeft: Number(msg.timeLeft) || 0 };
          });
          return;
        }

        if (type === 'duel:round_result') {
          const attacker = Number(msg.attackerPlayerNum);
          const isCorrect = Boolean(msg.isCorrect);
          const timedOut = Boolean(msg.timedOut);

          if (timedOut) {
            playArcadeSfx('miss', soundOnRef.current);
            showBanner(String(msg.moveTitle || 'WAKTU HABIS!'), String(msg.detail || ''), 'tone-miss');
          } else if (isCorrect) {
            if (attacker === 1) {
              setP1Visual('attack');
              setP2Visual('hit');
            } else {
              setP2Visual('attack');
              setP1Visual('hit');
            }
            window.setTimeout(() => {
              setP1Visual('idle');
              setP2Visual('idle');
            }, 390);
            const comboNow = attacker === 1 ? Number(msg.p1Combo) : Number(msg.p2Combo);
            playArcadeSfx(comboNow >= 3 ? 'critical' : 'hit', soundOnRef.current);
            showBanner(
              String(msg.moveTitle || 'HIT!'),
              String(msg.detail || ''),
              attacker === 1 ? 'tone-p1' : 'tone-p2'
            );
          } else {
            if (attacker === 1) {
              setP2Visual('attack');
              setP1Visual('hit');
            } else {
              setP1Visual('attack');
              setP2Visual('hit');
            }
            window.setTimeout(() => {
              setP1Visual('idle');
              setP2Visual('idle');
            }, 390);
            playArcadeSfx('miss', soundOnRef.current);
            showBanner(String(msg.moveTitle || 'MELESET!'), String(msg.detail || ''), 'tone-miss');
          }

          setDuel((prev) => {
            if (!prev || prev.roomId !== String(msg.roomId || '')) return prev;
            const entry: MatchReviewItem = {
              prompt: String(msg.prompt || prev.question.prompt),
              correctText: String(msg.correctText || ''),
              chosenText: String(msg.chosenText || ''),
              rationale: String(msg.rationale || ''),
              who: String(msg.attackerName || 'DRAW'),
              ok: isCorrect,
            };
            return {
              ...prev,
              isTransitioning: true,
              p1Hp: Number(msg.p1Hp) ?? prev.p1Hp,
              p2Hp: Number(msg.p2Hp) ?? prev.p2Hp,
              p1Combo: Number(msg.p1Combo) ?? prev.p1Combo,
              p2Combo: Number(msg.p2Combo) ?? prev.p2Combo,
              p1Score: Number(msg.p1Score) ?? prev.p1Score,
              p2Score: Number(msg.p2Score) ?? prev.p2Score,
              chosenIdx: Number(msg.chosenIdx),
              correctIdx: Number(msg.correctIdx),
              rationale: {
                prefix: timedOut ? 'Waktu Habis:' : 'Pembahasan:',
                body: String(msg.rationale || ''),
              },
              review: [...prev.review, entry],
            };
          });
          return;
        }

        if (type === 'duel:next_round') {
          setDuel((prev) => {
            if (!prev || prev.roomId !== String(msg.roomId || '')) return prev;
            return {
              ...prev,
              roundNumber: Number(msg.roundNumber) || prev.roundNumber + 1,
              timeLeft: Number(msg.timeLeft) || 15,
              question: msg.question as SanitizedQuestion,
              isTransitioning: false,
              chosenIdx: null,
              correctIdx: null,
              rationale: {
                prefix: 'Arena Siap:',
                body: 'Pilih jawaban tercepat untuk menyerang lawan!',
              },
            };
          });
          return;
        }

        if (type === 'duel:match_over') {
          playArcadeSfx('ko', soundOnRef.current);
          const winner = (Number(msg.winner) as 0 | 1 | 2) || 0;
          const winnerText = String(msg.winnerText || 'PERTANDINGAN SELESAI');
          showBanner(winnerText, String(msg.reason || ''), 'tone-ko');

          setDuel((prev) => {
            if (!prev || prev.roomId !== String(msg.roomId || '')) return prev;
            const p1Final = Number(msg.p1Score) ?? prev.p1Score;
            const p2Final = Number(msg.p2Score) ?? prev.p2Score;
            const yourScore = prev.yourPlayerNum === 1 ? p1Final : p2Final;
            const oppScore = prev.yourPlayerNum === 1 ? p2Final : p1Final;
            const okCount = prev.review.filter((r) => r.ok).length;
            const accuracy = prev.review.length > 0 ? Math.round((okCount / prev.review.length) * 100) : 0;
            const outcome: 'MENANG' | 'KALAH' | 'SERI' =
              winner === 0 ? 'SERI' : winner === prev.yourPlayerNum ? 'MENANG' : 'KALAH';

            window.setTimeout(() => {
              onCompleteRef.current({
                deck: prev.deck,
                yourScore,
                opponentScore: oppScore,
                accuracy,
                outcome,
              });
            }, 0);

            return {
              ...prev,
              p1Hp: Number(msg.p1Hp) ?? prev.p1Hp,
              p2Hp: Number(msg.p2Hp) ?? prev.p2Hp,
              p1Score: p1Final,
              p2Score: p2Final,
              isTransitioning: true,
              matchOver: {
                winner,
                winnerText,
                reason: String(msg.reason || 'Pertandingan selesai'),
              },
            };
          });
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsStatus('disconnected');
        reconnectTimerRef.current = window.setTimeout(() => {
          retryDelay = Math.min(8000, retryDelay * 1.5);
          connect();
        }, retryDelay);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      wsRef.current?.close();
    };
  }, [matches, personalId, playerName, showBanner, wins]);

  // Keyboard support: WASD/Arrows move in Plaza; A/S/D/F answer in Duel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const currentDuel = duelRef.current;
      const key = (e.key || '').toLowerCase();

      if (currentDuel && !currentDuel.matchOver && !currentDuel.isTransitioning) {
        const map: Record<string, number> = { a: 0, s: 1, d: 2, f: 3 };
        if (Object.prototype.hasOwnProperty.call(map, key)) {
          e.preventDefault();
          sendEvent({
            type: 'duel:answer',
            roomId: currentDuel.roomId,
            roundNumber: currentDuel.roundNumber,
            optIdx: map[key],
          });
        }
        return;
      }

      if (!currentDuel) {
        const me = players.find((p) => p.socketId === mySocketId);
        if (!me) return;
        let dx = 0;
        let dy = 0;
        if (key === 'w' || key === 'arrowup') dy = -6;
        if (key === 's' || key === 'arrowdown') dy = 6;
        if (key === 'a' || key === 'arrowleft') dx = -6;
        if (key === 'd' || key === 'arrowright') dx = 6;
        if (dx !== 0 || dy !== 0) {
          e.preventDefault();
          sendEvent({ type: 'lobby:move', x: me.x + dx, y: me.y + dy });
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mySocketId, players, sendEvent]);

  const handleMapClick = (e: MouseEvent<HTMLDivElement>) => {
    if (duel) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    sendEvent({ type: 'lobby:move', x: xPct, y: yPct });
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    sendEvent({ type: 'chat:send', text: clean });
    setChatInput('');
  };

  const handleSendAnswer = (optIdx: number) => {
    if (!duel || duel.isTransitioning || duel.matchOver) return;
    sendEvent({
      type: 'duel:answer',
      roomId: duel.roomId,
      roundNumber: duel.roundNumber,
      optIdx,
    });
  };

  if (duel) {
    return (
      <section className="arena-stage-wrap" aria-label="Arena Duel Online 2P">
        <div className="session-strip">
          <div className="session-strip-left">
            <span className="status-pill is-ok">ARENA ONLINE LIVE</span>
            <span>
              Anda bermain sebagai{' '}
              <strong>{duel.yourPlayerNum === 1 ? 'RYU (P1)' : 'KEN (P2)'}</strong> — Tekan{' '}
              <strong>A / S / D / F</strong> atau klik opsi!
            </span>
          </div>
          {!duel.matchOver && (
            <button
              type="button"
              className="btn-arcade btn-mini is-primary"
              onClick={() => {
                sendEvent({ type: 'duel:leave' });
                setDuel(null);
              }}
            >
              Keluar Duel
            </button>
          )}
        </div>

        {/* Live Fighter HUD */}
        <section className="fighter-hud">
          <article
            className={`fighter-card p1 ${p1Visual === 'attack' ? 'is-attacking' : ''} ${
              p1Visual === 'hit' ? 'is-hit' : ''
            }`}
          >
            <div className="avatar-frame" aria-hidden="true">
              <RyuAvatar />
            </div>
            <div className="hud-stats">
              <div className="fighter-top-row">
                <h2 className="fighter-name">
                  {duel.p1.playerName}{' '}
                  <span className="fighter-tag">
                    {duel.yourPlayerNum === 1 ? 'ANDA • P1' : 'LAWAN • P1'}
                  </span>
                </h2>
                <span className="hp-numeric">{duel.p1Hp} HP</span>
              </div>
              <div className="hp-bar-track">
                <div className="hp-trail" style={{ width: `${duel.p1Hp}%` }} />
                <div
                  className={`hp-fill ${duel.p1Hp <= 25 ? 'is-critical' : ''}`}
                  style={{ width: `${duel.p1Hp}%` }}
                />
                <div className="hp-segments" />
              </div>
              <div className="combo-row">
                <span className={`combo-badge ${duel.p1Combo >= 2 ? 'is-hot' : ''}`}>
                  {duel.p1Combo >= 3 ? `SUPER x${duel.p1Combo}` : `COMBO x${duel.p1Combo}`}
                </span>
                <span className="score-readout">SKOR: {duel.p1Score}</span>
              </div>
            </div>
          </article>

          <div className="hud-center">
            <span className="round-label">
              SOAL {duel.roundNumber} / {duel.maxRounds}
            </span>
            <div className={`timer-display ${duel.timeLeft <= 5 ? 'is-urgent' : ''}`}>
              {duel.timeLeft}
            </div>
            <span className="vs-badge">VS</span>
          </div>

          <article
            className={`fighter-card p2 ${p2Visual === 'attack' ? 'is-attacking' : ''} ${
              p2Visual === 'hit' ? 'is-hit' : ''
            }`}
          >
            <div className="hud-stats">
              <div className="fighter-top-row">
                <h2 className="fighter-name">
                  <span className="fighter-tag">
                    {duel.yourPlayerNum === 2 ? 'ANDA • P2' : 'LAWAN • P2'}
                  </span>{' '}
                  {duel.p2.playerName}
                </h2>
                <span className="hp-numeric">{duel.p2Hp} HP</span>
              </div>
              <div className="hp-bar-track">
                <div className="hp-trail" style={{ width: `${duel.p2Hp}%` }} />
                <div
                  className={`hp-fill ${duel.p2Hp <= 25 ? 'is-critical' : ''}`}
                  style={{ width: `${duel.p2Hp}%` }}
                />
                <div className="hp-segments" />
              </div>
              <div className="combo-row">
                <span className={`combo-badge ${duel.p2Combo >= 2 ? 'is-hot' : ''}`}>
                  {duel.p2Combo >= 3 ? `SUPER x${duel.p2Combo}` : `COMBO x${duel.p2Combo}`}
                </span>
                <span className="score-readout">SKOR: {duel.p2Score}</span>
              </div>
            </div>
            <div className="avatar-frame" aria-hidden="true">
              <KenAvatar />
            </div>
          </article>
        </section>

        {banner && (
          <div key={banner.key} className={`combat-hit-banner is-visible ${banner.tone}`}>
            <div className="banner-move">{banner.move}</div>
            <div className="banner-detail">{banner.detail}</div>
          </div>
        )}

        <div className="question-stage">
          <div className="question-meta">
            <span className="topic-badge">{duel.question.topic}</span>
            <span className="progress-text">
              Duel Online • Tekan A/S/D/F atau klik langsung opsi jawaban
            </span>
          </div>

          <p className="question-prompt">{duel.question.prompt}</p>

          <div className="options-display-grid">
            {duel.question.options.map((optText, idx) => {
              const isCorrect = duel.correctIdx !== null && idx === duel.correctIdx;
              const isWrong =
                duel.correctIdx !== null &&
                duel.chosenIdx === idx &&
                duel.chosenIdx !== duel.correctIdx;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={duel.isTransitioning || Boolean(duel.matchOver)}
                  className={`option-card is-clickable ${
                    isCorrect ? 'is-correct-reveal' : ''
                  } ${isWrong ? 'is-wrong-reveal' : ''}`}
                  onClick={() => handleSendAnswer(idx)}
                >
                  <span className="option-index-badge">{KEYS[idx]}</span>
                  <span>{optText}</span>
                </button>
              );
            })}
          </div>

          <div className="rationale-bar">
            <span>
              <strong>{duel.rationale.prefix}</strong> {duel.rationale.body}
            </span>
          </div>
        </div>

        {duel.matchOver && (
          <section className="ko-overlay-panel" aria-label="Hasil Duel Online">
            <div className="ko-header">
              <div>
                <span className="kicker">DUEL ONLINE SELESAI</span>
                <h2 className="ko-title">{duel.matchOver.winnerText}</h2>
                <p className="muted-note">{duel.matchOver.reason}</p>
              </div>
              <button
                type="button"
                className="btn-arcade is-primary"
                onClick={() => setDuel(null)}
              >
                Kembali ke Arena Plaza
              </button>
            </div>
            <div className="review-list">
              {duel.review.map((item, idx) => (
                <div key={idx} className={`review-item ${item.ok ? '' : 'is-miss'}`}>
                  <div>
                    <strong>
                      #{idx + 1} ({item.who})
                    </strong>{' '}
                    — {item.ok ? 'Benar' : 'Salah'} | Kunci: <strong>{item.correctText}</strong>
                  </div>
                  <div>{item.rationale}</div>
                </div>
              ))}
            </div>
          </section>
        )}
      </section>
    );
  }

  return (
    <section className="mmorpg-plaza-wrap" aria-label="Lobby Arena Online MMORPG">
      <div className="session-strip">
        <div className="session-strip-left">
          <span
            className={`status-pill ${
              wsStatus === 'connected'
                ? 'is-ok'
                : wsStatus === 'connecting'
                  ? 'is-loading'
                  : 'is-fallback'
            }`}
          >
            {wsStatus === 'connected'
              ? `SERVER ONLINE • ${players.length} PEMAIN`
              : wsStatus === 'connecting'
                ? 'MENGHUBUNGKAN ARENA…'
                : 'KONEKSI TERPUTUS (MENCOBA ULANG…)'}
          </span>
          <span className="muted-note">
            Klik lantai arena atau tekan WASD/Panah untuk berjalan dan temui pemain lain!
          </span>
        </div>
        <div className="ko-header-actions">
          <button
            type="button"
            className={`btn-arcade btn-mini ${quickMatchWaiting ? 'is-active' : 'is-primary'}`}
            disabled={wsStatus !== 'connected'}
            onClick={() => sendEvent({ type: 'duel:quick_match', deck })}
          >
            {quickMatchWaiting ? 'Menunggu Lawan… (Batal)' : 'Cari Lawan Cepat'}
          </button>
          <button type="button" className="btn-arcade btn-mini" onClick={onExitOnline}>
            Kembali ke Mode Offline
          </button>
        </div>
      </div>

      {notice && (
        <div className="fetch-feedback" role="status">
          {notice}
        </div>
      )}

      {incomingChallenge && (
        <div className="challenge-banner" role="alert">
          <div>
            <strong>TANTANGAN DUEL MASUK!</strong>{' '}
            <span>
              <strong>{incomingChallenge.fromName}</strong> (ID: {incomingChallenge.fromPersonalId})
              mengajak bertanding di Arena!
            </span>
          </div>
          <div className="ko-header-actions">
            <button
              type="button"
              className="btn-arcade is-primary"
              onClick={() =>
                sendEvent({ type: 'duel:accept', challengeId: incomingChallenge.challengeId })
              }
            >
              Terima Duel!
            </button>
            <button
              type="button"
              className="btn-arcade"
              onClick={() => {
                sendEvent({ type: 'duel:decline', challengeId: incomingChallenge.challengeId });
                setIncomingChallenge(null);
              }}
            >
              Tolak
            </button>
          </div>
        </div>
      )}

      <div className="arena-plaza-layout">
        {/* 2D MMORPG Cyber-Dojo Plaza Map */}
        <div
          className="arena-plaza-map"
          onClick={handleMapClick}
          role="application"
          aria-label="Peta Arena MMORPG — Klik untuk bergerak"
        >
          <div className="plaza-ring-center">
            <span>CYBER-DOJO ARENA</span>
          </div>

          {players.map((p, idx) => {
            const isMe = p.socketId === mySocketId;
            return (
              <div
                key={p.socketId}
                className={`plaza-avatar-node ${isMe ? 'is-me' : ''} ${
                  p.status === 'dueling' ? 'is-dueling' : ''
                }`}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isMe && p.status === 'idle') {
                    sendEvent({ type: 'duel:challenge', targetSocketId: p.socketId, deck });
                  }
                }}
                title={
                  isMe
                    ? `${p.playerName} (Anda)`
                    : p.status === 'idle'
                      ? `Klik untuk tantang ${p.playerName}`
                      : `${p.playerName} sedang bertarung`
                }
              >
                <div className="plaza-sprite">
                  {idx % 2 === 0 ? <RyuAvatar /> : <KenAvatar />}
                </div>
                <span className="plaza-nameplate">
                  {p.playerName} {isMe ? '(Anda)' : ''}
                </span>
                <span className="plaza-status-tag">
                  {p.status === 'dueling' ? 'BERTARUNG' : `W:${p.wins}`}
                </span>
              </div>
            );
          })}
        </div>

        {/* Right Sidebar: Online Roster + Plaza Chat */}
        <div className="plaza-sidebar">
          <div className="plaza-panel">
            <h3 className="field-label">Pemain di Arena ({players.length})</h3>
            <div className="online-roster-list">
              {players.map((p) => {
                const isMe = p.socketId === mySocketId;
                return (
                  <div key={p.socketId} className="roster-row">
                    <div>
                      <strong>{p.playerName}</strong>{' '}
                      <span className="muted-note">({p.personalId})</span>
                      <div className="muted-note">
                        Menang: {p.wins} • Main: {p.matches} •{' '}
                        {p.status === 'dueling' ? 'Sedang Duel' : 'Siap'}
                      </div>
                    </div>
                    {isMe ? (
                      <span className="fighter-tag">ANDA</span>
                    ) : (
                      <button
                        type="button"
                        className="btn-arcade btn-mini is-primary"
                        disabled={p.status !== 'idle'}
                        onClick={() =>
                          sendEvent({ type: 'duel:challenge', targetSocketId: p.socketId, deck })
                        }
                      >
                        {p.status === 'idle' ? 'Tantang' : 'Sibuk'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="plaza-panel">
            <h3 className="field-label">Chat Arena</h3>
            <div className="plaza-chat-log">
              {chatMessages.length === 0 ? (
                <p className="muted-note">Belum ada pesan. Sapa pemain lain di arena!</p>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className="chat-line">
                    <strong>{m.senderName}:</strong> {m.text}
                  </div>
                ))
              )}
            </div>
            <form className="chat-form" onSubmit={handleChatSubmit}>
              <input
                type="text"
                className="arcade-input"
                placeholder="Ketik pesan ke arena…"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={140}
              />
              <button type="submit" className="btn-arcade is-active">
                Kirim
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
