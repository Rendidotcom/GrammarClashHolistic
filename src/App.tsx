import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ConfirmDialogRequest,
  DeckKey,
  DriveSpreadsheetInfo,
  GameMode,
  LifetimeStats,
  LoginLogRecord,
  MatchReviewItem,
  PersonalDashboardRecord,
  PersonalMatchEntry,
  PlayerSession,
  QuestionItem,
} from './types/game';
import {
  FALLBACK_QUESTIONS,
  prepareQuestionWithShuffledOptions,
  shuffleArray,
} from './data/questions';
import { playArcadeSfx } from './services/audio';
import {
  getAccessToken,
  googleLogout,
  googleSignIn,
  initAuth,
} from './services/googleAuth';
import {
  appendLoginLogToSheet,
  createDatabaseSpreadsheetInFolder,
  DEFAULT_DRIVE_FOLDER_ID,
  fetchLoginLogsFromSheet,
  fetchQuestionsFromSheet,
  findSpreadsheetInFolder,
  inspectAndRepairSpreadsheet,
} from './services/driveSheets';
import { KenAvatar, RyuAvatar } from './components/FighterAvatars';
import { LoginGate } from './components/LoginGate';
import { AdminPanelModal, AdminTab } from './components/AdminPanelModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { PersonalDashboard } from './components/PersonalDashboard';
import { OnlineArenaMode } from './components/OnlineArenaMode';

const MAX_ROUNDS = 12;
const QUESTION_TIME_SEC = 15;
const LIFETIME_STORAGE_KEY = 'grammarclash_lifetime_v1';
const PERSONAL_STORAGE_PREFIX = 'grammarclash_personal_v1_';

const P1_KEYS = ['A', 'S', 'D', 'F'] as const;
const P2_KEYS = ['1', '2', '3', '4'] as const;

function loadLifetimeStats(): LifetimeStats {
  try {
    const raw = window.localStorage.getItem(LIFETIME_STORAGE_KEY);
    if (!raw) return { matches: 0, p1Wins: 0, p2Wins: 0, bestCombo: 0 };
    const parsed = JSON.parse(raw) as Partial<LifetimeStats>;
    return {
      matches: Number(parsed.matches) || 0,
      p1Wins: Number(parsed.p1Wins) || 0,
      p2Wins: Number(parsed.p2Wins) || 0,
      bestCombo: Number(parsed.bestCombo) || 0,
    };
  } catch {
    return { matches: 0, p1Wins: 0, p2Wins: 0, bestCombo: 0 };
  }
}

function saveLifetimeStats(stats: LifetimeStats): void {
  try {
    window.localStorage.setItem(LIFETIME_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

function loadPersonalRecord(personalId: string, playerName: string): PersonalDashboardRecord {
  const key = PERSONAL_STORAGE_PREFIX + personalId.toUpperCase();
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersonalDashboardRecord>;
      return {
        personalId,
        playerName: playerName || parsed.playerName || personalId,
        totalLogins: Number(parsed.totalLogins) || 0,
        lastLoginAt: parsed.lastLoginAt || new Date().toISOString(),
        matchesPlayed: Number(parsed.matchesPlayed) || 0,
        wins: Number(parsed.wins) || 0,
        losses: Number(parsed.losses) || 0,
        draws: Number(parsed.draws) || 0,
        bestScore: Number(parsed.bestScore) || 0,
        bestCombo: Number(parsed.bestCombo) || 0,
        totalAccuracySum: Number(parsed.totalAccuracySum) || 0,
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    personalId,
    playerName: playerName || personalId,
    totalLogins: 0,
    lastLoginAt: new Date().toISOString(),
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    bestScore: 0,
    bestCombo: 0,
    totalAccuracySum: 0,
    history: [],
  };
}

function savePersonalRecord(record: PersonalDashboardRecord): void {
  const key = PERSONAL_STORAGE_PREFIX + record.personalId.toUpperCase();
  try {
    window.localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

export default function App() {
  // Google Workspace Auth & Drive state
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [spreadsheetInfo, setSpreadsheetInfo] = useState<DriveSpreadsheetInfo | null>(null);
  const [driveQuestions, setDriveQuestions] = useState<QuestionItem[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  // Player Login Session, Personal Dashboard & Admin Modal
  const [session, setSession] = useState<PlayerSession | null>(null);
  const [personalRecord, setPersonalRecord] = useState<PersonalDashboardRecord | null>(null);
  const [personalDriveLogs, setPersonalDriveLogs] = useState<LoginLogRecord[]>([]);
  const [loadingPersonalLogs, setLoadingPersonalLogs] = useState(false);
  const [showPersonalDashboard, setShowPersonalDashboard] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('questions');
  const [confirmRequest, setConfirmRequest] = useState<ConfirmDialogRequest | null>(null);

  // Settings & Source state
  const [mode, setMode] = useState<GameMode>('pvp');
  const [deck, setDeck] = useState<DeckKey>('all');
  const [cpuDelayMs, setCpuDelayMs] = useState<number>(3400);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [sourceStatus, setSourceStatus] = useState<{
    tone: 'is-ok' | 'is-fallback' | 'is-loading';
    pill: string;
    feedback: string;
    isWarn: boolean;
  }>({
    tone: 'is-ok',
    pill: 'BANK SOAL SIAP',
    feedback: `Bank soal ENGLISH GRADE SEVEN siap (${FALLBACK_QUESTIONS.length} soal terverifikasi).`,
    isWarn: false,
  });

  // Battle Arena state
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [qIndex, setQIndex] = useState<number>(0);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [p1Hp, setP1Hp] = useState<number>(100);
  const [p2Hp, setP2Hp] = useState<number>(100);
  const [p1Combo, setP1Combo] = useState<number>(0);
  const [p2Combo, setP2Combo] = useState<number>(0);
  const [p1Score, setP1Score] = useState<number>(0);
  const [p2Score, setP2Score] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(QUESTION_TIME_SEC);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const [matchEnded, setMatchEnded] = useState<boolean>(false);
  const [matchReview, setMatchReview] = useState<MatchReviewItem[]>([]);
  const [lifetime, setLifetime] = useState<LifetimeStats>(() => loadLifetimeStats());
  const [resultSavedToDrive, setResultSavedToDrive] = useState<boolean>(false);

  // Visual / Feedback state
  const [chosenIdx, setChosenIdx] = useState<number | null>(null);
  const [revealAnswer, setRevealAnswer] = useState<boolean>(false);
  const [rationaleMsg, setRationaleMsg] = useState<{ prefix: string; body: string }>({
    prefix: 'Arena Siap:',
    body: `Pilih jawaban paling tepat sebelum waktu habis (${QUESTION_TIME_SEC} detik).`,
  });
  const [p1Visual, setP1Visual] = useState<'idle' | 'attack' | 'hit'>('idle');
  const [p2Visual, setP2Visual] = useState<'idle' | 'attack' | 'hit'>('idle');
  const [pressedBtn, setPressedBtn] = useState<string | null>(null);
  const [isSwapping, setIsSwapping] = useState<boolean>(false);
  const [banner, setBanner] = useState<{
    key: number;
    move: string;
    detail: string;
    tone: 'tone-p1' | 'tone-p2' | 'tone-miss' | 'tone-ko';
  } | null>(null);

  // Refs for timers & latest state inside timeouts
  const timerRef = useRef<number | null>(null);
  const cpuTimerRef = useRef<number | null>(null);
  const nextQTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const isTransitioningRef = useRef(isTransitioning);
  isTransitioningRef.current = isTransitioning;
  const matchEndedRef = useRef(matchEnded);
  matchEndedRef.current = matchEnded;
  const questionsRef = useRef(questions);
  questionsRef.current = questions;
  const qIndexRef = useRef(qIndex);
  qIndexRef.current = qIndex;
  const roundRef = useRef(roundNumber);
  roundRef.current = roundNumber;
  const timeLeftRef = useRef(timeLeft);
  timeLeftRef.current = timeLeft;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const clearArenaTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (cpuTimerRef.current !== null) {
      window.clearTimeout(cpuTimerRef.current);
      cpuTimerRef.current = null;
    }
    if (nextQTimerRef.current !== null) {
      window.clearTimeout(nextQTimerRef.current);
      nextQTimerRef.current = null;
    }
  }, []);

  const showCombatBanner = useCallback(
    (move: string, detail: string, tone: 'tone-p1' | 'tone-p2' | 'tone-miss' | 'tone-ko') => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      setBanner({ key: Date.now(), move, detail, tone });
      bannerTimerRef.current = window.setTimeout(() => {
        setBanner(null);
      }, 1220);
    },
    []
  );

  // Auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setHasToken(Boolean(token));
      },
      (user) => {
        setGoogleUser(user);
        setHasToken(false);
        setSpreadsheetInfo(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const refreshDriveQuestions = useCallback(
    async (infoOverride?: DriveSpreadsheetInfo): Promise<QuestionItem[]> => {
      const token = getAccessToken();
      const target = infoOverride || spreadsheetInfo;
      if (!token || !target) return [];
      const fetched = await fetchQuestionsFromSheet(token, target);
      setDriveQuestions(fetched);
      return fetched;
    },
    [spreadsheetInfo]
  );

  const discoverOrPromptSpreadsheet = useCallback(async (): Promise<DriveSpreadsheetInfo | null> => {
    const token = getAccessToken();
    if (!token) {
      setDriveError('Hubungkan akun Google terlebih dahulu.');
      return null;
    }
    setDriveError(null);
    const existing = await findSpreadsheetInFolder(token, DEFAULT_DRIVE_FOLDER_ID);
    if (existing) {
      const inspected = await inspectAndRepairSpreadsheet(token, existing.id);
      setSpreadsheetInfo(inspected);
      await fetchQuestionsFromSheet(token, inspected).then(setDriveQuestions);
      return inspected;
    }
    return null;
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const { user, accessToken } = await googleSignIn();
      setGoogleUser(user);
      setHasToken(Boolean(accessToken));
      const existing = await findSpreadsheetInFolder(accessToken, DEFAULT_DRIVE_FOLDER_ID);
      if (existing) {
        const inspected = await inspectAndRepairSpreadsheet(accessToken, existing.id);
        setSpreadsheetInfo(inspected);
        const q = await fetchQuestionsFromSheet(accessToken, inspected);
        setDriveQuestions(q);
      }
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.'
      );
    } finally {
      setDriveBusy(false);
    }
  }, []);

  const handleGoogleLogout = useCallback(async () => {
    setDriveBusy(true);
    try {
      await googleLogout();
      setGoogleUser(null);
      setHasToken(false);
      setSpreadsheetInfo(null);
      setDriveQuestions([]);
    } finally {
      setDriveBusy(false);
    }
  }, []);

  const ensureSpreadsheetWithConfirm = useCallback((): Promise<DriveSpreadsheetInfo | null> => {
    return new Promise((resolve) => {
      void (async () => {
        try {
          const found = await discoverOrPromptSpreadsheet();
          if (found) {
            resolve(found);
            return;
          }
          setConfirmRequest({
            title: 'Buat Spreadsheet Database di Google Drive?',
            description:
              'Belum ditemukan spreadsheet "GrammarClashHolistic_Database" di folder Google Drive Anda. Buat spreadsheet baru berisi tab Login_Logs dan Bank_Soal?',
            confirmLabel: 'Buat Spreadsheet',
            tone: 'primary',
            onConfirm: async () => {
              const token = getAccessToken();
              if (!token) throw new Error('Token Google tidak ditemukan.');
              const created = await createDatabaseSpreadsheetInFolder(
                token,
                DEFAULT_DRIVE_FOLDER_ID
              );
              setSpreadsheetInfo(created);
              resolve(created);
            },
          });
        } catch (err) {
          setDriveError(
            err instanceof Error ? err.message : 'Gagal memeriksa folder Google Drive.'
          );
          resolve(null);
        }
      })();
    });
  }, [discoverOrPromptSpreadsheet]);

  const buildDeckPool = useCallback(
    (deckKey: DeckKey, extraDriveQuestions?: QuestionItem[]): QuestionItem[] => {
      const driveList = extraDriveQuestions ?? driveQuestions;
      const combined = [...driveList, ...FALLBACK_QUESTIONS];

      let filtered: QuestionItem[];
      if (deckKey === 'all') {
        filtered = combined;
      } else if (deckKey === 'custom') {
        filtered = driveList.length > 0 ? driveList : combined;
      } else {
        filtered = combined.filter((q) => q.deck === deckKey);
      }

      const base = filtered.length >= 1 ? filtered : FALLBACK_QUESTIONS;
      return shuffleArray(base).map(prepareQuestionWithShuffledOptions);
    },
    [driveQuestions]
  );

  const loadQuestionsSafe = useCallback(
    async (
      deckOverride?: DeckKey,
      driveListOverride?: QuestionItem[]
    ): Promise<QuestionItem[]> => {
      const activeDeck = deckOverride ?? deck;
      const driveList = driveListOverride ?? driveQuestions;
      const totalLocal = FALLBACK_QUESTIONS.length;
      const totalDrive = driveList.length;

      setSourceStatus({
        tone: 'is-ok',
        pill: totalDrive > 0 ? `CLOUD + LOKAL (${totalDrive + totalLocal})` : 'BANK SOAL SIAP',
        feedback:
          totalDrive > 0
            ? `Sinkron: ${totalDrive} soal Admin + ${totalLocal} soal ENGLISH GRADE SEVEN siap dimainkan.`
            : `Menggunakan bank soal ENGLISH GRADE SEVEN (${totalLocal} soal terverifikasi).`,
        isWarn: false,
      });

      return buildDeckPool(activeDeck, driveList);
    },
    [buildDeckPool, deck, driveQuestions]
  );

  const loadPersonalDriveLogs = useCallback(
    async (personalId: string, infoOverride?: DriveSpreadsheetInfo) => {
      const token = getAccessToken();
      const target = infoOverride || spreadsheetInfo;
      if (!token || !target) return;
      setLoadingPersonalLogs(true);
      try {
        const allLogs = await fetchLoginLogsFromSheet(token, target);
        const filtered = allLogs.filter(
          (row) => row.personalId.trim().toUpperCase() === personalId.trim().toUpperCase()
        );
        setPersonalDriveLogs(filtered);
      } catch {
        // fail gracefully
      } finally {
        setLoadingPersonalLogs(false);
      }
    },
    [spreadsheetInfo]
  );

  const concludeMatch = useCallback(
    (finalP1Hp: number, finalP2Hp: number, finalP1Score: number, finalP2Score: number, bestMatchCombo: number, finalReview: MatchReviewItem[]) => {
      setMatchEnded(true);
      matchEndedRef.current = true;
      clearArenaTimers();
      playArcadeSfx('ko', soundOn);

      let winnerText = 'SERI! DOUBLE K.O.';
      let p1WinDelta = 0;
      let p2WinDelta = 0;
      let personalOutcome: 'MENANG' | 'KALAH' | 'SERI' = 'SERI';

      if (finalP1Hp > finalP2Hp || (finalP1Hp === finalP2Hp && finalP1Score > finalP2Score)) {
        winnerText = 'K.O.! RYU (P1) MENANG!';
        p1WinDelta = 1;
        personalOutcome = 'MENANG';
      } else if (finalP2Hp > finalP1Hp || (finalP2Hp === finalP1Hp && finalP2Score > finalP1Score)) {
        winnerText = 'K.O.! KEN (P2) MENANG!';
        p2WinDelta = 1;
        personalOutcome = 'KALAH';
      }

      setLifetime((prev) => {
        const next: LifetimeStats = {
          matches: prev.matches + 1,
          p1Wins: prev.p1Wins + p1WinDelta,
          p2Wins: prev.p2Wins + p2WinDelta,
          bestCombo: Math.max(prev.bestCombo, bestMatchCombo),
        };
        saveLifetimeStats(next);
        return next;
      });

      const correctCount = finalReview.filter((r) => r.ok).length;
      const accPct = finalReview.length > 0 ? Math.round((correctCount / finalReview.length) * 100) : 0;

      // Record automatically to Personal Dashboard
      setPersonalRecord((prev) => {
        if (!prev) return prev;
        const entry: PersonalMatchEntry = {
          id: `m_${Date.now().toString(36)}`,
          timestamp: new Date().toISOString(),
          mode: modeRef.current === 'cpu' ? '1P vs CPU' : '2P Lokal',
          deck,
          p1Score: finalP1Score,
          p2Score: finalP2Score,
          accuracy: accPct,
          result: personalOutcome,
          syncedToDrive: false,
        };
        const next: PersonalDashboardRecord = {
          ...prev,
          matchesPlayed: prev.matchesPlayed + 1,
          wins: prev.wins + (personalOutcome === 'MENANG' ? 1 : 0),
          losses: prev.losses + (personalOutcome === 'KALAH' ? 1 : 0),
          draws: prev.draws + (personalOutcome === 'SERI' ? 1 : 0),
          bestScore: Math.max(prev.bestScore, finalP1Score),
          bestCombo: Math.max(prev.bestCombo, bestMatchCombo),
          totalAccuracySum: prev.totalAccuracySum + accPct,
          history: [entry, ...prev.history].slice(0, 30),
        };
        savePersonalRecord(next);
        return next;
      });

      showCombatBanner(
        winnerText,
        `Skor Akhir P1 ${finalP1Score} vs P2 ${finalP2Score} (${accPct}% akurat)`,
        'tone-ko'
      );
    },
    [clearArenaTimers, deck, showCombatBanner, soundOn]
  );

  const triggerFighterVisual = useCallback((attacker: 1 | 2, victim: 1 | 2) => {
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
    void victim;
  }, []);

  const handleAnswer = useCallback(
    (playerNum: 1 | 2, optIdx: number) => {
      if (isTransitioningRef.current || matchEndedRef.current) return;
      const q = questionsRef.current[qIndexRef.current];
      if (!q) return;

      isTransitioningRef.current = true;
      setIsTransitioning(true);
      clearArenaTimers();

      setPressedBtn(`${playerNum}-${optIdx}`);
      window.setTimeout(() => setPressedBtn(null), 200);

      setChosenIdx(optIdx);
      setRevealAnswer(true);

      const isCorrect = optIdx === q.correct;
      const opponent: 1 | 2 = playerNum === 1 ? 2 : 1;
      const attackerName = playerNum === 1 ? 'P1 RYU' : 'P2 KEN';
      const victimName = opponent === 1 ? 'P1 RYU' : 'P2 KEN';

      let nextP1Hp = p1Hp;
      let nextP2Hp = p2Hp;
      let nextP1Score = p1Score;
      let nextP2Score = p2Score;
      let nextP1Combo = p1Combo;
      let nextP2Combo = p2Combo;
      let reviewEntry: MatchReviewItem;

      if (isCorrect) {
        if (playerNum === 1) {
          nextP1Combo = p1Combo + 1;
          nextP2Combo = 0;
        } else {
          nextP2Combo = p2Combo + 1;
          nextP1Combo = 0;
        }
        const newCombo = playerNum === 1 ? nextP1Combo : nextP2Combo;
        const isSuper = newCombo >= 3;
        const damage = isSuper ? 28 : newCombo === 2 ? 22 : 18;
        const points = damage * 10 + timeLeftRef.current * 5;

        if (playerNum === 1) {
          nextP2Hp = Math.max(0, p2Hp - damage);
          nextP1Score = p1Score + points;
        } else {
          nextP1Hp = Math.max(0, p1Hp - damage);
          nextP2Score = p2Score + points;
        }

        setP1Hp(nextP1Hp);
        setP2Hp(nextP2Hp);
        setP1Score(nextP1Score);
        setP2Score(nextP2Score);
        setP1Combo(nextP1Combo);
        setP2Combo(nextP2Combo);

        triggerFighterVisual(playerNum, opponent);
        playArcadeSfx(isSuper ? 'critical' : 'hit', soundOn);

        const moveTitle = isSuper
          ? playerNum === 1
            ? 'SHINKU HADOUKEN!'
            : 'SHORYUREPPA!'
          : playerNum === 1
            ? 'HADOUKEN! P1 HIT'
            : 'SHORYUKEN! P2 HIT';
        showCombatBanner(
          moveTitle,
          `${attackerName} tepat! Combo x${newCombo} → -${damage} HP ke ${victimName}`,
          playerNum === 1 ? 'tone-p1' : 'tone-p2'
        );

        reviewEntry = {
          prompt: q.prompt,
          correctText: q.options[q.correct],
          chosenText: q.options[optIdx],
          rationale: q.rationale,
          who: attackerName,
          ok: true,
        };
      } else {
        const selfDamage = 12;
        if (playerNum === 1) {
          nextP1Combo = 0;
          nextP1Hp = Math.max(0, p1Hp - selfDamage);
        } else {
          nextP2Combo = 0;
          nextP2Hp = Math.max(0, p2Hp - selfDamage);
        }

        setP1Hp(nextP1Hp);
        setP2Hp(nextP2Hp);
        setP1Combo(nextP1Combo);
        setP2Combo(nextP2Combo);

        triggerFighterVisual(opponent, playerNum);
        playArcadeSfx('miss', soundOn);
        showCombatBanner(
          'GUARD BREAK! MELESET',
          `${attackerName} salah jawab (-${selfDamage} HP). Jawaban: "${q.options[q.correct]}"`,
          'tone-miss'
        );

        reviewEntry = {
          prompt: q.prompt,
          correctText: q.options[q.correct],
          chosenText: q.options[optIdx],
          rationale: q.rationale,
          who: attackerName,
          ok: false,
        };
      }

      const nextReview = [...matchReview, reviewEntry];
      setMatchReview(nextReview);
      setRationaleMsg({ prefix: 'Pembahasan:', body: q.rationale });

      const someoneKo = nextP1Hp <= 0 || nextP2Hp <= 0;
      const reachedEnd = roundRef.current >= MAX_ROUNDS;
      const bestComboInMatch = Math.max(nextP1Combo, nextP2Combo, lifetime.bestCombo);

      nextQTimerRef.current = window.setTimeout(() => {
        if (someoneKo || reachedEnd) {
          concludeMatch(
            nextP1Hp,
            nextP2Hp,
            nextP1Score,
            nextP2Score,
            bestComboInMatch,
            nextReview
          );
        } else {
          setRoundNumber((r) => r + 1);
          setQIndex((idx) => (idx + 1 >= questionsRef.current.length ? 0 : idx + 1));
          setChosenIdx(null);
          setRevealAnswer(false);
          setTimeLeft(QUESTION_TIME_SEC);
          setIsTransitioning(false);
          setIsSwapping(true);
          window.setTimeout(() => setIsSwapping(false), 160);
          setRationaleMsg({
            prefix: 'Arena Siap:',
            body: `Pilih jawaban paling tepat sebelum waktu habis (${QUESTION_TIME_SEC} detik).`,
          });
        }
      }, 1250);
    },
    [
      clearArenaTimers,
      concludeMatch,
      lifetime.bestCombo,
      matchReview,
      p1Combo,
      p1Hp,
      p1Score,
      p2Combo,
      p2Hp,
      p2Score,
      showCombatBanner,
      soundOn,
      triggerFighterVisual,
    ]
  );

  const handleTimeOut = useCallback(() => {
    if (isTransitioningRef.current || matchEndedRef.current) return;
    const q = questionsRef.current[qIndexRef.current];

    isTransitioningRef.current = true;
    setIsTransitioning(true);
    clearArenaTimers();

    setP1Combo(0);
    setP2Combo(0);
    setChosenIdx(-1);
    setRevealAnswer(true);

    let nextReview = matchReview;
    if (q) {
      nextReview = [
        ...matchReview,
        {
          prompt: q.prompt,
          correctText: q.options[q.correct],
          chosenText: 'Waktu Habis',
          rationale: q.rationale,
          who: 'DRAW',
          ok: false,
        },
      ];
      setMatchReview(nextReview);
      setRationaleMsg({
        prefix: 'Waktu Habis!',
        body: `Jawaban benar: ${q.options[q.correct]} — ${q.rationale}`,
      });
    }

    playArcadeSfx('miss', soundOn);
    showCombatBanner(
      'WAKTU HABIS!',
      'Kedua petarung seri pada soal ini. Lanjut ronde berikut!',
      'tone-miss'
    );

    const someoneKo = p1Hp <= 0 || p2Hp <= 0;
    const reachedEnd = roundRef.current >= MAX_ROUNDS;

    nextQTimerRef.current = window.setTimeout(() => {
      if (someoneKo || reachedEnd) {
        concludeMatch(p1Hp, p2Hp, p1Score, p2Score, lifetime.bestCombo, nextReview);
      } else {
        setRoundNumber((r) => r + 1);
        setQIndex((idx) => (idx + 1 >= questionsRef.current.length ? 0 : idx + 1));
        setChosenIdx(null);
        setRevealAnswer(false);
        setTimeLeft(QUESTION_TIME_SEC);
        setIsTransitioning(false);
        setIsSwapping(true);
        window.setTimeout(() => setIsSwapping(false), 160);
        setRationaleMsg({
          prefix: 'Arena Siap:',
          body: `Pilih jawaban paling tepat sebelum waktu habis (${QUESTION_TIME_SEC} detik).`,
        });
      }
    }, 1250);
  }, [
    clearArenaTimers,
    concludeMatch,
    lifetime.bestCombo,
    matchReview,
    p1Hp,
    p1Score,
    p2Hp,
    p2Score,
    showCombatBanner,
    soundOn,
  ]);

  // Question countdown timer & CPU AI scheduler
  useEffect(() => {
    if (!session || mode === 'online' || showPersonalDashboard || matchEnded || isTransitioning || questions.length === 0) {
      return;
    }

    timerRef.current = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.setTimeout(() => handleTimeOut(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    if (mode === 'cpu') {
      const jitter = Math.floor((Math.random() - 0.5) * 900);
      const delay = Math.max(1300, cpuDelayMs + jitter);
      cpuTimerRef.current = window.setTimeout(() => {
        if (isTransitioningRef.current || matchEndedRef.current || modeRef.current !== 'cpu') {
          return;
        }
        const q = questionsRef.current[qIndexRef.current];
        if (!q) return;
        const chooseCorrect = Math.random() < 0.78;
        let choice = q.correct;
        if (!chooseCorrect) {
          const wrongs = [0, 1, 2, 3].filter((n) => n !== q.correct);
          choice = wrongs[Math.floor(Math.random() * wrongs.length)];
        }
        handleAnswer(2, choice);
      }, delay);
    }

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (cpuTimerRef.current !== null) {
        window.clearTimeout(cpuTimerRef.current);
        cpuTimerRef.current = null;
      }
    };
  }, [session, matchEnded, isTransitioning, roundNumber, mode, cpuDelayMs, questions.length, handleAnswer, handleTimeOut]);

  // Keyboard listener (A/S/D/F vs 1/2/3/4)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || !session || mode === 'online' || showPersonalDashboard || adminModalOpen || confirmRequest) return;
      const activeTag = document.activeElement?.tagName || '';
      if (activeTag === 'INPUT' || activeTag === 'SELECT' || activeTag === 'TEXTAREA') {
        return;
      }
      const key = (e.key || '').toLowerCase();
      const p1Map: Record<string, number> = { a: 0, s: 1, d: 2, f: 3 };
      const p2Map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };

      if (Object.prototype.hasOwnProperty.call(p1Map, key)) {
        e.preventDefault();
        handleAnswer(1, p1Map[key]);
      } else if (mode === 'pvp' && Object.prototype.hasOwnProperty.call(p2Map, key)) {
        e.preventDefault();
        handleAnswer(2, p2Map[key]);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [session, adminModalOpen, confirmRequest, mode, handleAnswer]);

  const restartMatch = useCallback(
    async (deckOverride?: DeckKey, driveListOverride?: QuestionItem[]) => {
      clearArenaTimers();
      setP1Hp(100);
      setP2Hp(100);
      setP1Combo(0);
      setP2Combo(0);
      setP1Score(0);
      setP2Score(0);
      setRoundNumber(1);
      setQIndex(0);
      setMatchEnded(false);
      matchEndedRef.current = false;
      setIsTransitioning(false);
      isTransitioningRef.current = false;
      setMatchReview([]);
      setChosenIdx(null);
      setRevealAnswer(false);
      setResultSavedToDrive(false);
      setTimeLeft(QUESTION_TIME_SEC);
      setRationaleMsg({
        prefix: 'Arena Siap:',
        body: `Pilih jawaban paling tepat sebelum waktu habis (${QUESTION_TIME_SEC} detik).`,
      });

      const loaded = await loadQuestionsSafe(deckOverride, driveListOverride);
      setQuestions(loaded);
      showCombatBanner('FIGHT!', 'Ronde baru dimulai — Cepat dan tepat!', 'tone-ko');
    },
    [clearArenaTimers, loadQuestionsSafe, showCombatBanner]
  );

  // Login Gate handlers
  const handleEnterWithDrive = useCallback(
    (personalId: string, playerName: string) => {
      setConfirmRequest({
        title: 'Catat Login Personal ID?',
        description: `Sesi masuk untuk ID "${personalId}" (${playerName}) akan dicatat ke sistem pencatatan cloud dan Dashboard Personal.`,
        confirmLabel: 'Catat & Masuk Arena',
        tone: 'primary',
        onConfirm: async () => {
          setDriveBusy(true);
          setDriveError(null);
          try {
            const token = getAccessToken();
            if (!token) throw new Error('Token Google tidak tersedia. Silakan masuk Google lagi.');

            let info = spreadsheetInfo;
            if (!info) {
              const existing = await findSpreadsheetInFolder(token, DEFAULT_DRIVE_FOLDER_ID);
              info = existing
                ? await inspectAndRepairSpreadsheet(token, existing.id)
                : await createDatabaseSpreadsheetInFolder(token, DEFAULT_DRIVE_FOLDER_ID);
              setSpreadsheetInfo(info);
            }

            const fetchedDriveQuestions = await fetchQuestionsFromSheet(token, info);
            setDriveQuestions(fetchedDriveQuestions);

            await appendLoginLogToSheet(token, info, {
              personalId,
              playerName,
              mode: mode === 'cpu' ? '1P vs CPU' : '2P Lokal',
              googleAccount: googleUser?.email || '-',
              eventType: 'LOGIN_MASUK',
            });

            const loadedPersonal = loadPersonalRecord(personalId, playerName);
            const updatedPersonal: PersonalDashboardRecord = {
              ...loadedPersonal,
              playerName: playerName || loadedPersonal.playerName,
              totalLogins: loadedPersonal.totalLogins + 1,
              lastLoginAt: new Date().toISOString(),
            };
            savePersonalRecord(updatedPersonal);
            setPersonalRecord(updatedPersonal);

            setSession({
              personalId,
              playerName,
              loggedInAt: new Date().toISOString(),
              syncMode: 'drive',
              loggedToSheet: true,
            });
            setShowPersonalDashboard(false);

            void loadPersonalDriveLogs(personalId, info);
            await restartMatch(deck, fetchedDriveQuestions);
          } catch (err) {
            setDriveError(
              err instanceof Error ? err.message : 'Gagal mencatat login.'
            );
            throw err;
          } finally {
            setDriveBusy(false);
          }
        },
      });
    },
    [deck, googleUser?.email, loadPersonalDriveLogs, mode, restartMatch, spreadsheetInfo]
  );

  const handleEnterLocal = useCallback(
    (personalId: string, playerName: string) => {
      const loadedPersonal = loadPersonalRecord(personalId, playerName);
      const updatedPersonal: PersonalDashboardRecord = {
        ...loadedPersonal,
        playerName: playerName || loadedPersonal.playerName,
        totalLogins: loadedPersonal.totalLogins + 1,
        lastLoginAt: new Date().toISOString(),
      };
      savePersonalRecord(updatedPersonal);
      setPersonalRecord(updatedPersonal);
      setPersonalDriveLogs([]);
      setShowPersonalDashboard(false);

      setSession({
        personalId,
        playerName,
        loggedInAt: new Date().toISOString(),
        syncMode: 'local',
        loggedToSheet: false,
      });
      void restartMatch(deck);
    },
    [deck, restartMatch]
  );

  const handleSaveMatchResultToDrive = useCallback(() => {
    if (!session) return;
    const correctCount = matchReview.filter((r) => r.ok).length;
    const accPct = matchReview.length > 0 ? Math.round((correctCount / matchReview.length) * 100) : 0;
    const winnerLabel =
      p1Hp > p2Hp || (p1Hp === p2Hp && p1Score > p2Score)
        ? 'RYU (P1) MENANG'
        : p2Hp > p1Hp || (p2Hp === p1Hp && p2Score > p1Score)
          ? 'KEN (P2) MENANG'
          : 'SERI';

    setConfirmRequest({
      title: 'Simpan Hasil Pertandingan ke Cloud?',
      description: `Skor P1 (${p1Score}) vs P2 (${p2Score}) untuk Personal ID "${session.personalId}" akan dicatat ke riwayat cloud.`,
      confirmLabel: 'Simpan Skor',
      tone: 'primary',
      onConfirm: async () => {
        const token = getAccessToken();
        if (!token) throw new Error('Sesi Google tidak aktif. Hubungkan akun Google terlebih dahulu.');
        let info = spreadsheetInfo;
        if (!info) {
          const existing = await findSpreadsheetInFolder(token, DEFAULT_DRIVE_FOLDER_ID);
          info = existing
            ? await inspectAndRepairSpreadsheet(token, existing.id)
            : await createDatabaseSpreadsheetInFolder(token, DEFAULT_DRIVE_FOLDER_ID);
          setSpreadsheetInfo(info);
        }
        await appendLoginLogToSheet(token, info, {
          personalId: session.personalId,
          playerName: session.playerName,
          mode: mode === 'cpu' ? '1P vs CPU' : '2P Lokal',
          googleAccount: googleUser?.email || '-',
          eventType: 'HASIL_PERTANDINGAN',
          p1Score,
          p2Score,
          accuracy: `${accPct}%`,
          result: winnerLabel,
        });
        setResultSavedToDrive(true);
        setPersonalRecord((prev) => {
          if (!prev || prev.history.length === 0) return prev;
          const [latest, ...rest] = prev.history;
          const updated: PersonalDashboardRecord = {
            ...prev,
            history: [{ ...latest, syncedToDrive: true }, ...rest],
          };
          savePersonalRecord(updated);
          return updated;
        });
        void loadPersonalDriveLogs(session.personalId, info);
      },
    });
  }, [googleUser?.email, loadPersonalDriveLogs, matchReview, mode, p1Hp, p1Score, p2Hp, p2Score, session, spreadsheetInfo]);

  const currentQuestion = questions[qIndex] || null;
  const accuracyPct = useMemo(() => {
    if (matchReview.length === 0) return 0;
    const okCount = matchReview.filter((r) => r.ok).length;
    return Math.round((okCount / matchReview.length) * 100);
  }, [matchReview]);

  const koWinnerText = useMemo(() => {
    if (p1Hp > p2Hp || (p1Hp === p2Hp && p1Score > p2Score)) return 'K.O.! RYU (P1) MENANG!';
    if (p2Hp > p1Hp || (p2Hp === p1Hp && p2Score > p1Score)) return 'K.O.! KEN (P2) MENANG!';
    return 'SERI! DOUBLE K.O.';
  }, [p1Hp, p1Score, p2Hp, p2Score]);

  return (
    <main className="arcade-shell">
      {/* Top Arcade Header */}
      <header className="arcade-header">
        <div className="brand-block">
          <span className="kicker">ARCADE EDITION • ENGLISH GRADE SEVEN</span>
          <h1 className="brand-title">
            GRAMMAR<span className="accent-p1">CLASH</span>{' '}
            <span className="accent-p2">HOLISTIC</span>
          </h1>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className={`status-pill is-clickable ${sourceStatus.tone}`}
            onClick={() => {
              setAdminInitialTab('questions');
              setAdminModalOpen(true);
            }}
            title="Klik untuk membuka Panel Bank Soal & Upload Excel (Guru/Admin)"
          >
            {sourceStatus.pill} • BUKA BANK SOAL
          </button>

          {session && (
            <>
              <button
                type="button"
                className={`btn-arcade ${showPersonalDashboard ? 'is-active' : ''}`}
                onClick={() => setShowPersonalDashboard((v) => !v)}
              >
                Dashboard Personal
              </button>
              <button
                type="button"
                className={`btn-arcade ${mode === 'online' ? 'is-primary' : ''}`}
                onClick={() => {
                  setShowPersonalDashboard(false);
                  if (mode === 'online') {
                    setMode('pvp');
                    void restartMatch();
                  } else {
                    clearArenaTimers();
                    setMode('online');
                  }
                }}
              >
                {mode === 'online' ? 'Keluar Arena Online' : 'Arena Online (MMORPG)'}
              </button>
              {mode !== 'online' && (
                <button
                  type="button"
                  className={`btn-arcade ${mode === 'cpu' ? 'is-active' : ''}`}
                  onClick={() => {
                    const nextMode: GameMode = mode === 'pvp' ? 'cpu' : 'pvp';
                    setMode(nextMode);
                    void restartMatch();
                  }}
                >
                  {mode === 'cpu' ? 'Mode: 1P vs CPU' : 'Mode: 2P Lokal'}
                </button>
              )}
              <button
                type="button"
                className={`btn-arcade ${soundOn ? 'is-active' : ''}`}
                onClick={() => setSoundOn((s) => !s)}
              >
                {soundOn ? 'Suara: ON' : 'Suara: OFF'}
              </button>
              <button
                type="button"
                className="btn-arcade"
                onClick={() => setSettingsOpen((o) => !o)}
                aria-expanded={settingsOpen}
              >
                Pengaturan
              </button>
              <button
                type="button"
                className="btn-arcade is-active"
                onClick={() => {
                  setAdminInitialTab('excel');
                  setAdminModalOpen(true);
                }}
              >
                Panel Admin
              </button>
              {mode !== 'online' && (
                <button
                  type="button"
                  className="btn-arcade is-primary"
                  onClick={() => void restartMatch()}
                >
                  Tanding Ulang
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {/* Active Player Session & Personal Summary Strip */}
      {session && (
        <div className="session-strip">
          <div className="session-strip-left">
            <span className={`status-pill ${session.syncMode === 'drive' ? 'is-ok' : 'is-fallback'}`}>
              {session.syncMode === 'drive' ? 'CLOUD TERCATAT' : 'MODE LOKAL'}
            </span>
            <span>
              ID: <strong>{session.personalId}</strong> ({session.playerName})
            </span>
            {personalRecord && (
              <div className="personal-mini-pills">
                <span className="fighter-tag">Login: {personalRecord.totalLogins}x</span>
                <span className="fighter-tag">Main: {personalRecord.matchesPlayed}</span>
                <span className="fighter-tag">Menang: {personalRecord.wins}</span>
                <span className="fighter-tag">Skor Terbaik: {personalRecord.bestScore}</span>
              </div>
            )}
          </div>
          <div className="ko-header-actions">
            <button
              type="button"
              className="btn-arcade btn-mini is-active"
              onClick={() => setShowPersonalDashboard((v) => !v)}
            >
              {showPersonalDashboard ? 'Tutup Dashboard' : 'Lihat Dashboard Personal'}
            </button>
            <button
              type="button"
              className="btn-arcade btn-mini"
              onClick={() => {
                clearArenaTimers();
                setSession(null);
              }}
            >
              Ganti Personal ID
            </button>
          </div>
        </div>
      )}

      {/* Login Gate OR Personal Dashboard OR Game Arena */}
      {!session ? (
        <LoginGate
          googleUser={googleUser}
          hasToken={hasToken}
          spreadsheetInfo={spreadsheetInfo}
          driveError={driveError}
          isBusy={driveBusy}
          initialPersonalId=""
          initialPlayerName=""
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleLogout={handleGoogleLogout}
          onEnterWithDrive={handleEnterWithDrive}
          onEnterLocal={handleEnterLocal}
          onOpenAdminPanel={() => {
            setAdminInitialTab('questions');
            setAdminModalOpen(true);
          }}
        />
      ) : showPersonalDashboard && personalRecord ? (
        <PersonalDashboard
          record={personalRecord}
          driveLogs={personalDriveLogs}
          isLoadingDriveLogs={loadingPersonalLogs}
          hasDriveConnection={hasToken && Boolean(spreadsheetInfo)}
          onRefreshDriveLogs={() => {
            if (session) void loadPersonalDriveLogs(session.personalId);
          }}
          onClose={() => setShowPersonalDashboard(false)}
        />
      ) : mode === 'online' ? (
        <OnlineArenaMode
          personalId={session.personalId}
          playerName={session.playerName}
          wins={personalRecord?.wins || 0}
          matches={personalRecord?.matchesPlayed || 0}
          deck={deck}
          soundOn={soundOn}
          onOnlineMatchComplete={(summary) => {
            setLifetime((prev) => {
              const next: LifetimeStats = {
                matches: prev.matches + 1,
                p1Wins: prev.p1Wins + (summary.outcome === 'MENANG' ? 1 : 0),
                p2Wins: prev.p2Wins + (summary.outcome === 'KALAH' ? 1 : 0),
                bestCombo: prev.bestCombo,
              };
              saveLifetimeStats(next);
              return next;
            });

            setPersonalRecord((prev) => {
              if (!prev) return prev;
              const entry: PersonalMatchEntry = {
                id: `m_on_${Date.now().toString(36)}`,
                timestamp: new Date().toISOString(),
                mode: 'MMORPG Online',
                deck: summary.deck,
                p1Score: summary.yourScore,
                p2Score: summary.opponentScore,
                accuracy: summary.accuracy,
                result: summary.outcome,
                syncedToDrive: false,
              };
              const next: PersonalDashboardRecord = {
                ...prev,
                matchesPlayed: prev.matchesPlayed + 1,
                wins: prev.wins + (summary.outcome === 'MENANG' ? 1 : 0),
                losses: prev.losses + (summary.outcome === 'KALAH' ? 1 : 0),
                draws: prev.draws + (summary.outcome === 'SERI' ? 1 : 0),
                bestScore: Math.max(prev.bestScore, summary.yourScore),
                totalAccuracySum: prev.totalAccuracySum + summary.accuracy,
                history: [entry, ...prev.history].slice(0, 30),
              };
              savePersonalRecord(next);
              return next;
            });
          }}
          onExitOnline={() => {
            setMode('pvp');
            void restartMatch();
          }}
        />
      ) : (
        <>
          {/* Collapsible Settings Drawer (Player choices only — Question input is Admin-only) */}
          {settingsOpen && (
            <section className="config-drawer" aria-label="Pengaturan Pertandingan">
              <div className="field-group">
                <label htmlFor="select-deck" className="field-label">
                  Paket Soal (Materi ENGLISH GRADE SEVEN)
                </label>
                <select
                  id="select-deck"
                  className="arcade-select"
                  value={deck}
                  onChange={(e) => {
                    const nextDeck = e.target.value as DeckKey;
                    setDeck(nextDeck);
                    void restartMatch(nextDeck);
                  }}
                >
                  <option value="all">
                    Semua Materi ({FALLBACK_QUESTIONS.length + driveQuestions.length} Soal)
                  </option>
                  <option value="custom">
                    Khusus Soal Inputan Admin ({driveQuestions.length} Soal)
                  </option>
                  <option value="food">Food &amp; Quantifiers (Unit 2)</option>
                  <option value="tech">Tech &amp; Present Continuous (Unit 3)</option>
                  <option value="world">Big World &amp; Comparatives (Unit 4)</option>
                  <option value="reading">Reading &amp; Evaluasi HOTS</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="select-cpu-speed" className="field-label">
                  Kecepatan CPU (Mode 1P vs AI)
                </label>
                <select
                  id="select-cpu-speed"
                  className="arcade-select"
                  value={String(cpuDelayMs)}
                  onChange={(e) => setCpuDelayMs(Number(e.target.value) || 3400)}
                >
                  <option value="5200">Santai (5.2 detik)</option>
                  <option value="3400">Normal (3.4 detik)</option>
                  <option value="2100">Arcade Pro (2.1 detik)</option>
                </select>
              </div>

              <div
                className={`fetch-feedback ${sourceStatus.isWarn ? 'is-warn' : ''}`}
                role="status"
                aria-live="polite"
              >
                {sourceStatus.feedback}
              </div>
            </section>
          )}

          {/* Fighter HUD */}
          <section className="fighter-hud" aria-label="Status Pertarungan Pemain">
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
                    RYU <span className="fighter-tag">P1 • ASDF</span>
                  </h2>
                  <span className="hp-numeric">{p1Hp} HP</span>
                </div>
                <div
                  className="hp-bar-track"
                  role="progressbar"
                  aria-label="HP Pemain 1 Ryu"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={p1Hp}
                >
                  <div className="hp-trail" style={{ width: `${p1Hp}%` }} />
                  <div
                    className={`hp-fill ${p1Hp <= 25 ? 'is-critical' : ''}`}
                    style={{ width: `${p1Hp}%` }}
                  />
                  <div className="hp-segments" />
                </div>
                <div className="combo-row">
                  <span className={`combo-badge ${p1Combo >= 2 ? 'is-hot' : ''}`}>
                    {p1Combo >= 3 ? `SUPER x${p1Combo}` : `COMBO x${p1Combo}`}
                  </span>
                  <span className="score-readout">SKOR: {p1Score}</span>
                </div>
              </div>
            </article>

            <div className="hud-center">
              <span className="round-label">
                SOAL {Math.min(roundNumber, MAX_ROUNDS)} / {MAX_ROUNDS}
              </span>
              <div
                className={`timer-display ${timeLeft <= 5 ? 'is-urgent' : ''}`}
                aria-label="Sisa waktu soal"
              >
                {timeLeft}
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
                      {mode === 'cpu' ? 'CPU AI' : 'P2 • 1234'}
                    </span>{' '}
                    KEN
                  </h2>
                  <span className="hp-numeric">{p2Hp} HP</span>
                </div>
                <div
                  className="hp-bar-track"
                  role="progressbar"
                  aria-label="HP Pemain 2 Ken"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={p2Hp}
                >
                  <div className="hp-trail" style={{ width: `${p2Hp}%` }} />
                  <div
                    className={`hp-fill ${p2Hp <= 25 ? 'is-critical' : ''}`}
                    style={{ width: `${p2Hp}%` }}
                  />
                  <div className="hp-segments" />
                </div>
                <div className="combo-row">
                  <span className={`combo-badge ${p2Combo >= 2 ? 'is-hot' : ''}`}>
                    {p2Combo >= 3 ? `SUPER x${p2Combo}` : `COMBO x${p2Combo}`}
                  </span>
                  <span className="score-readout">SKOR: {p2Score}</span>
                </div>
              </div>
              <div className="avatar-frame" aria-hidden="true">
                <KenAvatar />
              </div>
            </article>
          </section>

          {/* Floating Combat Hit Banner */}
          {banner && (
            <div
              key={banner.key}
              className={`combat-hit-banner is-visible ${banner.tone}`}
              role="status"
              aria-live="polite"
            >
              <div className="banner-move">{banner.move}</div>
              <div className="banner-detail">{banner.detail}</div>
            </div>
          )}

          {/* Question & Command Stage */}
          <section className="arena-stage-wrap" aria-label="Arena Soal dan Kontrol Pertarungan">
            <div className={`question-stage ${isSwapping ? 'is-swapping' : ''}`}>
              <div className="question-meta">
                <span className="topic-badge">
                  {currentQuestion?.topic || 'MEMUAT MATERI…'}
                  {currentQuestion?.source === 'drive' ? ' • DRIVE' : ''}
                </span>
                <span className="progress-text">
                  {mode === 'cpu'
                    ? 'Klik opsi atau tekan A / S / D / F untuk menyerang!'
                    : 'P1 (A/S/D/F) vs P2 (1/2/3/4) — Siapa cepat & tepat!'}
                </span>
              </div>

              <p className="question-prompt">
                {currentQuestion?.prompt || 'Mempersiapkan arena GrammarClash…'}
              </p>

              <div className="options-display-grid">
                {(currentQuestion?.options || ['Memuat…', 'Memuat…', 'Memuat…', 'Memuat…']).map(
                  (optText, idx) => {
                    const isCorrectCard = revealAnswer && currentQuestion && idx === currentQuestion.correct;
                    const isWrongCard =
                      revealAnswer &&
                      currentQuestion &&
                      chosenIdx === idx &&
                      chosenIdx !== currentQuestion.correct;
                    return (
                      <button
                        key={idx}
                        type="button"
                        className={`option-card ${mode === 'cpu' ? 'is-clickable' : ''} ${
                          isCorrectCard ? 'is-correct-reveal' : ''
                        } ${isWrongCard ? 'is-wrong-reveal' : ''}`}
                        onClick={() => {
                          if (mode === 'cpu') handleAnswer(1, idx);
                        }}
                      >
                        <span className="option-index-badge">{idx + 1}</span>
                        <span>{optText}</span>
                      </button>
                    );
                  }
                )}
              </div>

              <div className="rationale-bar">
                <span>
                  <strong>{rationaleMsg.prefix}</strong> {rationaleMsg.body}
                </span>
              </div>
            </div>

            {/* 3D Keycap Command Decks */}
            <div className="command-decks">
              <div className="deck-panel p1" role="group" aria-label="Kontrol Pemain 1 Ryu">
                <div className="deck-header">
                  <span>Panel P1 • RYU (Keyboard: A, S, D, F)</span>
                  <span>SIAP SERANG</span>
                </div>
                <div className="keycaps-grid">
                  {P1_KEYS.map((keyChar, idx) => (
                    <button
                      key={keyChar}
                      type="button"
                      className={`keycap-btn ${pressedBtn === `1-${idx}` ? 'is-pressed' : ''}`}
                      disabled={isTransitioning || matchEnded}
                      onClick={() => handleAnswer(1, idx)}
                    >
                      <span className="keycap-3d">{keyChar}</span>
                      <span className="keycap-option-text">
                        {currentQuestion?.options[idx] || '-'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="deck-panel p2" role="group" aria-label="Kontrol Pemain 2 Ken">
                <div className="deck-header">
                  <span>
                    {mode === 'cpu'
                      ? 'Panel P2 • KEN (Mode CPU Otomatis)'
                      : 'Panel P2 • KEN (Keyboard: 1, 2, 3, 4)'}
                  </span>
                  <span>{mode === 'cpu' ? 'BOT AKTIF' : 'SIAP SERANG'}</span>
                </div>
                <div className="keycaps-grid">
                  {P2_KEYS.map((keyChar, idx) => (
                    <button
                      key={keyChar}
                      type="button"
                      className={`keycap-btn ${pressedBtn === `2-${idx}` ? 'is-pressed' : ''}`}
                      disabled={mode === 'cpu' || isTransitioning || matchEnded}
                      onClick={() => handleAnswer(2, idx)}
                    >
                      <span className="keycap-3d">{keyChar}</span>
                      <span className="keycap-option-text">
                        {currentQuestion?.options[idx] || '-'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Post-Match K.O. Summary */}
            {matchEnded && (
              <section className="ko-overlay-panel" aria-label="Hasil Pertandingan">
                <div className="ko-header">
                  <div>
                    <span className="kicker">PERTANDINGAN SELESAI</span>
                    <h2 className="ko-title">{koWinnerText}</h2>
                  </div>
                  <div className="ko-header-actions">
                    {hasToken && (
                      <button
                        type="button"
                        className="btn-arcade is-active"
                        disabled={resultSavedToDrive}
                        onClick={handleSaveMatchResultToDrive}
                      >
                        {resultSavedToDrive
                          ? 'Skor Tersimpan di Drive'
                          : 'Simpan Skor ke Google Drive'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-arcade is-primary"
                      onClick={() => void restartMatch()}
                    >
                      Main Ronde Baru
                    </button>
                  </div>
                </div>

                <div className="stats-summary-grid">
                  <div className="stat-tile">
                    <span className="stat-tile-label">Kemenangan P1 (Ryu)</span>
                    <span className="stat-tile-val">{lifetime.p1Wins}</span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-tile-label">Kemenangan P2 (Ken)</span>
                    <span className="stat-tile-val">{lifetime.p2Wins}</span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-tile-label">Combo Terbaik</span>
                    <span className="stat-tile-val">{lifetime.bestCombo}x</span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-tile-label">Akurasi Ronde Ini</span>
                    <span className="stat-tile-val">{accuracyPct}%</span>
                  </div>
                </div>

                <div className="review-list">
                  {matchReview.map((item, i) => (
                    <div key={i} className={`review-item ${item.ok ? '' : 'is-miss'}`}>
                      <div>
                        <strong>
                          #{i + 1} ({item.who})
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
        </>
      )}

      {/* Footer */}
      <footer className="arcade-footer">
        <span>GrammarClashHolistic • ENGLISH GRADE SEVEN</span>
        <span>
          Rekor Tersimpan: {lifetime.matches} Pertandingan (P1 {lifetime.p1Wins} - P2{' '}
          {lifetime.p2Wins})
        </span>
      </footer>

      {/* Admin Question Input Modal */}
      <AdminPanelModal
        isOpen={adminModalOpen}
        initialTab={adminInitialTab}
        onClose={() => setAdminModalOpen(false)}
        googleUser={googleUser}
        hasToken={hasToken}
        spreadsheetInfo={spreadsheetInfo}
        driveQuestions={driveQuestions}
        onGoogleSignIn={handleGoogleSignIn}
        onEnsureSpreadsheet={ensureSpreadsheetWithConfirm}
        onRefreshDriveQuestions={async (info) => {
          const updated = await refreshDriveQuestions(info);
          if (session) {
            const loaded = await loadQuestionsSafe(deck, updated);
            setQuestions(loaded);
          }
        }}
        onRequestConfirm={setConfirmRequest}
      />

      {/* Explicit Confirmation Dialog for Workspace Mutations */}
      <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />
    </main>
  );
}
