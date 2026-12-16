import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Backpack,
  BookOpen,
  Check,
  ChevronDown,
  CloudRain,
  Coins,
  Compass,
  Crown,
  DoorOpen,
  Eye,
  EyeOff,
  Fish,
  Flame,
  Gavel,
  Gem,
  Hammer,
  Hand,
  Heart,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Map,
  Maximize,
  Maximize2,
  Menu,
  MessageSquare,
  Minimize,
  Minimize2,
  Moon,
  Move,
  Package,
  Pickaxe,
  Repeat,
  Rocket,
  ScrollText,
  Send,
  ShieldCheck,
  Skull,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Square,
  Store,
  Sun,
  Sunset,
  Swords,
  ThumbsUp,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Warehouse,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { AudioMixerPanel } from './AudioMixerPanel';
import { DualTradeDesk } from './DualTradeDesk';
import {
  ACCESSORIES,
  ARMORS,
  CAVE_DEFINITIONS,
  COIN_EXCHANGE_OFFERS,
  COIN_MILESTONES,
  CRAFTING_RECIPES,
  DISCOVERY_EXPERIMENTS,
  ELEMENTAL_SKILLS,
  ERA_COLORS,
  ERA_LABELS,
  ERA_ORDER,
  ERA_TITLES,
  evaluateSkillAvailability,
  FISH_SPECIES,
  getBestFishingRod,
  getCaveBossSpec,
  getCaveDefinition,
  getPlayerEra,
  getRawItemSourceHint,
  getToolHarvestBonus,
  HOME_BLUEPRINTS,
  resolveCraftTargetForItem,
  ITEMS,
  MAX_MINING_LEVEL,
  MINING_ORE_TIERS,
  miningLevelFromXp,
  miningXpForLevel,
  computeAccessoryAttackBonus,
  computeEffectiveMaxHealth,
  computeTotalDefense,
  RANDOM_ACCESSORY_FORGES,
  rollCaveMiningYield,
  rollRandomCraftedAccessory,
  scoreAccessoryRoll,
  STORY_CHAPTERS,
  TECHNOLOGIES,
  TOOL_ORDER,
  VEHICLE_BLUEPRINTS,
  WEAPONS,
  WILD_BEAST_SPECIES,
  type AccessoryBonusRoll,
  type CoinExchangeOffer,
  type CraftingRecipe,
  type ElementalSkillId,
  type PlayerProfile,
  type RolledAccessoryResult,
  type StoryChapter,
  type StoryChoice,
  type StrangeFishId,
  type Technology,
  type WildBeastId,
} from '../gameData';
import {
  WorldScene,
  type AutoActionMode,
  type ResourceType,
  type SkillType,
  type WeatherMode,
  type WorldHudSnapshot,
  type WorldPlayer,
  type WorldSceneHandle,
} from './WorldScene';
import { useWorldSocial, type ChatChannel } from '../hooks/useWorldSocial';
import { useGameAudio } from '../hooks/useGameAudio';
import { serverApiUrl } from '../services/serverApi';
import { RESOURCE_NAMES } from './worldModels';
import {
  CAVE_PORTALS,
  isInRiver,
  resolveRespawnSavePoint,
  riverCenterZ,
  type CaveId,
  wrapCoord,
  wrapDelta,
  wrappedDistance,
} from '../utils/worldMath';

const STORAGE_KEY = 'techonline_earth_profiles_v2';
const ACTIVE_KEY = 'techonline_earth_active_v2';
const ACTIVE_TOKEN_KEY = 'techonline_earth_token_v2';
const DOCK_OFFSET_KEY = 'techonline_dock_offset_v1';
const HUD_OFFSETS_KEY = 'techonline_hud_offsets_v1';

type HudPanelId = 'topLeft' | 'topRight' | 'bottomLeft' | 'dock' | 'tradeAlert' | 'inspect';
type HudOffsets = Record<HudPanelId, { x: number; y: number }>;

const DEFAULT_HUD_OFFSETS: HudOffsets = {
  topLeft: { x: 0, y: 0 },
  topRight: { x: 0, y: 0 },
  bottomLeft: { x: 0, y: 0 },
  dock: { x: 0, y: 0 },
  tradeAlert: { x: 0, y: 0 },
  inspect: { x: 0, y: 0 },
};

type TabKey = 'dunia' | 'tempa' | 'peradaban' | 'alam' | 'bursa' | 'rumah';
type CraftFilter = 'semua' | 'alat' | 'olahan' | 'komponen' | 'konsumsi' | 'senjata' | 'pakaian' | 'asesoris';

function createFarmPlots(): PlayerProfile['farmPlots'] {
  return [
    { id: 'plot-1', stage: 'empty' },
    { id: 'plot-2', stage: 'empty' },
    { id: 'plot-3', stage: 'empty' },
    { id: 'plot-4', stage: 'empty' },
  ];
}

function generateAccountSecret(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${crypto.randomUUID()}-${crypto.randomUUID()}`;
  }
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

// Start strictly from ZERO in Darkness (Era Kegelapan)
function createProfile(id: string, name: string): PlayerProfile {
  const now = new Date().toISOString();
  return {
    id,
    name,
    accountSecret: generateAccountSecret(),
    level: 1,
    xp: 0,
    coins: 0,
    unlockedTechs: [],
    inventory: {},
    vault: {},
    discoveredExperiments: [],
    discoveredFish: [],
    discoveredBeasts: [],
    miningLevel: 1,
    miningXp: 0,
    discoveredOres: [],
    completedStories: [],
    homeTier: 0,
    homePos: null,
    ownedVehicles: [],
    activeVehicle: null,
    completedDiscoveries: 0,
    health: 100,
    maxHealth: 100,
    stamina: 100,
    maxStamina: 100,
    equippedWeapon: 'tangan-kosong',
    equippedArmor: 'kain-lusuh',
    equippedAccessory: 'tanpa-asesoris',
    accessoryRolls: {},
    equippedTool: 'tangan',
    torchLit: false,
    farmPlots: createFarmPlots(),
    createdAt: now,
    lastSavedAt: now,
  };
}

function safeGetStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or iframe privacy restrictions
  }
}

function safeRemoveStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage restriction
  }
}

function safeGetSessionStorage(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetSessionStorage(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or iframe privacy restrictions
  }
}

function safeRemoveSessionStorage(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage restriction
  }
}

function normalizePersonalId(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 30);
}

function loadProfiles(): Record<string, PlayerProfile> {
  try {
    const raw = safeGetStorage(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<PlayerProfile>>;
    const normalized: Record<string, PlayerProfile> = {};
    for (const [rawKey, saved] of Object.entries(parsed)) {
      if (!saved || typeof saved !== 'object') continue;
      const cleanId = normalizePersonalId(String(saved.id || rawKey));
      if (!cleanId) continue;
      const candidate: PlayerProfile = {
        ...createProfile(cleanId, saved.name || cleanId),
        ...saved,
        id: cleanId,
        accountSecret:
          typeof saved.accountSecret === 'string' && saved.accountSecret.length >= 16
            ? saved.accountSecret
            : generateAccountSecret(),
        farmPlots: saved.farmPlots || createFarmPlots(),
        inventory: saved.inventory || {},
        vault: saved.vault || {},
        unlockedTechs: saved.unlockedTechs || [],
        discoveredExperiments: saved.discoveredExperiments || [],
        discoveredFish: saved.discoveredFish || [],
        discoveredBeasts: saved.discoveredBeasts || [],
        miningLevel: typeof saved.miningLevel === 'number' ? Math.max(1, saved.miningLevel) : 1,
        miningXp: typeof saved.miningXp === 'number' ? Math.max(0, saved.miningXp) : 0,
        discoveredOres: saved.discoveredOres || [],
        completedStories: saved.completedStories || [],
        ownedVehicles: saved.ownedVehicles || [],
        equippedAccessory: saved.equippedAccessory || 'tanpa-asesoris',
        accessoryRolls: saved.accessoryRolls || {},
      };
      candidate.maxHealth = computeEffectiveMaxHealth(
        candidate.equippedArmor,
        candidate.equippedAccessory,
        candidate.accessoryRolls,
      );
      candidate.health = Math.min(candidate.maxHealth, Math.max(1, candidate.health || candidate.maxHealth));
      const existing = normalized[cleanId];
      if (
        !existing ||
        new Date(candidate.lastSavedAt || 0).getTime() >= new Date(existing.lastSavedAt || 0).getTime()
      ) {
        normalized[cleanId] = candidate;
      }
    }
    return normalized;
  } catch {
    return {};
  }
}

function loadSavedHudOffsets(): HudOffsets {
  const next: HudOffsets = {
    ...DEFAULT_HUD_OFFSETS,
  };
  try {
    const raw = safeGetStorage(HUD_OFFSETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<HudPanelId, { x?: number; y?: number }>>;
      (Object.keys(next) as HudPanelId[]).forEach((panelId) => {
        const entry = parsed[panelId];
        if (entry && typeof entry.x === 'number' && Number.isFinite(entry.x) && typeof entry.y === 'number' && Number.isFinite(entry.y)) {
          next[panelId] = {
            x: Math.max(-1400, Math.min(1400, Math.round(entry.x))),
            y: Math.max(-900, Math.min(900, Math.round(entry.y))),
          };
        }
      });
      return next;
    }
    const legacyDock = safeGetStorage(DOCK_OFFSET_KEY);
    if (legacyDock) {
      const parsed = JSON.parse(legacyDock) as { x?: number; y?: number };
      if (typeof parsed.x === 'number' && Number.isFinite(parsed.x) && typeof parsed.y === 'number' && Number.isFinite(parsed.y)) {
        next.dock = {
          x: Math.max(-240, Math.min(240, Math.round(parsed.x))),
          y: Math.max(-420, Math.min(24, Math.round(parsed.y))),
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return next;
}

function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 160)) + 1;
}

function xpForLevel(level: number): number {
  return (level - 1) ** 2 * 160;
}

function formatCoins(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value);
}

function itemLabel(id: string): string {
  return (
    ITEMS[id]?.name ||
    WEAPONS.find((w) => w.id === id)?.name ||
    ARMORS.find((a) => a.id === id)?.name ||
    ACCESSORIES.find((acc) => acc.id === id)?.name ||
    id.replace(/_/g, ' ')
  );
}

function computeResourceScore(profile: PlayerProfile): number {
  const sumBucket = (bucket: Record<string, number>) =>
    Object.entries(bucket).reduce((acc, [id, qty]) => acc + (ITEMS[id]?.baseValue || 15) * qty, 0);
  return sumBucket(profile.inventory) + sumBucket(profile.vault) + profile.coins + profile.homeTier * 400 + profile.unlockedTechs.length * 180;
}

function FishSvgPreview({ fishId }: { fishId: string }) {
  const spec = FISH_SPECIES.find((f) => f.id === fishId) || FISH_SPECIES[0];
  const bodyFill = `#${spec.colorHex.toString(16).padStart(6, '0')}`;
  const finFill = `#${spec.accentHex.toString(16).padStart(6, '0')}`;
  return (
    <svg viewBox="0 0 120 64" className="fish-aquarium-svg" aria-hidden="true">
      <rect x="2" y="2" width="116" height="60" rx="9" fill="#071a1c" stroke="rgba(125,211,252,0.28)" />
      <circle cx="20" cy="18" r="2.2" fill="rgba(186,230,253,0.45)" />
      <circle cx="27" cy="13" r="1.4" fill="rgba(186,230,253,0.35)" />
      <circle cx="96" cy="20" r="2" fill="rgba(186,230,253,0.4)" />
      <path d="M16 58 Q26 42 32 58 M92 58 Q99 44 106 58" stroke="#1d6f5c" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <polygon points="34,33 20,23 24,33 20,43" fill={finFill} />
      <ellipse cx="60" cy="33" rx="25" ry="13" fill={bodyFill} />
      <path d="M48 21 L60 12 L68 21 Z" fill={finFill} />
      <path d="M44 33 Q58 28 73 33" stroke="rgba(255,255,255,0.45)" strokeWidth="2" fill="none" />
      <circle cx="75" cy="30" r="3" fill="#041012" />
      <circle cx="76" cy="29" r="1.1" fill="#ffffff" />
    </svg>
  );
}

function formatCountdownMs(msLeft: number): string {
  const totalSec = Math.max(0, Math.floor(msLeft / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function AppLogo() {
  return (
    <span className="brand-wordmark">
      <Zap size={18} />
      <span>TechOnline</span>
    </span>
  );
}

interface OnlineRosterEntry {
  personalId: string;
  playerName: string;
  era: string;
  level: number;
}

interface IdCheckStatus {
  personalId: string;
  registered: boolean;
  active: boolean;
  hasPin: boolean;
  playerName?: string | null;
}

interface EnterAccountResult {
  error: string | null;
  canTakeover?: boolean;
}

function LoginScreen({
  savedProfiles,
  initialError,
  isSubmitting,
  onEnter,
  onRemoveSaved,
}: {
  savedProfiles: PlayerProfile[];
  initialError: string;
  isSubmitting: boolean;
  onEnter: (opts: {
    mode: 'create' | 'login' | 'resume';
    id: string;
    name: string;
    pin: string;
    existingProfile?: PlayerProfile;
    forceTakeover?: boolean;
    previousSessionToken?: string;
  }) => Promise<EnterAccountResult>;
  onRemoveSaved: (id: string) => void;
}) {
  const [accountId, setAccountId] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [pin, setPin] = useState('');
  const [mode, setMode] = useState<'create' | 'login'>(savedProfiles.length > 0 ? 'login' : 'create');
  const [error, setError] = useState(initialError);
  const [takeoverTarget, setTakeoverTarget] = useState<{
    id: string;
    name: string;
    pin: string;
    existingProfile?: PlayerProfile;
  } | null>(null);
  const [onlineRoster, setOnlineRoster] = useState<OnlineRosterEntry[]>([]);
  const [idCheck, setIdCheck] = useState<IdCheckStatus | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setError(initialError);
  }, [initialError]);

  useEffect(() => {
    let cancelled = false;
    const fetchRoster = async () => {
      try {
        const res = await fetch(serverApiUrl('/api/auth/accounts'));
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { onlinePlayers?: OnlineRosterEntry[] };
        if (!cancelled && Array.isArray(data.onlinePlayers)) {
          setOnlineRoster(data.onlinePlayers);
        }
      } catch {
        // ignore transient network check
      }
    };
    void fetchRoster();
    const timer = window.setInterval(() => void fetchRoster(), 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const normalizedId = normalizePersonalId(accountId);
  const savedMatch = savedProfiles.find((p) => normalizePersonalId(p.id) === normalizedId) || null;
  const activeIdSet = useMemo(
    () => new Set(onlineRoster.map((p) => normalizePersonalId(p.personalId))),
    [onlineRoster],
  );
  const currentIdCheck =
    idCheck && normalizePersonalId(idCheck.personalId) === normalizedId ? idCheck : null;

  useEffect(() => {
    setIdCheck(null);
    if (normalizedId.length < 3) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(serverApiUrl(`/api/auth/check?id=${encodeURIComponent(normalizedId)}`));
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as IdCheckStatus;
        if (!cancelled) setIdCheck(data);
      } catch {
        // ignore
      }
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const id = normalizedId;
    const name = playerName.trim();
    const cleanPin = pin.trim();
    if (id.length < 3) {
      setError('ID Perintis minimal 3 karakter.');
      return;
    }
    if (/[<>"'`\\\x00-\x1f\x7f]/.test(id)) {
      setError('ID Perintis tidak boleh berisi simbol < > " \' \\.');
      return;
    }
    if (mode === 'create' && name.length < 2) {
      setError('Masukkan nama karakter minimal 2 karakter.');
      return;
    }
    if (cleanPin && cleanPin.length < 4) {
      setError('PIN Pemulihan minimal 4 karakter (atau kosongkan jika tidak ingin memakai PIN).');
      return;
    }
    setError('');
    setTakeoverTarget(null);
    const result = await onEnter({
      mode,
      id,
      name,
      pin: cleanPin,
      existingProfile: mode === 'login' ? savedMatch || undefined : undefined,
    });
    if (result.error) {
      setError(result.error);
      if (result.canTakeover) {
        setTakeoverTarget({
          id,
          name,
          pin: cleanPin,
          existingProfile: mode === 'login' ? savedMatch || undefined : undefined,
        });
      }
    }
  };

  const quickResume = async (saved: PlayerProfile) => {
    if (isSubmitting) return;
    setError('');
    setTakeoverTarget(null);
    const result = await onEnter({
      mode: 'login',
      id: saved.id,
      name: saved.name,
      pin: '',
      existingProfile: saved,
    });
    if (result.error) {
      setError(result.error);
      if (result.canTakeover) {
        setTakeoverTarget({
          id: saved.id,
          name: saved.name,
          pin: '',
          existingProfile: saved,
        });
      }
    }
  };

  const confirmTakeover = async () => {
    if (!takeoverTarget || isSubmitting) return;
    setError('');
    const result = await onEnter({
      mode: 'login',
      id: takeoverTarget.id,
      name: takeoverTarget.name,
      pin: takeoverTarget.pin,
      existingProfile: takeoverTarget.existingProfile,
      forceTakeover: true,
    });
    if (result.error) {
      setError(result.error);
    } else {
      setTakeoverTarget(null);
    }
  };

  return (
    <main className="login-page">
      <div className="login-grid">
        <section className="login-brand">
          <AppLogo />
          <div className="login-copy">
            <span className="eyebrow">Simulasi Peradaban & Ekologi · Tanpa NPC</span>
            <h1>Mulai dari Desa Damai,<br /><em>Jelajahi Bumi Nusantara.</em></h1>
            <p>
              Bermukim dengan aman di Desa Damai, pancing ikan-ikan aneh di telaga kolam dengan joran rakitanmu,
              teliti sains dan teknologi nyata hingga era surya, atau hadapi hewan buas di pegunungan berbahaya bersama pemain lain.
            </p>
          </div>

          <div className="era-trail" aria-label="Tahapan peradaban">
            <span>Kegelapan</span>
            <span>·</span>
            <span>Batu & Api</span>
            <span>·</span>
            <span>Agraria & Logam</span>
            <span>·</span>
            <span>Industri & Listrik</span>
            <span>·</span>
            <span>Digital & Ekologi</span>
          </div>

          <div className="rounded-lg border border-emerald-400/20 bg-[#0d1a16]/90 p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-300">
              <span>Perintis Sedang Online Sekarang</span>
              <span className="tabular-nums text-emerald-200/80">{onlineRoster.length} Aktif</span>
            </div>
            {onlineRoster.length === 0 ? (
              <p className="m-0 text-xs text-slate-400">
                Belum ada perintis aktif di dunia saat ini. Jadilah yang pertama masuk!
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {onlineRoster.map((plr) => (
                  <span
                    key={plr.personalId}
                    className="inline-flex items-center gap-1.5 rounded border border-emerald-400/25 bg-[#08110e] px-2 py-1 text-xs"
                  >
                    <strong className="text-slate-100">{plr.playerName}</strong>
                    <span className="tabular-nums text-emerald-300">({plr.personalId})</span>
                    <span className="text-slate-400">· Lv.{plr.level}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="login-card">
          <div className="login-card-head">
            <h2>{mode === 'create' ? 'Lahir di Dunia Baru' : 'Lanjutkan Perjalanan'}</h2>
            <p>
              {mode === 'create'
                ? 'Setiap perintis memulai dari nol di Era Kegelapan dengan tas kosong.'
                : 'Pilih akun dari riwayat perangkat ini atau masuk dari perangkat lain dengan ID & PIN.'}
            </p>
          </div>

          {savedProfiles.length > 0 && (
            <div className="mb-5 rounded-lg border border-emerald-400/20 bg-[#08110e] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                <span>Riwayat Akun di Perangkat Ini</span>
                <span className="tabular-nums text-slate-400">{savedProfiles.length} Tersimpan</span>
              </div>
              <div className="flex max-h-48 flex-col gap-2 overflow-y-auto pr-0.5">
                {savedProfiles.map((saved) => {
                  const isActiveElsewhere = activeIdSet.has(saved.id);
                  const savedEra = getPlayerEra(saved.unlockedTechs);
                  const lastTime = saved.lastSavedAt
                    ? new Date(saved.lastSavedAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '-';
                  return (
                    <div
                      key={saved.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-[#0f1c18] px-2.5 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <strong className="truncate text-slate-100">{saved.name}</strong>
                          <span className="tabular-nums font-bold text-emerald-300">{saved.id}</span>
                          {isActiveElsewhere && (
                            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                              Sedang Dipakai
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                          <span style={{ color: ERA_COLORS[savedEra] }}>{ERA_LABELS[savedEra]}</span>
                          <span>·</span>
                          <span className="tabular-nums">Lv.{saved.level}</span>
                          <span>·</span>
                          <span className="tabular-nums">{formatCoins(saved.coins)} Koin</span>
                          <span>·</span>
                          <span>{lastTime}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void quickResume(saved)}
                          className="rounded border border-emerald-400/40 bg-emerald-400/15 px-2.5 py-1 text-xs font-bold text-emerald-300 hover:bg-emerald-400/25 disabled:opacity-40"
                          title={isActiveElsewhere ? 'Cek sesi & masuk' : `Masuk sebagai ${saved.name}`}
                        >
                          {isActiveElsewhere ? 'Coba Masuk' : 'Masuk'}
                        </button>
                        {confirmDeleteId === saved.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onRemoveSaved(saved.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded border border-rose-400/40 bg-rose-500/20 px-2 py-1 text-[11px] font-bold text-rose-200"
                          >
                            Hapus?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(saved.id)}
                            className="rounded border border-white/10 p-1 text-slate-400 hover:border-rose-400/40 hover:text-rose-300"
                            aria-label={`Hapus riwayat ${saved.id} dari perangkat ini`}
                            title="Hapus dari riwayat perangkat ini"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mode-switch">
            <button
              type="button"
              className={mode === 'create' ? 'active' : ''}
              onClick={() => {
                setMode('create');
                setError('');
              }}
            >
              Karakter Baru
            </button>
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Masuk Akun
            </button>
          </div>

          <form onSubmit={(e) => void submit(e)}>
            <label htmlFor="account-id">ID Perintis</label>
            <div className="input-wrap">
              <Users size={17} />
              <input
                id="account-id"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
                placeholder="Contoh: TO-RENDI"
                maxLength={30}
                autoComplete="off"
              />
            </div>

            {normalizedId.length >= 3 && (currentIdCheck || savedMatch || activeIdSet.has(normalizedId)) && (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <p
                  className={`m-0 text-xs font-semibold ${
                    activeIdSet.has(normalizedId) || currentIdCheck?.active
                      ? 'text-rose-300'
                      : mode === 'create'
                        ? currentIdCheck?.registered || savedMatch
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                        : 'text-emerald-300'
                  }`}
                >
                  {activeIdSet.has(normalizedId) || currentIdCheck?.active
                    ? 'Akun ini sedang dipakai bermain sekarang — tidak bisa masuk bersamaan.'
                    : mode === 'create'
                      ? savedMatch
                        ? `ID ${savedMatch.id} sudah tersimpan di perangkat ini.`
                        : currentIdCheck?.registered
                          ? 'ID ini sudah terdaftar di server. Gunakan ID lain atau pindah ke tab Masuk Akun.'
                          : 'ID tersedia untuk karakter baru.'
                      : currentIdCheck?.registered || savedMatch
                        ? `Akun ${currentIdCheck?.playerName || savedMatch?.name || normalizedId} siap dimasuki${currentIdCheck?.hasPin && !savedMatch ? ' (pakai PIN)' : ''}.`
                        : 'ID lama belum ada di sesi server saat ini — klik Masuk Dunia untuk memulihkan / masuk.'}
                </p>
                {mode === 'create' && savedMatch && !activeIdSet.has(normalizedId) && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void quickResume(savedMatch)}
                    className="rounded border border-emerald-400/40 bg-emerald-400/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-400/25 disabled:opacity-40"
                  >
                    Lanjutkan Akun Ini
                  </button>
                )}
              </div>
            )}

            {mode === 'create' && (
              <>
                <label htmlFor="player-name">Nama Karakter</label>
                <div className="input-wrap">
                  <Sparkles size={17} />
                  <input
                    id="player-name"
                    value={playerName}
                    onChange={(event) => setPlayerName(event.target.value)}
                    placeholder="Nama yang tampil di dunia"
                    maxLength={24}
                    autoComplete="off"
                  />
                </div>
              </>
            )}

            <label htmlFor="account-pin">
              {mode === 'create'
                ? 'PIN Pemulihan (Opsional, 4–20 karakter)'
                : savedMatch
                  ? 'PIN Pemulihan (Opsional untuk perangkat ini)'
                  : 'PIN Pemulihan (Opsional, isi jika akun pernah diberi PIN)'}
            </label>
            <div className="input-wrap">
              <KeyRound size={17} />
              <input
                id="account-pin"
                type="password"
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                placeholder={
                  mode === 'create'
                    ? 'Kosongkan jika tidak perlu, atau isi 4+ karakter'
                    : savedMatch
                      ? 'Kosongkan jika langsung masuk dari perangkat ini'
                      : 'Isi PIN jika punya, atau kosongkan untuk akun lama'
                }
                maxLength={32}
                autoComplete="off"
              />
            </div>

            {error && (
              <div className="mt-3 flex flex-col gap-2">
                <p className="form-error m-0">{error}</p>
                {takeoverTarget && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void confirmTakeover()}
                    className="self-start rounded border border-amber-300/45 bg-amber-300/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-300/25 disabled:opacity-40"
                  >
                    Ambil Alih Sesi {takeoverTarget.id} ke Perangkat Ini
                  </button>
                )}
                {mode === 'create' &&
                  normalizedId.length >= 3 &&
                  (savedMatch || currentIdCheck?.registered || error.includes('sudah terdaftar') || error.includes('riwayat')) && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setMode('login');
                        setError('');
                        setTakeoverTarget(null);
                        void (async () => {
                          const res = await onEnter({
                            mode: 'login',
                            id: normalizedId,
                            name: playerName.trim(),
                            pin: pin.trim(),
                            existingProfile: savedMatch || undefined,
                          });
                          if (res.error) {
                            setError(res.error);
                            if (res.canTakeover) {
                              setTakeoverTarget({
                                id: normalizedId,
                                name: playerName.trim(),
                                pin: pin.trim(),
                                existingProfile: savedMatch || undefined,
                              });
                            }
                          }
                        })();
                      }}
                      className="self-start rounded border border-emerald-400/40 bg-emerald-400/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-400/25 disabled:opacity-40"
                    >
                      Masuk dengan ID {normalizedId} Saja
                    </button>
                  )}
              </div>
            )}

            <button type="submit" className="primary-button" disabled={isSubmitting}>
              {isSubmitting
                ? 'Memverifikasi Sesi...'
                : mode === 'create'
                  ? 'Masuk ke Era Kegelapan'
                  : 'Masuk Dunia'}
              <ArrowRight size={18} />
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

export function TechOnlineGame() {
  const [profiles, setProfiles] = useState<Record<string, PlayerProfile>>(loadProfiles);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [sessionToken, setSessionToken] = useState('');
  const [loginError, setLoginError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [newRecoveryPin, setNewRecoveryPin] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('dunia');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState('');

  // HUD & World controls
  const shellRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<WorldSceneHandle>(null);
  const isCompactScreen = typeof window !== 'undefined' && window.innerWidth <= 820;
  const isSmallPhone = typeof window !== 'undefined' && window.innerWidth <= 640;
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [isStageExpanded, setIsStageExpanded] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [infoMinimized, setInfoMinimized] = useState(isCompactScreen);
  const [radarMinimized, setRadarMinimized] = useState(isSmallPhone);
  const [vitalsMinimized, setVitalsMinimized] = useState(isSmallPhone);
  const [chatOpen, setChatOpen] = useState(!isCompactScreen);
  const [chatChannel, setChatChannel] = useState<ChatChannel>('dunia');
  const [chatInput, setChatInput] = useState('');
  const [timeMode, setTimeMode] = useState<'auto' | 'day' | 'dusk' | 'night'>('auto');
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('auto');
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [autoMode, setAutoMode] = useState<AutoActionMode>('manual');
  const [hudOffsets, setHudOffsets] = useState<HudOffsets>(() => loadSavedHudOffsets());
  const [draggingHud, setDraggingHud] = useState<HudPanelId | null>(null);
  const hudDragRef = useRef<{
    panelId: HudPanelId;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    minDx: number;
    maxDx: number;
    minDy: number;
    maxDy: number;
  } | null>(null);
  const [audioMixerOpen, setAudioMixerOpen] = useState(false);
  const [combatState, setCombatState] = useState<{ active: boolean; boss: boolean }>({
    active: false,
    boss: false,
  });
  const combatResetTimerRef = useRef<number | null>(null);
  const [selectedRemote, setSelectedRemote] = useState<WorldPlayer | null>(null);
  const [activeCaveId, setActiveCaveId] = useState<CaveId | null>(null);
  const activeCaveIdRef = useRef<CaveId | null>(null);
  activeCaveIdRef.current = activeCaveId;
  const [activeRaidBossLevel, setActiveRaidBossLevel] = useState<number>(1);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [partyNameInput, setPartyNameInput] = useState('Skuad Nusantara');
  const [partyCreateMode, setPartyCreateMode] = useState<'auto' | 'approval'>('auto');
  const [lootRecipientMap, setLootRecipientMap] = useState<Record<string, string>>({});
  const [worldHud, setWorldHud] = useState<WorldHudSnapshot>({
    playerX: 0,
    playerZ: 0,
    biomeName: 'Desa Damai Nusantara',
    zoneSafety: 'safe',
    zoneLabel: 'Desa Damai · Zona Aman',
    nearestLabel: null,
    nearestPondName: 'Telaga Teratai Desa Damai',
    nearestPondDist: 15,
    nearCave: false,
    caveDist: 26,
    activeCaveId: null,
    activeCaveName: null,
    nearPortalId: null,
    nearPortalName: null,
    nearExitPortal: false,
    bossInfo: null,
    nearbyNodes: [],
    pondCoords: [],
  });

  // Crafting & Discovery Lab state
  const [craftFilter, setCraftFilter] = useState<CraftFilter>('semua');
  const [focusedCraftCardId, setFocusedCraftCardId] = useState<string | null>(null);
  const [craftJumpBack, setCraftJumpBack] = useState<{
    label: string;
    tab: TabKey;
    cardDomId: string;
    filter?: CraftFilter;
  } | null>(null);
  const craftFocusTimerRef = useRef<number | null>(null);
  const [lastRandomAccessoryRoll, setLastRandomAccessoryRoll] = useState<RolledAccessoryResult | null>(null);
  const [labSlots, setLabSlots] = useState<[string, string, string]>(['', '', '']);
  const [vaultAmount, setVaultAmount] = useState(1);

  const focusDomCard = (cardDomId: string) => {
    setFocusedCraftCardId(cardDomId);
    if (craftFocusTimerRef.current) window.clearTimeout(craftFocusTimerRef.current);
    craftFocusTimerRef.current = window.setTimeout(() => {
      setFocusedCraftCardId((cur) => (cur === cardDomId ? null : cur));
    }, 6500);
    window.setTimeout(() => {
      const el = document.getElementById(cardDomId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const jumpToCraftRequirement = (
    itemId: string,
    origin?: { label: string; tab: TabKey; cardDomId: string; filter?: CraftFilter },
  ) => {
    const target = resolveCraftTargetForItem(itemId, profile?.unlockedTechs || []);
    if (!target) {
      setToast(getRawItemSourceHint(itemId));
      return;
    }
    if (origin && origin.cardDomId !== target.cardDomId) {
      setCraftJumpBack(origin);
    }
    setActiveTab('tempa');
    setCraftFilter(target.filter);
    focusDomCard(target.cardDomId);
    setToast(`Menuju tempa: ${target.label}`);
  };

  const jumpBackFromCraft = () => {
    if (!craftJumpBack) return;
    const prev = craftJumpBack;
    setCraftJumpBack(null);
    setActiveTab(prev.tab);
    if (prev.filter) setCraftFilter(prev.filter);
    focusDomCard(prev.cardDomId);
  };

  const renderRequirementRow = (
    mat: string,
    qty: number,
    origin: { label: string; tab: TabKey; cardDomId: string; filter?: CraftFilter },
  ) => {
    const have = profile?.inventory[mat] || 0;
    const target = resolveCraftTargetForItem(mat, profile?.unlockedTechs || []);
    const isSelf = target?.cardDomId === origin.cardDomId;
    return (
      <button
        type="button"
        key={mat}
        className={`req-item-btn ${target && !isSelf ? 'craftable' : 'raw'} ${have >= qty ? 'ok' : 'low'}`}
        onClick={() => jumpToCraftRequirement(mat, origin)}
        title={
          target && !isSelf
            ? `Klik untuk langsung menuju tempa ${target.label}`
            : `Klik untuk melihat sumber ${itemLabel(mat)}`
        }
      >
        <span className="req-item-label">
          <span>{itemLabel(mat)}</span>
          {target && !isSelf && <span className="req-jump-tag">Tempa ↗</span>}
        </span>
        <span className="tabular-nums">{have}/{qty}</span>
      </button>
    );
  };

  // Quiz Modal for Real-World Tech Discovery
  const [activeQuizTech, setActiveQuizTech] = useState<Technology | null>(null);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<string>('');

  // Storyline Surprise Modal
  const [activeStory, setActiveStory] = useState<StoryChapter | null>(null);
  const [storyOutcome, setStoryOutcome] = useState<{ choiceLabel: string; twistText: string } | null>(null);
  const dismissedStoriesRef = useRef<Set<string>>(new Set());

  // Marketplace, Fish Gallery & Live Auction state
  const [marketSellItem, setMarketSellItem] = useState('kayu');
  const [marketSellQty, setMarketSellQty] = useState(1);
  const [marketSellPrice, setMarketSellPrice] = useState(15);
  const [marketBuyQtyMap, setMarketBuyQtyMap] = useState<Record<string, number>>({});
  const [tradeTarget, setTradeTarget] = useState('');
  const [tradeItem, setTradeItem] = useState('kayu');
  const [tradeQuantity, setTradeQuantity] = useState(1);
  const [tradePrice, setTradePrice] = useState(10);
  const [postTarget, setPostTarget] = useState('');
  const [postItem, setPostItem] = useState('kayu');
  const [postQuantity, setPostQuantity] = useState(1);
  const [postMessage, setPostMessage] = useState('');
  const [liveTradeModalOpen, setLiveTradeModalOpen] = useState(false);
  const [tradeDeskMode, setTradeDeskMode] = useState<'trade' | 'parcel'>('trade');
  const [coinCategory, setCoinCategory] = useState<'semua' | CoinExchangeOffer['category']>('semua');
  const [galleryFishId, setGalleryFishId] = useState<string>('');
  const [galleryCaption, setGalleryCaption] = useState('');
  const [donateCustomMap, setDonateCustomMap] = useState<Record<string, number>>({});
  const [auctionFishId, setAuctionFishId] = useState<string>('');
  const [auctionStartPrice, setAuctionStartPrice] = useState(25);
  const [auctionDurationMin, setAuctionDurationMin] = useState(2);
  const [auctionBidInputs, setAuctionBidInputs] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const currentEra = useMemo(
    () => (profile ? getPlayerEra(profile.unlockedTechs) : 'kegelapan'),
    [profile],
  );

  const visualProfile = useMemo(
    () => ({
      era: currentEra,
      level: profile?.level || 1,
      equippedWeapon: profile?.equippedWeapon || 'tangan-kosong',
      equippedArmor: profile?.equippedArmor || 'kain-lusuh',
      equippedAccessory: profile?.equippedAccessory || 'tanpa-asesoris',
      equippedTool: profile?.equippedTool || 'tangan',
      activeVehicle: profile?.activeVehicle || null,
      activeCaveId,
      homeTier: profile?.homeTier || 0,
      homePos: profile?.homePos || null,
      torchLit: Boolean(profile?.torchLit),
      resourceScore: profile ? computeResourceScore(profile) : 0,
      profileSnapshot: profile
        ? {
            era: currentEra,
            level: profile.level,
            xp: profile.xp,
            equippedWeapon: profile.equippedWeapon,
            equippedArmor: profile.equippedArmor,
            equippedAccessory: profile.equippedAccessory || 'tanpa-asesoris',
            accessoryRolls: profile.accessoryRolls || {},
            equippedTool: profile.equippedTool,
            activeVehicle: profile.activeVehicle,
            homeTier: profile.homeTier,
            homePos: profile.homePos,
            torchLit: profile.torchLit,
            unlockedTechs: profile.unlockedTechs,
            discoveredExperiments: profile.discoveredExperiments,
            discoveredFish: profile.discoveredFish || [],
            discoveredBeasts: profile.discoveredBeasts || [],
            miningLevel: profile.miningLevel || 1,
            miningXp: profile.miningXp || 0,
            discoveredOres: profile.discoveredOres || [],
            completedStories: profile.completedStories || [],
            ownedVehicles: profile.ownedVehicles,
            completedDiscoveries: profile.completedDiscoveries,
          }
        : undefined,
    }),
    [profile, currentEra, activeCaveId],
  );

  const social = useWorldSocial(
    profile?.id || '',
    profile?.name || '',
    profile?.accountSecret || '',
    sessionToken,
    {
      coins: profile?.coins || 0,
      inventory: profile?.inventory || {},
      claimedMilestones: profile?.claimedMilestones || [],
      economyProof: profile?.economyProof || '',
    },
    visualProfile,
  );
  const audio = useGameAudio();

  const markCombatActivity = (isBoss = false) => {
    setCombatState((prev) => ({ active: true, boss: prev.boss || isBoss }));
    if (combatResetTimerRef.current) window.clearTimeout(combatResetTimerRef.current);
    combatResetTimerRef.current = window.setTimeout(() => {
      setCombatState({ active: false, boss: false });
    }, 8500);
  };

  useEffect(() => {
    const hour = new Date().getHours();
    const resolvedTime: 'day' | 'dusk' | 'night' =
      timeMode === 'auto'
        ? hour >= 19 || hour < 5
          ? 'night'
          : hour >= 17 || hour === 5
            ? 'dusk'
            : 'day'
        : timeMode;
    const distToVillageFire = Math.hypot(worldHud.playerX - 0, worldHud.playerZ - -4.4);
    const nearMine =
      worldHud.nearCave ||
      worldHud.nearestLabel?.toLowerCase().includes('emas') ||
      worldHud.nearestLabel?.toLowerCase().includes('perak') ||
      worldHud.nearestLabel?.toLowerCase().includes('berlian') ||
      worldHud.nearestLabel?.toLowerCase().includes('batu bara') ||
      worldHud.nearestLabel?.toLowerCase().includes('kuarsa');

    audio.updateWorldContext({
      inLoginScreen: !profile,
      inCombat: Boolean(profile && (combatState.active || worldHud.zoneSafety === 'danger')),
      isBossCombat: Boolean(profile && combatState.boss),
      activeTab,
      zoneSafety: worldHud.zoneSafety,
      timeOfDay: resolvedTime,
      playerX: worldHud.playerX,
      playerZ: worldHud.playerZ,
      nearestPondDist: worldHud.nearestPondDist,
      torchLit: Boolean(profile?.torchLit),
      nearCampfire: distToVillageFire <= 9,
      nearCaveOrMine: Boolean(nearMine),
    });
  }, [
    profile,
    activeTab,
    timeMode,
    combatState.active,
    combatState.boss,
    worldHud.zoneSafety,
    worldHud.playerX,
    worldHud.playerZ,
    worldHud.nearestPondDist,
    worldHud.nearCave,
    worldHud.nearestLabel,
    audio.updateWorldContext,
  ]);

  const savedProfilesList = useMemo(
    () =>
      Object.values(profiles).sort(
        (a, b) => new Date(b.lastSavedAt || 0).getTime() - new Date(a.lastSavedAt || 0).getTime(),
      ),
    [profiles],
  );

  useEffect(() => {
    // Bersihkan sisa ACTIVE_KEY di localStorage lama agar tab berbeda tidak saling membajak sesi
    safeRemoveStorage(ACTIVE_KEY);
    const rawActiveId = safeGetSessionStorage(ACTIVE_KEY);
    if (!rawActiveId) return;
    const activeId = normalizePersonalId(rawActiveId);
    const saved = profiles[activeId] || profiles[rawActiveId];
    if (!saved) {
      safeRemoveSessionStorage(ACTIVE_KEY);
      safeRemoveSessionStorage(ACTIVE_TOKEN_KEY);
      return;
    }
    const prevToken = safeGetSessionStorage(ACTIVE_TOKEN_KEY) || '';
    void enterAccount({
      mode: 'resume',
      id: saved.id,
      name: saved.name,
      pin: '',
      existingProfile: saved,
      previousSessionToken: prevToken,
    });
  }, []);

  useEffect(() => {
    if (social.connectionMode === 'conflict') {
      safeRemoveSessionStorage(ACTIVE_KEY);
      safeRemoveSessionStorage(ACTIVE_TOKEN_KEY);
    }
  }, [social.connectionMode]);

  useEffect(() => {
    if (!profile) return;
    const updated = { ...profile, lastSavedAt: new Date().toISOString() };
    setProfiles((current) => {
      const next = { ...current, [profile.id]: updated };
      safeSetStorage(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, [profile]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const prevWorldTierRef = useRef<number | null>(null);
  useEffect(() => {
    const tier = social.worldMetrics.worldTier;
    if (prevWorldTierRef.current === null) {
      prevWorldTierRef.current = tier;
      return;
    }
    if (tier > prevWorldTierRef.current) {
      prevWorldTierRef.current = tier;
      setToast(
        `Bumi berkembang ke Skala ${tier} (${social.worldMetrics.worldSize}×${social.worldMetrics.worldSize}m) untuk menampung perintis baru!`,
      );
    }
  }, [social.worldMetrics.worldTier, social.worldMetrics.worldSize]);

  useEffect(() => {
    if (social.noticeEvent) setToast(social.noticeEvent.text);
  }, [social.noticeEvent]);

  useEffect(() => {
    if (!profile || !social.economyUpdate) return;
    const nextProfile: PlayerProfile = {
      ...profile,
      coins: social.economyUpdate.coins ?? profile.coins,
      inventory: social.economyUpdate.inventory ?? profile.inventory,
      economyProof: social.economyUpdate.economyProof ?? profile.economyProof,
      claimedMilestones:
        social.claimedMilestones.length > 0
          ? social.claimedMilestones
          : profile.claimedMilestones,
      lastSavedAt: new Date().toISOString(),
    };
    safeSetStorage(STORAGE_KEY, JSON.stringify({ ...profiles, [profile.id]: nextProfile }));
    setProfile((current) =>
      current
        ? {
            ...current,
            coins: social.economyUpdate?.coins ?? current.coins,
            inventory: social.economyUpdate?.inventory ?? current.inventory,
            economyProof: social.economyUpdate?.economyProof ?? current.economyProof,
            claimedMilestones:
              social.claimedMilestones.length > 0
                ? social.claimedMilestones
                : current.claimedMilestones,
          }
        : current,
    );
  }, [social.economyUpdate, social.claimedMilestones]);

  useEffect(() => {
    if (!profile) return;
    const nextReady = profile.farmPlots
      .filter((plot) => plot.stage === 'watered' && plot.readyAt)
      .map((plot) => Math.max(0, new Date(plot.readyAt || 0).getTime() - Date.now()))
      .sort((a, b) => a - b)[0];
    if (nextReady === undefined) return;
    const timeout = window.setTimeout(() => {
      setProfile((current) => {
        if (!current) return current;
        return {
          ...current,
          farmPlots: current.farmPlots.map((plot) =>
            plot.stage === 'watered' && plot.readyAt && new Date(plot.readyAt).getTime() <= Date.now()
              ? { ...plot, stage: 'ready' as const }
              : plot,
          ),
        };
      });
    }, Math.min(nextReady + 100, 12000));
    return () => window.clearTimeout(timeout);
  }, [profile?.farmPlots]);

  const updateProfile = (updater: (current: PlayerProfile) => PlayerProfile) => {
    setProfile((current) => (current ? updater(current) : current));
  };

  const enterAccount = async ({
    mode,
    id,
    name,
    pin,
    existingProfile,
    forceTakeover,
    previousSessionToken,
  }: {
    mode: 'create' | 'login' | 'resume';
    id: string;
    name: string;
    pin: string;
    existingProfile?: PlayerProfile;
    forceTakeover?: boolean;
    previousSessionToken?: string;
  }): Promise<EnterAccountResult> => {
    const cleanId = normalizePersonalId(id);
    const localSaved = existingProfile || profiles[cleanId];
    if (mode === 'create' && localSaved) {
      const msg = 'ID akun sudah ada di riwayat perangkat ini. Pindah ke Masuk Akun atau klik Lanjutkan Akun Ini.';
      setLoginError(msg);
      return { error: msg };
    }

    const baseProfile = localSaved || createProfile(cleanId, name || cleanId);
    setAuthBusy(true);
    setLoginError('');
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(serverApiUrl('/api/auth/enter'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          mode,
          personalId: cleanId,
          playerName: baseProfile.name,
          accountSecret: baseProfile.accountSecret,
          pin,
          forceTakeover: Boolean(forceTakeover),
          previousSessionToken: previousSessionToken || undefined,
          economyRestore: {
            coins: baseProfile.coins,
            claimedMilestones: baseProfile.claimedMilestones || [],
            economyProof: baseProfile.economyProof || '',
          },
          profileSnapshot: localSaved
            ? {
                era: getPlayerEra(localSaved.unlockedTechs),
                level: localSaved.level,
                xp: localSaved.xp,
                equippedWeapon: localSaved.equippedWeapon,
                equippedArmor: localSaved.equippedArmor,
                equippedAccessory: localSaved.equippedAccessory || 'tanpa-asesoris',
                equippedTool: localSaved.equippedTool,
                activeVehicle: localSaved.activeVehicle,
                homeTier: localSaved.homeTier,
                homePos: localSaved.homePos,
                torchLit: localSaved.torchLit,
                unlockedTechs: localSaved.unlockedTechs,
                discoveredExperiments: localSaved.discoveredExperiments,
                discoveredFish: localSaved.discoveredFish || [],
                discoveredBeasts: localSaved.discoveredBeasts || [],
                miningLevel: localSaved.miningLevel || 1,
                miningXp: localSaved.miningXp || 0,
                discoveredOres: localSaved.discoveredOres || [],
                completedStories: localSaved.completedStories || [],
                ownedVehicles: localSaved.ownedVehicles,
                completedDiscoveries: localSaved.completedDiscoveries,
              }
            : undefined,
        }),
      });
      const rawText = await res.text();
      let data: {
        ok?: boolean;
        error?: string;
        canTakeover?: boolean;
        sessionToken?: string;
        playerName?: string;
        economy?: { coins: number; inventory: Record<string, number> } | null;
        economyProof?: string;
        claimedMilestones?: string[];
        profileSnapshot?: Partial<PlayerProfile>;
      } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = {};
        }
      }

      if (!res.ok || !data.sessionToken) {
        if (mode === 'resume') {
          safeRemoveSessionStorage(ACTIVE_KEY);
          safeRemoveSessionStorage(ACTIVE_TOKEN_KEY);
        }
        const errText =
          data.error ||
          (res.ok
            ? 'Respons server tidak lengkap. Coba lagi.'
            : res.status === 404
              ? 'Server login tidak merespons (404). Muat ulang halaman atau buka dari alamat server utama game.'
              : `Gagal masuk (kode ${res.status}). Coba lagi.`);
        setLoginError(errText);
        return { error: errText, canTakeover: Boolean(data.canTakeover) };
      }

      const snap = data.profileSnapshot || {};
      const mergedFish = Array.from(
        new Set([...(baseProfile.discoveredFish || []), ...(Array.isArray(snap.discoveredFish) ? snap.discoveredFish : [])]),
      ) as StrangeFishId[];
      const mergedBeasts = Array.from(
        new Set([...(baseProfile.discoveredBeasts || []), ...(Array.isArray(snap.discoveredBeasts) ? snap.discoveredBeasts : [])]),
      ) as WildBeastId[];
      const mergedOres = Array.from(
        new Set([...(baseProfile.discoveredOres || []), ...(Array.isArray(snap.discoveredOres) ? snap.discoveredOres : [])]),
      );
      const mergedStories = Array.from(
        new Set([...(baseProfile.completedStories || []), ...(Array.isArray(snap.completedStories) ? snap.completedStories : [])]),
      );
      const mergedMiningXp = Math.max(
        baseProfile.miningXp || 0,
        typeof snap.miningXp === 'number' ? snap.miningXp : 0,
      );
      const mergedProfile: PlayerProfile = {
        ...baseProfile,
        id: cleanId,
        name: data.playerName || baseProfile.name,
        coins: data.economy?.coins ?? baseProfile.coins,
        economyProof: data.economyProof ?? baseProfile.economyProof,
        claimedMilestones:
          Array.isArray(data.claimedMilestones) && data.claimedMilestones.length > 0
            ? data.claimedMilestones
            : baseProfile.claimedMilestones,
        inventory:
          data.economy && Object.keys(data.economy.inventory || {}).length > 0
            ? data.economy.inventory
            : baseProfile.inventory,
        level: typeof snap.level === 'number' ? Math.max(baseProfile.level, snap.level) : baseProfile.level,
        xp: typeof snap.xp === 'number' ? Math.max(baseProfile.xp, snap.xp) : baseProfile.xp,
        unlockedTechs:
          Array.isArray(snap.unlockedTechs) && snap.unlockedTechs.length > baseProfile.unlockedTechs.length
            ? snap.unlockedTechs
            : baseProfile.unlockedTechs,
        discoveredExperiments:
          Array.isArray(snap.discoveredExperiments) &&
          snap.discoveredExperiments.length > baseProfile.discoveredExperiments.length
            ? snap.discoveredExperiments
            : baseProfile.discoveredExperiments,
        discoveredFish: mergedFish,
        discoveredBeasts: mergedBeasts,
        miningXp: mergedMiningXp,
        miningLevel: Math.max(
          baseProfile.miningLevel || 1,
          typeof snap.miningLevel === 'number' ? snap.miningLevel : 1,
          miningLevelFromXp(mergedMiningXp),
        ),
        discoveredOres: mergedOres,
        completedStories: mergedStories,
        ownedVehicles:
          Array.isArray(snap.ownedVehicles) && snap.ownedVehicles.length > baseProfile.ownedVehicles.length
            ? snap.ownedVehicles
            : baseProfile.ownedVehicles,
        homeTier: typeof snap.homeTier === 'number' ? Math.max(baseProfile.homeTier, snap.homeTier) : baseProfile.homeTier,
        homePos: snap.homePos ?? baseProfile.homePos,
        equippedWeapon: snap.equippedWeapon || baseProfile.equippedWeapon,
        equippedArmor: snap.equippedArmor || baseProfile.equippedArmor,
        equippedAccessory: snap.equippedAccessory || baseProfile.equippedAccessory || 'tanpa-asesoris',
        accessoryRolls: (() => {
          const merged: Record<string, AccessoryBonusRoll> = { ...(baseProfile.accessoryRolls || {}) };
          if (snap.accessoryRolls && typeof snap.accessoryRolls === 'object') {
            for (const [accId, roll] of Object.entries(snap.accessoryRolls)) {
              if (!roll || typeof roll !== 'object') continue;
              if (!merged[accId] || scoreAccessoryRoll(roll) >= scoreAccessoryRoll(merged[accId])) {
                merged[accId] = roll;
              }
            }
          }
          return merged;
        })(),
        equippedTool: snap.equippedTool || baseProfile.equippedTool,
        activeVehicle: snap.activeVehicle !== undefined ? snap.activeVehicle : baseProfile.activeVehicle,
      };
      mergedProfile.maxHealth = computeEffectiveMaxHealth(
        mergedProfile.equippedArmor,
        mergedProfile.equippedAccessory,
        mergedProfile.accessoryRolls,
      );
      mergedProfile.health = Math.min(mergedProfile.maxHealth, Math.max(1, mergedProfile.health));

      setSessionToken(data.sessionToken);
      setProfile(mergedProfile);
      setProfiles((current) => {
        const next = { ...current, [cleanId]: mergedProfile };
        safeSetStorage(STORAGE_KEY, JSON.stringify(next));
        return next;
      });
      safeSetSessionStorage(ACTIVE_KEY, cleanId);
      safeSetSessionStorage(ACTIVE_TOKEN_KEY, data.sessionToken);
      setLoginError('');
      return { error: null };
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      const msg = isTimeout
        ? 'Koneksi ke server melebihi batas waktu. Coba lagi.'
        : 'Tidak dapat terhubung ke server untuk verifikasi akun. Coba lagi.';
      setLoginError(msg);
      return { error: msg };
    } finally {
      window.clearTimeout(timeoutId);
      setAuthBusy(false);
    }
  };

  const removeSavedProfile = (id: string) => {
    setProfiles((current) => {
      const next = { ...current };
      delete next[id];
      safeSetStorage(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    if (safeGetSessionStorage(ACTIVE_KEY) === id) {
      safeRemoveSessionStorage(ACTIVE_KEY);
      safeRemoveSessionStorage(ACTIVE_TOKEN_KEY);
    }
  };

  const logout = () => {
    const active = profile;
    const token = sessionToken;
    safeRemoveStorage(ACTIVE_KEY);
    safeRemoveSessionStorage(ACTIVE_KEY);
    safeRemoveSessionStorage(ACTIVE_TOKEN_KEY);
    setSessionToken('');
    setAutoMode('manual');
    setActiveCaveId(null);
    setPartyModalOpen(false);
    setProfile(null);
    setLoginError('');
    if (active) {
      void fetch(serverApiUrl('/api/auth/logout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          personalId: active.id,
          sessionToken: token,
          accountSecret: active.accountSecret,
        }),
      }).catch(() => {});
    }
  };

  const saveRecoveryPin = async (event: FormEvent) => {
    event.preventDefault();
    if (!profile) return;
    const clean = newRecoveryPin.trim();
    if (clean.length < 4 || clean.length > 32) {
      setToast('PIN Pemulihan minimal 4 karakter.');
      return;
    }
    try {
      const res = await fetch(serverApiUrl('/api/auth/pin'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personalId: profile.id,
          accountSecret: profile.accountSecret,
          pin: clean,
        }),
      });
      const rawPinText = await res.text();
      let data: { ok?: boolean; error?: string } = {};
      if (rawPinText) {
        try {
          data = JSON.parse(rawPinText) as { ok?: boolean; error?: string };
        } catch {
          data = {};
        }
      }
      if (!res.ok || !data.ok) {
        setToast(data.error || `Gagal menyimpan PIN pemulihan (kode ${res.status}).`);
        return;
      }
      setNewRecoveryPin('');
      setToast('PIN Pemulihan disimpan! Akunmu sekarang bisa dibuka dari perangkat lain saat sedang offline.');
    } catch {
      setToast('Gagal terhubung ke server saat menyimpan PIN.');
    }
  };

  const activeWeapon = useMemo(
    () => WEAPONS.find((w) => w.id === profile?.equippedWeapon) || WEAPONS[0],
    [profile?.equippedWeapon],
  );
  const activeArmor = useMemo(
    () => ARMORS.find((a) => a.id === profile?.equippedArmor) || ARMORS[0],
    [profile?.equippedArmor],
  );
  const activeAccessory = useMemo(
    () => ACCESSORIES.find((a) => a.id === (profile?.equippedAccessory || 'tanpa-asesoris')) || ACCESSORIES[0],
    [profile?.equippedAccessory],
  );
  const activeAccessoryRoll = useMemo(() => {
    const accId = profile?.equippedAccessory || 'tanpa-asesoris';
    return accId !== 'tanpa-asesoris' ? profile?.accessoryRolls?.[accId] : undefined;
  }, [profile?.equippedAccessory, profile?.accessoryRolls]);
  const effectiveMaxHealth = useMemo(
    () =>
      profile
        ? computeEffectiveMaxHealth(profile.equippedArmor, profile.equippedAccessory, profile.accessoryRolls)
        : 100,
    [profile?.equippedArmor, profile?.equippedAccessory, profile?.accessoryRolls],
  );
  const totalDefense = useMemo(
    () =>
      profile
        ? computeTotalDefense(profile.equippedArmor, profile.equippedAccessory, profile.accessoryRolls)
        : 1,
    [profile?.equippedArmor, profile?.equippedAccessory, profile?.accessoryRolls],
  );
  const totalAttack = useMemo(
    () =>
      activeWeapon.damage +
      (profile ? computeAccessoryAttackBonus(profile.equippedAccessory, profile.accessoryRolls) : 0),
    [activeWeapon.damage, profile?.equippedAccessory, profile?.accessoryRolls],
  );

  useEffect(() => {
    if (!profile) return;
    if (profile.maxHealth !== effectiveMaxHealth || profile.health > effectiveMaxHealth) {
      updateProfile((current) => {
        const nextMax = computeEffectiveMaxHealth(
          current.equippedArmor,
          current.equippedAccessory,
          current.accessoryRolls,
        );
        const delta = nextMax - current.maxHealth;
        const boostedHealth = delta > 0 ? Math.min(nextMax, current.health + delta) : Math.min(nextMax, current.health);
        return {
          ...current,
          maxHealth: nextMax,
          health: Math.max(1, boostedHealth),
        };
      });
    }
  }, [profile?.equippedArmor, profile?.equippedAccessory, profile?.accessoryRolls, effectiveMaxHealth]);

  useEffect(() => {
    if (social.party?.raidLevel) {
      setActiveRaidBossLevel(social.party.raidLevel);
    }
  }, [social.party?.raidLevel]);

  const activeFishingRod = useMemo(
    () => (profile ? getBestFishingRod(profile.equippedTool, profile.inventory) : null),
    [profile],
  );
  const activeVehicleObj = useMemo(
    () => VEHICLE_BLUEPRINTS.find((v) => v.id === profile?.activeVehicle) || null,
    [profile?.activeVehicle],
  );
  const homeCapacity = useMemo(() => {
    const bp = HOME_BLUEPRINTS.find((h) => h.tier === (profile?.homeTier || 0));
    return bp ? bp.storageBonus : 40;
  }, [profile?.homeTier]);

  const vaultTotalCount = useMemo(
    () => Object.values(profile?.vault || {}).reduce((acc, n) => acc + n, 0),
    [profile?.vault],
  );

  const levelProgress = useMemo(() => {
    if (!profile) return 0;
    const nextXp = xpForLevel(profile.level + 1);
    const curXp = xpForLevel(profile.level);
    return Math.min(100, Math.round(((profile.xp - curXp) / Math.max(1, nextXp - curXp)) * 100));
  }, [profile]);

  // Gathering Earth Resources with Tool Bonus
  const collectResource = (type: ResourceType) => {
    if (!profile) return;
    const bonus = getToolHarvestBonus(profile.equippedTool);
    const amount = bonus;
    const isOre =
      type === 'batu' ||
      type === 'batu_bara' ||
      type === 'bijih_besi' ||
      type === 'bijih_tembaga' ||
      type === 'perak' ||
      type === 'kuarsa' ||
      type === 'bijih_emas' ||
      type === 'berlian';
    const xpGain =
      (type === 'berlian'
        ? 55
        : type === 'perak' || type === 'kuarsa' || type === 'bijih_emas'
          ? 32
          : type === 'bijih_besi' || type === 'bijih_tembaga' || type === 'batu_bara'
            ? 20
            : 12) +
      (bonus - 1) * 4;
    const miningGain = isOre ? 10 + amount * 3 : 0;

    updateProfile((current) => {
      const nextXp = current.xp + xpGain;
      const nextMiningXp = (current.miningXp || 0) + miningGain;
      const nextMiningLevel = Math.max(current.miningLevel || 1, miningLevelFromXp(nextMiningXp));
      const nextOres = isOre
        ? Array.from(new Set([...(current.discoveredOres || []), type]))
        : current.discoveredOres || [];
      return {
        ...current,
        inventory: { ...current.inventory, [type]: (current.inventory[type] || 0) + amount },
        xp: nextXp,
        level: levelFromXp(nextXp),
        miningXp: nextMiningXp,
        miningLevel: nextMiningLevel,
        discoveredOres: nextOres,
        stamina: Math.max(5, current.stamina - 2),
      };
    });
    setToast(`+${amount} ${RESOURCE_NAMES[type]} (+${xpGain} XP)`);
  };

  const handleCaveMine = (_nearCave: boolean, nodeType?: ResourceType) => {
    if (!profile) return;
    const currentCave = activeCaveIdRef.current;
    if (!currentCave) {
      setToast(
        'Tidak bisa menggali di alam bebas! Berjalanlah masuk melalui salah satu Portal Gua (Gua Teras, Gua Pintu, Gua Pawon, Gua Pindul, atau Gua Atap).',
      );
      return;
    }
    const caveSpec = getCaveDefinition(currentCave);
    const prevMiningLevel = Math.max(1, profile.miningLevel || 1);
    const preferredOre = (
      nodeType && MINING_ORE_TIERS.some((t) => t.itemId === nodeType) ? nodeType : undefined
    ) as (typeof MINING_ORE_TIERS)[number]['itemId'] | undefined;
    const roll = rollCaveMiningYield(currentCave, prevMiningLevel, profile.equippedTool, preferredOre);

    audio.playSfx('mine');
    let leveledMiningTo = prevMiningLevel;
    updateProfile((current) => {
      const inv = { ...current.inventory };
      const oreSet = new Set(current.discoveredOres || []);
      for (const drop of roll.drops) {
        inv[drop.itemId] = (inv[drop.itemId] || 0) + drop.amount;
        oreSet.add(drop.itemId);
      }
      const nextMiningXp = (current.miningXp || 0) + roll.gainedMiningXp;
      const nextMiningLevel = Math.max(prevMiningLevel, miningLevelFromXp(nextMiningXp));
      leveledMiningTo = nextMiningLevel;
      const xpGain = Math.round(roll.gainedMiningXp * 0.85);
      const nextXp = current.xp + xpGain;
      const nextLevel = levelFromXp(nextXp);
      if (nextMiningLevel > prevMiningLevel || nextLevel > current.level) {
        audio.playSfx('level_up');
      }
      return {
        ...current,
        inventory: inv,
        miningXp: nextMiningXp,
        miningLevel: nextMiningLevel,
        discoveredOres: Array.from(oreSet),
        xp: nextXp,
        level: nextLevel,
        stamina: Math.max(5, current.stamina - 3),
      };
    });

    const summary = roll.drops.map((d) => `+${d.amount} ${d.name}`).join(', ');
    if (leveledMiningTo > prevMiningLevel) {
      const newlyUnlocked = MINING_ORE_TIERS.filter((t) => t.requiredMiningLevel === leveledMiningTo)
        .map((t) => t.name)
        .join(' & ');
      setToast(
        `⛏️ Tambang ${caveSpec.name}: ${summary}! SKILL TAMBANG NAIK ke Lv.${leveledMiningTo}${newlyUnlocked ? ` (Terbuka: ${newlyUnlocked}!)` : ''}`,
      );
    } else {
      setToast(`⛏️ Hasil Tambang ${caveSpec.name}: ${summary} (+${roll.gainedMiningXp} XP Tambang · Lv.${prevMiningLevel})`);
    }
  };

  const interactWithFarmPlot = (plotId: string) => {
    if (!profile) return;
    const plot = profile.farmPlots.find((item) => item.id === plotId);
    if (!plot) return;

    if (plot.stage === 'empty') {
      if ((profile.inventory.cangkul || 0) < 1 || (profile.inventory.bibit || 0) < 1) {
        setToast('Butuh Cangkul Pertanian (Kayu + Batu + Bijih Besi) dan 1 Bibit Padi Liar.');
        return;
      }
      updateProfile((current) => ({
        ...current,
        inventory: { ...current.inventory, bibit: (current.inventory.bibit || 0) - 1 },
        farmPlots: current.farmPlots.map((item) =>
          item.id === plotId ? { ...item, stage: 'planted' as const } : item,
        ),
      }));
      setToast('Bibit padi ditanam! Klik plot sekali lagi untuk menyiram.');
      return;
    }

    if (plot.stage === 'planted') {
      updateProfile((current) => ({
        ...current,
        farmPlots: current.farmPlots.map((item) =>
          item.id === plotId
            ? { ...item, stage: 'watered' as const, readyAt: new Date(Date.now() + 10000).toISOString() }
            : item,
        ),
      }));
      setToast('Lahan disiram. Padi tumbuh dan siap dipanen dalam 10 detik.');
      return;
    }

    if (plot.stage === 'watered') {
      if (!plot.readyAt || new Date(plot.readyAt).getTime() > Date.now()) {
        setToast('Padi sedang berfotosintesis. Tunggu sebentar lagi.');
        return;
      }
      updateProfile((current) => ({
        ...current,
        farmPlots: current.farmPlots.map((item) =>
          item.id === plotId ? { id: plotId, stage: 'ready' as const } : item,
        ),
      }));
      return;
    }

    updateProfile((current) => {
      const nextXp = current.xp + 55;
      return {
        ...current,
        xp: nextXp,
        level: levelFromXp(nextXp),
        inventory: { ...current.inventory, padi: (current.inventory.padi || 0) + 4, bibit: (current.inventory.bibit || 0) + 1 },
        farmPlots: current.farmPlots.map((item) =>
          item.id === plotId ? { id: plotId, stage: 'empty' as const } : item,
        ),
      };
    });
    setToast('Panen berhasil: +4 Gabah Padi, +1 Bibit, dan +55 XP!');
  };

  const isRespawningRef = useRef(false);
  const takeDamage = (damage: number) => {
    if (isRespawningRef.current) return;
    markCombatActivity(damage >= 18 || worldHud.zoneSafety === 'danger');
    audio.playCombatSound(damage >= 24);
    updateProfile((current) => {
      const nextHealth = Math.max(0, current.health - damage);
      if (nextHealth === 0 && !isRespawningRef.current) {
        isRespawningRef.current = true;
        setAutoMode('manual');
        const savePoint = resolveRespawnSavePoint(current.homeTier, current.homePos);
        window.setTimeout(() => {
          setActiveCaveId(null);
          setProfile((latest) =>
            latest
              ? {
                  ...latest,
                  health: latest.maxHealth,
                  stamina: latest.maxStamina,
                }
              : latest,
          );
          worldRef.current?.respawnToSafePoint(
            { x: savePoint.x, z: savePoint.z },
            savePoint.isHome ? 'Kembali ke Rumah (Save Point)' : 'Kembali ke Desa Damai (0,0)',
          );
          setCombatState({ active: false, boss: false });
          audio.playSfx('heal');
          setToast(
            `HP habis! Kamu dibawa kembali ke ${savePoint.label} (${Math.round(savePoint.x)}, ${Math.round(savePoint.z)}) dalam kondisi pulih.`,
          );
          isRespawningRef.current = false;
        }, 650);
      }
      return { ...current, health: nextHealth };
    });
  };

  const handleDefeatCaveBoss = (caveId: CaveId, bossLevel: number) => {
    if (caveId !== 'gua_pindul' && caveId !== 'gua_atap') return;
    const bossSpec = getCaveBossSpec(caveId, bossLevel);
    if (!bossSpec) return;
    markCombatActivity(true);
    audio.playSfx('level_up');
    updateProfile((current) => {
      const nextXp = current.xp + bossSpec.xp;
      const nextLevel = levelFromXp(nextXp);
      return {
        ...current,
        xp: nextXp,
        level: nextLevel,
      };
    });
    void social.defeatDungeonBoss(caveId, bossLevel).then((res) => {
      if (!res.ok && res.error) {
        setToast(`👑 ${bossSpec.name} dikalahkan (+${bossSpec.xp} XP)! ${res.error}`);
      }
    });
    setToast(
      `👑 ${bossSpec.name} ditaklukkan (+${bossSpec.xp} XP)! Menghitung pembagian drop kelompok & hadiah koin...`,
    );
  };

  const defeatWildAnimal = (type: WildBeastId) => {
    const isBossBeast = type === 'macan_kabut' || type === 'beruang_cadas';
    markCombatActivity(isBossBeast);
    audio.playSfx(isBossBeast ? 'critical' : 'hit');
    const spec = WILD_BEAST_SPECIES.find((b) => b.id === type) || WILD_BEAST_SPECIES[0];
    let firstCatch = false;
    updateProfile((current) => {
      const nextXp = current.xp + spec.xp;
      const prevLevel = current.level;
      const nextLevel = levelFromXp(nextXp);
      if (nextLevel > prevLevel) audio.playSfx('level_up');
      const inv = { ...current.inventory };
      for (const [dropId, qty] of Object.entries(spec.drops)) {
        inv[dropId] = (inv[dropId] || 0) + qty;
      }
      const prevBeasts = current.discoveredBeasts || [];
      firstCatch = !prevBeasts.includes(spec.id);
      return {
        ...current,
        xp: nextXp,
        level: nextLevel,
        inventory: inv,
        discoveredBeasts: firstCatch ? [...prevBeasts, spec.id] : prevBeasts,
        completedDiscoveries: current.completedDiscoveries + (firstCatch ? 1 : 0),
      };
    });
    const dropSummary = Object.entries(spec.drops)
      .map(([id, qty]) => `${qty}x ${itemLabel(id)}`)
      .join(', ');
    setToast(
      `${spec.name} ditaklukkan (+${spec.xp} XP, ${dropSummary})! ${firstCatch ? `Tercatat di Ensiklopedia: ${spec.scienceNote}` : ''}`,
    );
  };

  const catchStrangeFish = (fishId: StrangeFishId, pondName: string) => {
    audio.playSfx('fish_catch');
    const spec = FISH_SPECIES.find((f) => f.id === fishId) || FISH_SPECIES[0];
    let isNewDiscovery = false;
    updateProfile((current) => {
      const nextXp = current.xp + spec.xp;
      const nextLevel = levelFromXp(nextXp);
      if (nextLevel > current.level) audio.playSfx('level_up');
      const prevFish = current.discoveredFish || [];
      isNewDiscovery = !prevFish.includes(spec.id);
      return {
        ...current,
        xp: nextXp,
        level: nextLevel,
        stamina: Math.max(5, current.stamina - 3),
        inventory: {
          ...current.inventory,
          [spec.id]: (current.inventory[spec.id] || 0) + 1,
        },
        discoveredFish: isNewDiscovery ? [...prevFish, spec.id] : prevFish,
        completedDiscoveries: current.completedDiscoveries + (isNewDiscovery ? 1 : 0),
      };
    });
    setToast(
      `Memancing di ${pondName}: ${spec.name} (+${spec.xp} XP)${isNewDiscovery ? ` · Penemuan Baru! ${spec.scienceNote}` : ''}`,
    );
  };

  const craftRecipe = (recipe: CraftingRecipe) => {
    if (!profile) return;
    if (recipe.requiredTech && !profile.unlockedTechs.includes(recipe.requiredTech)) {
      const tech = TECHNOLOGIES.find((t) => t.id === recipe.requiredTech);
      setToast(`Pelajari teknologi "${tech?.name || recipe.requiredTech}" terlebih dahulu.`);
      return;
    }
    const missing = Object.entries(recipe.requirements).find(
      ([mat, qty]) => (profile.inventory[mat] || 0) < qty,
    );
    if (missing) {
      setToast(`Bahan kurang: ${itemLabel(missing[0])} (butuh ${missing[1]}).`);
      return;
    }

    if (recipe.coinsReward) {
      if (!social.connected) {
        setToast('Hubungkan ke server multiplayer terlebih dahulu untuk mencetak koin emas.');
        return;
      }
      social.mintCoins();
      updateProfile((current) => {
        const nextXp = current.xp + recipe.xp;
        return {
          ...current,
          xp: nextXp,
          level: levelFromXp(nextXp),
        };
      });
      setToast(`${recipe.outputName} berhasil dicetak (+${recipe.xp} XP)!`);
      return;
    }

    updateProfile((current) => {
      const inv = { ...current.inventory };
      for (const [mat, qty] of Object.entries(recipe.requirements)) {
        inv[mat] = (inv[mat] || 0) - qty;
        if (inv[mat] <= 0) delete inv[mat];
      }
      inv[recipe.outputId] = (inv[recipe.outputId] || 0) + recipe.outputAmount;
      const nextXp = current.xp + recipe.xp;
      const autoEquipTool =
        recipe.category === 'alat' && TOOL_ORDER.indexOf(recipe.outputId) > TOOL_ORDER.indexOf(current.equippedTool)
          ? recipe.outputId
          : current.equippedTool;
      return {
        ...current,
        inventory: inv,
        xp: nextXp,
        level: levelFromXp(nextXp),
        equippedTool: autoEquipTool,
        torchLit: recipe.outputId === 'obor' ? true : current.torchLit,
      };
    });
    audio.playSfx('craft');
    setToast(`${recipe.outputAmount}x ${recipe.outputName} berhasil ditempa!`);
  };

  const craftGear = (
    item: (typeof WEAPONS)[number] | (typeof ARMORS)[number] | (typeof ACCESSORIES)[number],
    kind: 'weapon' | 'armor' | 'accessory',
  ) => {
    if (!profile) return;
    const missing = Object.entries(item.requirements).find(([mat, qty]) => (profile.inventory[mat] || 0) < qty);
    if (missing) {
      setToast(`Bahan belum cukup: ${itemLabel(missing[0])} (${missing[1]}).`);
      return;
    }
    updateProfile((current) => {
      const inv = { ...current.inventory };
      for (const [mat, qty] of Object.entries(item.requirements)) {
        inv[mat] = (inv[mat] || 0) - qty;
        if (inv[mat] <= 0) delete inv[mat];
      }
      inv[item.id] = (inv[item.id] || 0) + 1;
      const nextXp = current.xp + 75;
      const nextArmor = kind === 'armor' ? item.id : current.equippedArmor;
      const nextAccessory = kind === 'accessory' ? item.id : current.equippedAccessory;
      const nextMaxHp = computeEffectiveMaxHealth(nextArmor, nextAccessory, current.accessoryRolls);
      const hpDelta = Math.max(0, nextMaxHp - current.maxHealth);
      return {
        ...current,
        inventory: inv,
        xp: nextXp,
        level: levelFromXp(nextXp),
        equippedWeapon: kind === 'weapon' ? item.id : current.equippedWeapon,
        equippedArmor: nextArmor,
        equippedAccessory: nextAccessory,
        maxHealth: nextMaxHp,
        health: Math.min(nextMaxHp, current.health + hpDelta),
      };
    });
    audio.playSfx('craft');
    setToast(`${item.name} berhasil ditempa dan langsung dikenakan!`);
  };

  const craftRandomAccessory = (forgeId: string) => {
    if (!profile) return;
    const forge = RANDOM_ACCESSORY_FORGES.find((f) => f.id === forgeId);
    if (!forge) return;
    const missing = Object.entries(forge.requirements).find(([mat, qty]) => (profile.inventory[mat] || 0) < qty);
    if (missing) {
      setToast(`Bahan belum cukup: ${itemLabel(missing[0])} (${missing[1]}).`);
      return;
    }
    const rolled = rollRandomCraftedAccessory(forge.id);
    let keptHigherRoll = false;
    updateProfile((current) => {
      const inv = { ...current.inventory };
      for (const [mat, qty] of Object.entries(forge.requirements)) {
        inv[mat] = (inv[mat] || 0) - qty;
        if (inv[mat] <= 0) delete inv[mat];
      }
      inv[rolled.accessory.id] = (inv[rolled.accessory.id] || 0) + 1;

      const prevRolls = { ...(current.accessoryRolls || {}) };
      const existingRoll = prevRolls[rolled.accessory.id];
      if (!existingRoll || rolled.totalScore >= scoreAccessoryRoll(existingRoll)) {
        prevRolls[rolled.accessory.id] = rolled.roll;
      } else {
        keptHigherRoll = true;
      }

      const nextXp = current.xp + 95;
      const nextAccessory = rolled.accessory.id;
      const nextMaxHp = computeEffectiveMaxHealth(current.equippedArmor, nextAccessory, prevRolls);
      const hpDelta = Math.max(0, nextMaxHp - current.maxHealth);
      return {
        ...current,
        inventory: inv,
        xp: nextXp,
        level: levelFromXp(nextXp),
        equippedAccessory: nextAccessory,
        accessoryRolls: prevRolls,
        maxHealth: nextMaxHp,
        health: Math.min(nextMaxHp, current.health + hpDelta),
      };
    });
    audio.playSfx('craft');
    setLastRandomAccessoryRoll(rolled);
    const statParts = [
      rolled.roll.hpBonus > 0 ? `+${rolled.roll.hpBonus} HP` : null,
      rolled.roll.defenseBonus > 0 ? `+${rolled.roll.defenseBonus} DEF` : null,
      rolled.roll.attackBonus > 0 ? `+${rolled.roll.attackBonus} ATK` : null,
    ].filter(Boolean);
    setToast(
      `[${rolled.roll.rarity}] Mendapat ${rolled.accessory.name} (${statParts.join(', ')})!${keptHigherRoll ? ' Stat sebelumnya lebih tinggi dipertahankan.' : ' Langsung terpasang!'}`,
    );
  };

  const equipGear = (id: string, kind: 'weapon' | 'armor' | 'accessory' | 'tool') => {
    if (!profile) return;
    if (
      id !== 'tangan-kosong' &&
      id !== 'kain-lusuh' &&
      id !== 'tanpa-asesoris' &&
      id !== 'tangan' &&
      (profile.inventory[id] || 0) < 1
    ) {
      setToast('Kamu belum memiliki perlengkapan ini.');
      return;
    }
    updateProfile((current) => {
      const nextArmor = kind === 'armor' ? id : current.equippedArmor;
      const nextAccessory = kind === 'accessory' ? id : current.equippedAccessory;
      const nextMaxHp = computeEffectiveMaxHealth(nextArmor, nextAccessory, current.accessoryRolls);
      const hpDelta = nextMaxHp - current.maxHealth;
      const nextHp = hpDelta > 0 ? Math.min(nextMaxHp, current.health + hpDelta) : Math.min(nextMaxHp, current.health);
      return {
        ...current,
        equippedWeapon: kind === 'weapon' ? id : current.equippedWeapon,
        equippedArmor: nextArmor,
        equippedAccessory: nextAccessory,
        equippedTool: kind === 'tool' ? id : current.equippedTool,
        maxHealth: nextMaxHp,
        health: Math.max(1, nextHp),
      };
    });
    setToast(`${itemLabel(id)} terpasang pada karakter.`);
  };

  const runDiscoveryExperiment = () => {
    if (!profile) return;
    const chosen = labSlots.filter(Boolean);
    if (chosen.length < 3) {
      setToast('Pilih 3 bahan berbeda di Meja Penemuan.');
      return;
    }
    const sortedInput = [...chosen].sort().join('+');
    const match = DISCOVERY_EXPERIMENTS.find(
      (exp) => [...exp.ingredients].sort().join('+') === sortedInput,
    );
    if (!match) {
      setToast('Kombinasi belum menghasilkan benda baru. Coba kajian bahan alam & mineral lain.');
      return;
    }
    const missing = match.ingredients.find((mat) => (profile.inventory[mat] || 0) < 1);
    if (missing) {
      setToast(`Stok ${itemLabel(missing)} tidak mencukupi di tas.`);
      return;
    }
    const firstTime = !profile.discoveredExperiments.includes(match.id);
    updateProfile((current) => {
      const inv = { ...current.inventory };
      for (const mat of match.ingredients) {
        inv[mat] = (inv[mat] || 0) - 1;
        if (inv[mat] <= 0) delete inv[mat];
      }
      inv[match.rewardItem] = (inv[match.rewardItem] || 0) + match.rewardAmount;
      const bonusXp = firstTime ? match.xp : Math.round(match.xp * 0.4);
      const nextXp = current.xp + bonusXp;
      return {
        ...current,
        inventory: inv,
        xp: nextXp,
        level: levelFromXp(nextXp),
        completedDiscoveries: current.completedDiscoveries + 1,
        discoveredExperiments: firstTime
          ? [...current.discoveredExperiments, match.id]
          : current.discoveredExperiments,
        torchLit: match.rewardItem === 'obor' ? true : current.torchLit,
      };
    });
    setLabSlots(['', '', '']);
    setToast(`Penemuan Berhasil: ${match.rewardAmount}x ${itemLabel(match.rewardItem)}! ${match.scienceInsight}`);
  };

  const moveItemToVault = (itemId: string, toVault: boolean) => {
    if (!profile) return;
    const qty = Math.max(1, vaultAmount);
    if (toVault) {
      const avail = profile.inventory[itemId] || 0;
      const actual = Math.min(avail, qty);
      if (actual <= 0) return;
      if (vaultTotalCount + actual > homeCapacity) {
        setToast(`Kapasitas gudang penuh (${homeCapacity}). Bangun atau tingkatkan rumahmu!`);
        return;
      }
      updateProfile((current) => {
        const inv = { ...current.inventory };
        inv[itemId] = (inv[itemId] || 0) - actual;
        if (inv[itemId] <= 0) delete inv[itemId];
        return {
          ...current,
          inventory: inv,
          vault: { ...current.vault, [itemId]: (current.vault[itemId] || 0) + actual },
        };
      });
    } else {
      const avail = profile.vault[itemId] || 0;
      const actual = Math.min(avail, qty);
      if (actual <= 0) return;
      updateProfile((current) => {
        const v = { ...current.vault };
        v[itemId] = (v[itemId] || 0) - actual;
        if (v[itemId] <= 0) delete v[itemId];
        return {
          ...current,
          vault: v,
          inventory: { ...current.inventory, [itemId]: (current.inventory[itemId] || 0) + actual },
        };
      });
    }
  };

  const startTechDiscovery = (tech: Technology) => {
    if (!profile) return;
    if (profile.unlockedTechs.includes(tech.id)) {
      setToast('Teknologi ini sudah dikuasai.');
      return;
    }
    if (tech.required && !profile.unlockedTechs.includes(tech.required)) {
      setToast('Selesaikan teknologi sebelumnya terlebih dahulu.');
      return;
    }
    if (profile.coins < tech.cost) {
      setToast(`Butuh ${formatCoins(tech.cost)} koin riset. Berdaganglah di Bursa atau cetak koin emas!`);
      return;
    }
    if (tech.materialRequirement) {
      const missing = Object.entries(tech.materialRequirement).find(
        ([mat, amt]) => (profile.inventory[mat] || 0) < amt,
      );
      if (missing) {
        setToast(`Bahan riset kurang: ${itemLabel(missing[0])} (butuh ${missing[1]}).`);
        return;
      }
    }
    setActiveQuizTech(tech);
    setQuizChoice(null);
    setQuizFeedback('');
  };

  const confirmTechQuiz = () => {
    if (!profile || !activeQuizTech || quizChoice === null) return;
    if (quizChoice !== activeQuizTech.quizPrompt.correct) {
      setQuizFeedback(`Kurang tepat. ${activeQuizTech.quizPrompt.explanation}`);
      return;
    }
    const tech = activeQuizTech;
    if (tech.cost > 0) {
      if (!social.connected) {
        setToast('Hubungkan ke server multiplayer untuk melakukan riset berbayar koin.');
        return;
      }
      social.spendTechCoins(tech.id);
    }
    updateProfile((current) => {
      const inv = { ...current.inventory };
      if (tech.materialRequirement) {
        for (const [mat, amt] of Object.entries(tech.materialRequirement)) {
          inv[mat] = (inv[mat] || 0) - amt;
          if (inv[mat] <= 0) delete inv[mat];
        }
      }
      const nextXp = current.xp + tech.xp;
      return {
        ...current,
        coins: Math.max(0, current.coins - tech.cost),
        inventory: inv,
        xp: nextXp,
        level: levelFromXp(nextXp),
        unlockedTechs: [...current.unlockedTechs, tech.id],
        torchLit: tech.id === 'api' ? true : current.torchLit,
      };
    });
    setActiveQuizTech(null);
    setToast(`Terobosan ${tech.name} berhasil! Kamu memasuki ${ERA_LABELS[tech.era]}.`);
  };

  const findSpaciousHomePlot = (
    preferX: number,
    preferZ: number,
    worldSize: number,
    otherHouses: Array<{ x: number; z: number }>,
  ): { x: number; z: number } => {
    const isClearPlot = (x: number, z: number) =>
      !isInRiver(x, z, worldSize) &&
      otherHouses.every((h) => wrappedDistance(x, z, h.x, h.z, worldSize) >= 11);

    const baseX = Math.round(wrapCoord(preferX, worldSize));
    const baseZ = Math.round(wrapCoord(preferZ, worldSize));
    if (isClearPlot(baseX, baseZ)) return { x: baseX, z: baseZ };

    const maxRadius = Math.max(24, Math.floor(worldSize / 2) - 5);
    for (let radius = 12; radius <= maxRadius; radius += 7) {
      const steps = Math.max(8, Math.round((2 * Math.PI * radius) / 10));
      for (let s = 0; s < steps; s += 1) {
        const angle = (s / steps) * Math.PI * 2;
        const cx = Math.round(wrapCoord(baseX + Math.cos(angle) * radius, worldSize));
        const cz = Math.round(wrapCoord(baseZ + Math.sin(angle) * radius, worldSize));
        if (isClearPlot(cx, cz)) return { x: cx, z: cz };
      }
    }
    return { x: baseX, z: baseZ };
  };

  const buildOrUpgradeHome = (bp: (typeof HOME_BLUEPRINTS)[number]) => {
    if (!profile) return;
    if (profile.homeTier >= bp.tier) {
      setToast('Rumah tingkat ini sudah berdiri di pemukimanmu.');
      return;
    }
    const missing = Object.entries(bp.requirements).find(([mat, qty]) => (profile.inventory[mat] || 0) < qty);
    if (missing) {
      setToast(`Material bangunan kurang: ${itemLabel(missing[0])} (${missing[1]}).`);
      return;
    }
    const worldSize = social.worldMetrics.worldSize;
    const otherHouses = social.players
      .filter((p) => p.personalId !== profile.id && p.homePos)
      .map((p) => p.homePos as { x: number; z: number });

    let hash = 0;
    for (let i = 0; i < profile.id.length; i += 1) hash = (hash * 31 + profile.id.charCodeAt(i)) % 360;
    const angle = (hash * Math.PI) / 180;
    const exploredFar = Math.hypot(worldHud.playerX, worldHud.playerZ) > 8;
    const preferX = exploredFar ? worldHud.playerX + 4 : Math.cos(angle) * 14;
    const preferZ = exploredFar ? worldHud.playerZ + 4 : Math.sin(angle) * 14;
    const nextPos = profile.homePos || findSpaciousHomePlot(preferX, preferZ, worldSize, otherHouses);

    updateProfile((current) => {
      const inv = { ...current.inventory };
      for (const [mat, qty] of Object.entries(bp.requirements)) {
        inv[mat] = (inv[mat] || 0) - qty;
        if (inv[mat] <= 0) delete inv[mat];
      }
      const nextXp = current.xp + bp.tier * 110;
      return {
        ...current,
        inventory: inv,
        homeTier: bp.tier,
        homePos: current.homePos || nextPos,
        xp: nextXp,
        level: levelFromXp(nextXp),
      };
    });
    setToast(`${bp.name} berdiri di (${nextPos.x}, ${nextPos.z}) sebagai Save Point barumu dan terlihat oleh seluruh perintis!`);
  };

  const relocateHomeToCurrentPos = () => {
    if (!profile || !profile.homePos) return;
    const worldSize = social.worldMetrics.worldSize;
    const cx = Math.round(wrapCoord(worldHud.playerX, worldSize));
    const cz = Math.round(wrapCoord(worldHud.playerZ, worldSize));
    if (isInRiver(cx, cz, worldSize)) {
      setToast('Tidak bisa memindahkan rumah di tengah aliran sungai. Berjalanlah ke dataran kering.');
      return;
    }
    const crowded = social.players.some(
      (p) =>
        p.personalId !== profile.id &&
        p.homePos &&
        wrappedDistance(cx, cz, p.homePos.x, p.homePos.z, worldSize) < 11,
    );
    if (crowded) {
      setToast('Lahan terlalu dekat dengan rumah pemain lain (min. 11m agar pemukiman leluasa).');
      return;
    }
    updateProfile((current) => ({
      ...current,
      homePos: { x: cx, z: cz },
    }));
    setToast(`Rumah & Save Point dipindahkan ke koordinat baru (${cx}, ${cz})!`);
  };

  const craftOrToggleVehicle = (v: (typeof VEHICLE_BLUEPRINTS)[number]) => {
    if (!profile) return;
    if (profile.ownedVehicles.includes(v.id)) {
      const nextActive = profile.activeVehicle === v.id ? null : v.id;
      updateProfile((current) => ({ ...current, activeVehicle: nextActive }));
      setToast(nextActive ? `Mengendarai ${v.name} (${v.speedKmh} km/j).` : `Turun dari ${v.name}.`);
      return;
    }
    const missing = Object.entries(v.requirements).find(([mat, qty]) => (profile.inventory[mat] || 0) < qty);
    if (missing) {
      setToast(`Komponen kendaraan kurang: ${itemLabel(missing[0])} (${missing[1]}).`);
      return;
    }
    updateProfile((current) => {
      const inv = { ...current.inventory };
      for (const [mat, qty] of Object.entries(v.requirements)) {
        inv[mat] = (inv[mat] || 0) - qty;
        if (inv[mat] <= 0) delete inv[mat];
      }
      const nextXp = current.xp + 160;
      return {
        ...current,
        inventory: inv,
        ownedVehicles: [...current.ownedVehicles, v.id],
        activeVehicle: v.id,
        xp: nextXp,
        level: levelFromXp(nextXp),
      };
    });
    setToast(`${v.name} selesai dirakit dan langsung digunakan!`);
  };

  const consumeFoodOrRest = () => {
    if (!profile) return;
    if ((profile.inventory.sup_ikan_herbal || 0) > 0) {
      updateProfile((current) => {
        const inv = { ...current.inventory };
        inv.sup_ikan_herbal -= 1;
        if (inv.sup_ikan_herbal <= 0) delete inv.sup_ikan_herbal;
        return {
          ...current,
          inventory: inv,
          health: Math.min(current.maxHealth, current.health + 85),
          stamina: Math.min(current.maxStamina, current.stamina + 75),
        };
      });
      setToast('Menyantap Sup Ikan Herbal (+85 HP, +75 Stamina).');
      return;
    }
    if ((profile.inventory.nasi_hangat || 0) > 0) {
      updateProfile((current) => {
        const inv = { ...current.inventory };
        inv.nasi_hangat -= 1;
        if (inv.nasi_hangat <= 0) delete inv.nasi_hangat;
        return {
          ...current,
          inventory: inv,
          health: Math.min(current.maxHealth, current.health + 60),
          stamina: Math.min(current.maxStamina, current.stamina + 50),
        };
      });
      setToast('Menyantap Nasi Energi (+60 HP, +50 Stamina).');
      return;
    }
    if ((profile.inventory.ikan_bakar || 0) > 0) {
      updateProfile((current) => {
        const inv = { ...current.inventory };
        inv.ikan_bakar -= 1;
        if (inv.ikan_bakar <= 0) delete inv.ikan_bakar;
        return {
          ...current,
          inventory: inv,
          health: Math.min(current.maxHealth, current.health + 55),
          stamina: Math.min(current.maxStamina, current.stamina + 40),
        };
      });
      setToast('Menyantap Ikan Bakar Kolam (+55 HP, +40 Stamina).');
      return;
    }
    if ((profile.inventory.daging_bakar || 0) > 0) {
      updateProfile((current) => {
        const inv = { ...current.inventory };
        inv.daging_bakar -= 1;
        if (inv.daging_bakar <= 0) delete inv.daging_bakar;
        return {
          ...current,
          inventory: inv,
          health: Math.min(current.maxHealth, current.health + 45),
          stamina: Math.min(current.maxStamina, current.stamina + 30),
        };
      });
      setToast('Menyantap Daging Panggang (+45 HP, +30 Stamina).');
      return;
    }
    audio.playSfx('heal');
    updateProfile((current) => ({
      ...current,
      health: Math.min(current.maxHealth, current.health + 20),
      stamina: Math.min(current.maxStamina, current.stamina + 35),
    }));
    setToast('Beristirahat sejenak (+20 HP, +35 Stamina).');
  };

  const toggleTorch = () => {
    if (!profile) return;
    if ((profile.inventory.obor || 0) < 1 && !profile.unlockedTechs.includes('api')) {
      setToast('Tempa Obor Damar (Kayu + Serat + Batu) atau temukan Api terlebih dahulu!');
      return;
    }
    updateProfile((current) => ({ ...current, torchLit: !current.torchLit }));
  };

  const toggleVehicleMount = () => {
    if (!profile) return;
    if (profile.ownedVehicles.length === 0) {
      setToast('Rakit kendaraan di tab Rumah & Armada terlebih dahulu.');
      return;
    }
    updateProfile((current) => ({
      ...current,
      activeVehicle: current.activeVehicle ? null : current.ownedVehicles[current.ownedVehicles.length - 1],
    }));
  };

  const lastSkillCastAtRef = useRef(0);
  const castElementalSkill = (skill: SkillType) => {
    if (!profile) return;
    const check = evaluateSkillAvailability(skill, profile);
    if (!check.ready || !check.matchedMaterial) {
      audio.playSfx('ui_click');
      setToast(check.lockReason || 'Jurus survival belum memenuhi syarat.');
      return;
    }

    const now = performance.now();
    if (now - lastSkillCastAtRef.current < 650) return;
    lastSkillCastAtRef.current = now;

    const consumed = check.matchedMaterial;
    const staminaCost = check.spec.staminaCost;
    const healGain = skill === 'heal' ? consumed.healAmount || 28 : 0;

    updateProfile((current) => {
      const inv = { ...current.inventory };
      inv[consumed.itemId] = (inv[consumed.itemId] || 0) - consumed.qty;
      if (inv[consumed.itemId] <= 0) delete inv[consumed.itemId];
      return {
        ...current,
        inventory: inv,
        stamina: Math.max(0, current.stamina - staminaCost),
        health:
          skill === 'heal'
            ? Math.min(current.maxHealth, current.health + healGain)
            : current.health,
      };
    });

    worldRef.current?.castSkill(skill);
    if (skill === 'fire') {
      audio.playSfx('spell_fire');
      if (worldHud.zoneSafety === 'danger') markCombatActivity(false);
      setToast(`Bola Api (-${consumed.qty}x ${itemLabel(consumed.itemId)}, -${staminaCost} STM)`);
    } else if (skill === 'ice') {
      audio.playSfx('spell_ice');
      if (worldHud.zoneSafety === 'danger') markCombatActivity(false);
      setToast(`Embun Beku (-${consumed.qty}x ${itemLabel(consumed.itemId)}, -${staminaCost} STM)`);
    } else if (skill === 'lightning') {
      audio.playSfx('spell_lightning');
      if (worldHud.zoneSafety === 'danger') markCombatActivity(false);
      setToast(`Halilintar (-${consumed.qty}x ${itemLabel(consumed.itemId)}, -${staminaCost} STM)`);
    } else {
      audio.playSfx('heal');
      setToast(`Pemulihan Survival (+${healGain} HP, pakai ${consumed.qty}x ${itemLabel(consumed.itemId)})`);
    }
  };

  const WEATHER_SEQUENCE: WeatherMode[] = ['auto', 'petals', 'rain', 'snow', 'clear'];
  const WEATHER_LABELS: Record<WeatherMode, string> = {
    auto: 'Cuaca Auto',
    petals: 'Kelopak',
    rain: 'Hujan',
    snow: 'Salju',
    clear: 'Cerah',
  };
  const cycleWeatherMode = () => {
    setWeatherMode((prev) => {
      const idx = WEATHER_SEQUENCE.indexOf(prev);
      return WEATHER_SEQUENCE[(idx + 1) % WEATHER_SEQUENCE.length];
    });
  };

  const selectManualMode = () => {
    setAutoMode((prev) => {
      if (prev !== 'manual') {
        setToast('Mode Manual aktif. Gerak dan serang secara manual.');
      }
      return 'manual';
    });
  };

  const toggleAutoMode = (mode: Exclude<AutoActionMode, 'manual'>) => {
    setAutoMode((prev) => {
      if (prev === mode) {
        setToast('Mode otomatis dihentikan (kembali ke Manual).');
        return 'manual';
      }
      if (mode === 'gather' && activeCaveIdRef.current) {
        setToast('Di dalam gua tidak ada tumbuhan liar—aktifkan Auto Gali, Auto Berburu, atau Auto Semua!');
      } else {
        const label =
          mode === 'gather'
            ? 'Auto Kumpul aktif — mengumpulkan sumber daya alam terus-menerus sampai dihentikan.'
            : mode === 'mine'
              ? activeCaveIdRef.current
                ? 'Auto Gali aktif — menambang mineral di dalam gua terus-menerus sampai dihentikan.'
                : 'Auto Gali aktif — menuju Portal Gua terdekat lalu otomatis menambang mineral!'
              : mode === 'hunt'
                ? activeCaveIdRef.current
                  ? 'Auto Berburu aktif — memburu monster gua & bos terus-menerus sampai dihentikan.'
                  : 'Auto Berburu aktif — memburu hewan buas terus-menerus sampai dihentikan.'
                : activeCaveIdRef.current
                  ? 'Auto Semua aktif — menambang mineral & bertarung di dalam gua secara otomatis!'
                  : 'Auto Semua aktif — kumpul sumber daya, gali gua, dan berburu otomatis sampai dihentikan.';
        setToast(label);
      }
      return mode;
    });
  };

  const inventoryKeys = profile ? Object.keys(profile.inventory).filter((k) => (profile.inventory[k] || 0) > 0) : [];

  useEffect(() => {
    if (!profile) return;
    if (inventoryKeys.length === 0) {
      if (marketSellItem !== '') setMarketSellItem('');
      if (tradeItem !== '') setTradeItem('');
      if (postItem !== '') setPostItem('');
      return;
    }
    if (!inventoryKeys.includes(marketSellItem)) setMarketSellItem(inventoryKeys[0]);
    if (!inventoryKeys.includes(tradeItem)) setTradeItem(inventoryKeys[0]);
    if (!inventoryKeys.includes(postItem)) setPostItem(inventoryKeys[0]);
  }, [profile, inventoryKeys.join(','), marketSellItem, tradeItem, postItem]);

  const ownedFishIds = useMemo(
    () =>
      profile
        ? FISH_SPECIES.map((f) => f.id).filter((id) => (profile.inventory[id] || 0) > 0)
        : [],
    [profile],
  );

  useEffect(() => {
    if (!profile) return;
    if (ownedFishIds.length === 0) {
      if (galleryFishId !== '') setGalleryFishId('');
      if (auctionFishId !== '') setAuctionFishId('');
      return;
    }
    if (!ownedFishIds.includes(galleryFishId as StrangeFishId)) setGalleryFishId(ownedFishIds[0]);
    if (!ownedFishIds.includes(auctionFishId as StrangeFishId)) setAuctionFishId(ownedFishIds[0]);
  }, [profile, ownedFishIds.join(','), galleryFishId, auctionFishId]);

  useEffect(() => {
    if (activeTab !== 'bursa') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeTab]);

  // Storyline Surprise Trigger Effect
  useEffect(() => {
    if (!profile || activeStory || activeQuizTech || liveTradeModalOpen) return;
    const done = new Set(profile.completedStories || []);
    const inv = profile.inventory || {};
    const ores = profile.discoveredOres || [];
    const checks: Array<{ id: string; ready: boolean }> = [
      { id: 'story_lentera_desa', ready: worldHud.nearestPondDist < 14 || profile.xp >= 24 },
      { id: 'story_gua_bergema', ready: worldHud.nearCave || (profile.miningXp || 0) >= 10 },
      { id: 'story_ikan_bercahaya', ready: (profile.discoveredFish || []).length >= 1 },
      { id: 'story_niaga_nusantara', ready: profile.homeTier >= 1 },
      {
        id: 'story_harta_berlian',
        ready:
          ores.includes('perak') ||
          ores.includes('berlian') ||
          (inv.perak || 0) > 0 ||
          (inv.berlian || 0) > 0,
      },
      {
        id: 'story_era_digital_toko',
        ready: profile.homeTier >= 4 || currentEra === 'digital' || currentEra === 'mutakhir',
      },
    ];
    const match = checks.find((c) => c.ready && !done.has(c.id) && !dismissedStoriesRef.current.has(c.id));
    if (!match) return;
    const chapter = STORY_CHAPTERS.find((ch) => ch.id === match.id);
    if (chapter) {
      setStoryOutcome(null);
      setActiveStory(chapter);
      audio.playSfx('level_up');
    }
  }, [
    profile,
    activeStory,
    activeQuizTech,
    liveTradeModalOpen,
    worldHud.nearestPondDist,
    worldHud.nearCave,
    currentEra,
  ]);

  const handleStoryChoice = (chapter: StoryChapter, choice: StoryChoice) => {
    if (!profile) return;
    const alreadyDone = (profile.completedStories || []).includes(chapter.id);
    if (!alreadyDone) {
      updateProfile((current) => {
        const inv = { ...current.inventory };
        if (choice.rewardItems) {
          for (const [mat, qty] of Object.entries(choice.rewardItems)) {
            inv[mat] = (inv[mat] || 0) + qty;
          }
        }
        const nextXp = current.xp + (choice.rewardXp || 0);
        const nextMiningXp = (current.miningXp || 0) + (choice.rewardMiningXp || 0);
        const nextMiningLevel = Math.max(current.miningLevel || 1, miningLevelFromXp(nextMiningXp));
        return {
          ...current,
          inventory: inv,
          xp: nextXp,
          level: levelFromXp(nextXp),
          miningXp: nextMiningXp,
          miningLevel: nextMiningLevel,
          completedStories: Array.from(new Set([...(current.completedStories || []), chapter.id])),
        };
      });
      audio.playSfx('craft');
    }
    setStoryOutcome({ choiceLabel: choice.label, twistText: choice.twistText });
  };

  // Draggable bottom dock pointer handlers
  useEffect(() => {
    if (!draggingHud) return;
    const onMove = (e: PointerEvent) => {
      const drag = hudDragRef.current;
      if (!drag) return;
      const dx = Math.max(drag.minDx, Math.min(drag.maxDx, e.clientX - drag.startX));
      const dy = Math.max(drag.minDy, Math.min(drag.maxDy, e.clientY - drag.startY));
      const nextPoint = {
        x: Math.round(drag.originX + dx),
        y: Math.round(drag.originY + dy),
      };
      setHudOffsets((prev) => ({ ...prev, [drag.panelId]: nextPoint }));
    };
    const onUp = () => {
      setDraggingHud(null);
      hudDragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingHud]);

  useEffect(() => {
    safeSetStorage(HUD_OFFSETS_KEY, JSON.stringify(hudOffsets));
  }, [hudOffsets]);

  const startHudDrag = (
    panelId: HudPanelId,
    e: React.PointerEvent<HTMLElement>,
    panelEl?: HTMLElement | null,
    ignoreInteractiveChildren = false,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (ignoreInteractiveChildren) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button:not(.hud-drag-grip), input, textarea, select, a')) {
        return;
      }
    }
    e.preventDefault();
    e.stopPropagation();
    const targetPanel = panelEl || e.currentTarget;
    const rect = targetPanel.getBoundingClientRect();
    const stageRect = shellRef.current?.querySelector('.world-stage')?.getBoundingClientRect();
    const minLeft = stageRect ? stageRect.left + 4 : 4;
    const maxRight = stageRect ? stageRect.right - 4 : window.innerWidth - 4;
    const minTop = stageRect ? stageRect.top + 4 : 4;
    const maxBottom = stageRect ? stageRect.bottom - 4 : window.innerHeight - 4;
    const origin = hudOffsets[panelId] || { x: 0, y: 0 };
    hudDragRef.current = {
      panelId,
      startX: e.clientX,
      startY: e.clientY,
      originX: origin.x,
      originY: origin.y,
      minDx: Math.min(0, minLeft - rect.left),
      maxDx: Math.max(0, maxRight - rect.right),
      minDy: Math.min(0, minTop - rect.top),
      maxDy: Math.max(0, maxBottom - rect.bottom),
    };
    setDraggingHud(panelId);
  };

  const hasAnyHudMoved = useMemo(
    () => (Object.values(hudOffsets) as Array<{ x: number; y: number }>).some((pt) => pt.x !== 0 || pt.y !== 0),
    [hudOffsets],
  );

  const resetAllHudOffsets = () => {
    setHudOffsets({ ...DEFAULT_HUD_OFFSETS });
    setToast('Posisi seluruh panel HUD dikembalikan ke tata letak awal.');
  };

  const hudTransformStyle = (panelId: HudPanelId) => ({
    ['--hud-x' as string]: `${hudOffsets[panelId].x}px`,
    ['--hud-y' as string]: `${hudOffsets[panelId].y}px`,
  });

  useEffect(() => {
    if (!profile || activeTab !== 'dunia' || activeQuizTech || activeStory) return;
    const onHotkey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '1') worldRef.current?.gatherNearest();
      else if (e.key === '2') worldRef.current?.attackNearest();
      else if (e.key === '3') toggleTorch();
      else if (e.key === '4') toggleVehicleMount();
      else if (e.key === '5') consumeFoodOrRest();
      else if (e.key === '6') {
        if (!profile.homePos) {
          setToast('Kamu belum membangun rumah. Bangun di tab Rumah & Armada.');
        } else {
          worldRef.current?.moveToHome(profile.homePos);
        }
      } else if (e.key === '7') {
        worldRef.current?.castFishingNearest();
      } else if (e.key === 'g' || e.key === 'G') {
        worldRef.current?.mineNearest();
      } else if (e.key === '8') {
        toggleAutoMode('gather');
      } else if (e.key === 'm' || e.key === 'M') {
        toggleAutoMode('mine');
      } else if (e.key === '9') {
        toggleAutoMode('hunt');
      } else if (e.key === 'n' || e.key === 'N') {
        toggleAutoMode('all');
      } else if (e.key === '0') {
        selectManualMode();
      } else if (e.key === 'z' || e.key === 'Z') {
        castElementalSkill('fire');
      } else if (e.key === 'x' || e.key === 'X') {
        castElementalSkill('ice');
      } else if (e.key === 'c' || e.key === 'C') {
        castElementalSkill('lightning');
      } else if (e.key === 'v' || e.key === 'V') {
        castElementalSkill('heal');
      } else if (e.key === 'h' || e.key === 'H') {
        setHudHidden((h) => !h);
      } else if (e.key === 'f' || e.key === 'F') {
        if (isBrowserFullscreen || isStageExpanded) {
          void minimizeScreen();
        } else {
          void enterFullScreen();
        }
      }
    };
    window.addEventListener('keydown', onHotkey);
    return () => window.removeEventListener('keydown', onHotkey);
  }, [profile, activeTab, activeQuizTech, activeStory, worldHud.zoneSafety, isBrowserFullscreen, isStageExpanded]);

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const active = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
      setIsBrowserFullscreen(active);
      if (!active) {
        setIsStageExpanded(false);
      }
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const enterFullScreen = async () => {
    setIsStageExpanded(true);
    setMobileNavOpen(false);
    const target = (shellRef.current || document.documentElement) as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (!document.fullscreenElement) {
        if (typeof target.requestFullscreen === 'function') {
          await target.requestFullscreen();
        } else if (typeof target.webkitRequestFullscreen === 'function') {
          await target.webkitRequestFullscreen();
        }
      }
    } catch {
      // Tetap gunakan mode layar luas penuh 100vh bila iframe/browser membatasi Fullscreen API
    }
  };

  const minimizeScreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const wasFullscreen = Boolean(document.fullscreenElement || doc.webkitFullscreenElement || isStageExpanded);
    setIsStageExpanded(false);
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Abaikan bila browser menolak keluar fullscreen secara terprogram
    }
    // Bila memang sedang tidak di mode layar penuh & berada di Dunia Bumi, ringkas/buka panel HUD
    if (!wasFullscreen && activeTab === 'dunia') {
      const allMinimized = infoMinimized && radarMinimized && vitalsMinimized && !chatOpen;
      if (allMinimized) {
        setInfoMinimized(false);
        setRadarMinimized(false);
        setVitalsMinimized(false);
      } else {
        setInfoMinimized(true);
        setRadarMinimized(true);
        setVitalsMinimized(true);
        setChatOpen(false);
      }
    }
  };

  if (!profile) {
    return (
      <LoginScreen
        savedProfiles={savedProfilesList}
        initialError={loginError}
        isSubmitting={authBusy}
        onEnter={enterAccount}
        onRemoveSaved={removeSavedProfile}
      />
    );
  }

  const filteredRecipes = CRAFTING_RECIPES.filter((r) => craftFilter === 'semua' || r.category === craftFilter);
  const hasFireTech = profile.unlockedTechs.includes('api');

  const leaderboard = [
    {
      personalId: profile.id,
      playerName: profile.name,
      era: currentEra,
      level: profile.level,
      homeTier: profile.homeTier,
      resourceScore: computeResourceScore(profile),
      isSelf: true,
    },
    ...social.players
      .filter((p) => p.personalId !== profile.id)
      .map((p) => ({
        personalId: p.personalId,
        playerName: p.playerName,
        era: p.era || 'kegelapan',
        level: p.level || 1,
        homeTier: p.homeTier || 0,
        resourceScore: p.resourceScore || 0,
        isSelf: false,
      })),
  ].sort((a, b) => b.resourceScore - a.resourceScore);

  const pendingBursaCount = social.tradeOffers.length + social.parcels.length;
  const onlineOtherPlayers = social.players.filter((p) => p.personalId !== profile.id);
  const liveSelectedRemote = selectedRemote
    ? social.players.find((p) => p.personalId === selectedRemote.personalId) || selectedRemote
    : null;

  const navItems: { id: TabKey; label: string }[] = [
    { id: 'dunia', label: 'Dunia Bumi' },
    { id: 'tempa', label: 'Tempa & Lab' },
    { id: 'peradaban', label: 'Peradaban' },
    { id: 'alam', label: 'Ensiklopedia Alam' },
    { id: 'bursa', label: pendingBursaCount > 0 ? `Bursa Pemain (${pendingBursaCount})` : 'Bursa Pemain' },
    { id: 'rumah', label: 'Rumah & Armada' },
  ];

  const filteredChat = social.messages.filter((m) => !m.channel || m.channel === chatChannel);

  const isFullModeActive = isBrowserFullscreen || (activeTab === 'dunia' && isStageExpanded);

  const openCoinHub = () => {
    setActiveTab('bursa');
    setMobileNavOpen(false);
    window.setTimeout(() => {
      document.getElementById('bursa-coin-hub')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 90);
  };

  const raidLevelInUse = social.party?.raidLevel || activeRaidBossLevel;
  const atapBossPreview = getCaveBossSpec('gua_atap', raidLevelInUse);
  const partyPendingLootCount = social.party?.pendingLoot?.length || 0;

  const renderPartyCoopPanel = (fromModal = false) => (
    <div className="party-coop-panel">
      <div className="party-coop-intro">
        <div>
          <strong>Kerja Sama Grup Bos Monster Gua Atap (Lv.1–10)</strong>
          <p>
            Masuk ke <strong>Gua Atap (52, -44)</strong> bersama anggota kelompokmu. Bos dapat dikalahkan bersama-sama,
            dan hasil drop Bos dapat dibagi <strong>Otomatis Bergilir</strong> atau melalui <strong>Persetujuan Kelompok</strong>.
          </p>
        </div>
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            if (fromModal) setPartyModalOpen(false);
            setActiveTab('dunia');
            window.setTimeout(() => worldRef.current?.navigateToPortal('gua_atap'), 80);
          }}
        >
          <DoorOpen size={15} /> Pergi ke Portal Gua Atap
        </button>
      </div>

      {social.party ? (
        <div className="party-active-card">
          <div className="party-active-head">
            <div>
              <span className="party-badge-live">Kelompok Aktif · {social.party.members.length}/6 Anggota</span>
              <h4>{social.party.name}</h4>
            </div>
            <button
              type="button"
              className="btn-outline"
              onClick={async () => {
                const res = await social.leaveParty();
                if (!res.ok && res.error) setToast(res.error);
              }}
            >
              Keluar Kelompok
            </button>
          </div>

          <div className="party-members-strip">
            {social.party.members.map((m) => {
              const isLeader = m.personalId === social.party?.leaderId;
              const isSelf = m.personalId === profile.id;
              return (
                <div key={m.personalId} className={`party-member-chip ${isSelf ? 'self' : ''}`}>
                  {isLeader ? <Crown size={13} /> : <Users size={13} />}
                  <span>
                    {m.playerName}
                    {isSelf ? ' (Kamu)' : ''}
                    {isLeader ? ' · Ketua' : ''}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="party-settings-grid">
            <div className="party-setting-box">
              <label>Mode Pembagian Drop Bos</label>
              <div className="party-mode-btns">
                <button
                  type="button"
                  className={social.party.lootMode === 'auto' ? 'active' : ''}
                  disabled={social.party.leaderId !== profile.id}
                  onClick={async () => {
                    const res = await social.setPartyLootMode('auto');
                    if (!res.ok && res.error) setToast(res.error);
                  }}
                >
                  Bagi Otomatis
                </button>
                <button
                  type="button"
                  className={social.party.lootMode === 'approval' ? 'active' : ''}
                  disabled={social.party.leaderId !== profile.id}
                  onClick={async () => {
                    const res = await social.setPartyLootMode('approval');
                    if (!res.ok && res.error) setToast(res.error);
                  }}
                >
                  Persetujuan Kelompok
                </button>
              </div>
              <small>
                {social.party.leaderId === profile.id
                  ? social.party.lootMode === 'auto'
                    ? 'Drop Bos otomatis dibagikan bergilir ke setiap anggota kelompok.'
                    : 'Drop Bos masuk antrean persetujuan agar kelompok sepakat siapa penerimanya.'
                  : `Diatur oleh Ketua · Mode saat ini: ${social.party.lootMode === 'auto' ? 'Bagi Otomatis' : 'Persetujuan Kelompok'}`}
              </small>
            </div>

            <div className="party-setting-box">
              <label>Tingkat Bos Gua Atap (Lv.1–10)</label>
              <div className="party-level-pills">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={social.party?.raidLevel === lvl ? 'active' : ''}
                    disabled={social.party?.leaderId !== profile.id}
                    onClick={async () => {
                      setActiveRaidBossLevel(lvl);
                      const res = await social.setPartyLootMode(social.party?.lootMode || 'auto', lvl);
                      if (!res.ok && res.error) setToast(res.error);
                    }}
                  >
                    Lv.{lvl}
                  </button>
                ))}
              </div>
              {atapBossPreview && (
                <small>
                  Target: <strong>{atapBossPreview.name}</strong> · HP {atapBossPreview.maxHealth} · +{atapBossPreview.coinsReward} Koin/orang
                </small>
              )}
            </div>
          </div>

          <div className="party-pending-loot-box">
            <div className="party-pending-head">
              <strong>Antrean Persetujuan Drop Bos ({partyPendingLootCount})</strong>
              <span>Ketua atau mayoritas anggota menyetujui pembagian barang</span>
            </div>
            {partyPendingLootCount === 0 ? (
              <p className="empty-note">
                Belum ada drop yang menunggu persetujuan. Kalahkan Bos Monster di Gua Atap bersama kelompokmu!
              </p>
            ) : (
              <div className="party-loot-list">
                {social.party.pendingLoot.map((loot) => {
                  const defaultRec = lootRecipientMap[loot.id] || social.party?.members[0]?.personalId || profile.id;
                  const alreadyApproved = loot.approvals.includes(profile.id);
                  const neededApprovals = Math.max(1, Math.ceil((social.party?.members.length || 1) / 2));
                  return (
                    <div key={loot.id} className="party-loot-row">
                      <div>
                        <strong>
                          {loot.quantity}x {itemLabel(loot.itemId)}
                        </strong>
                        <small>
                          Dari {loot.bossName} · Setuju: {loot.approvals.length}/{neededApprovals}
                        </small>
                      </div>
                      <div className="party-loot-actions">
                        <select
                          value={defaultRec}
                          onChange={(e) =>
                            setLootRecipientMap((prev) => ({ ...prev, [loot.id]: e.target.value }))
                          }
                          aria-label="Pilih penerima drop bos"
                        >
                          {social.party?.members.map((m) => (
                            <option key={m.personalId} value={m.personalId}>
                              Berikan ke: {m.playerName}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={alreadyApproved && social.party?.leaderId !== profile.id}
                          onClick={async () => {
                            const res = await social.approvePartyLoot(loot.id, defaultRec);
                            if (!res.ok && res.error) setToast(res.error);
                          }}
                        >
                          {social.party?.leaderId === profile.id
                            ? 'Setujui & Bagikan'
                            : alreadyApproved
                              ? 'Sudah Setuju'
                              : 'Setujui Drop'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="party-lobby-grid">
          <div className="party-create-box">
            <h4>Buat Kelompok Baru</h4>
            <div className="gallery-form-row">
              <input
                type="text"
                value={partyNameInput}
                onChange={(e) => setPartyNameInput(e.target.value)}
                maxLength={28}
                placeholder="Nama kelompok (misal: Tim Gua Atap)"
              />
              <select
                value={partyCreateMode}
                onChange={(e) => setPartyCreateMode(e.target.value as 'auto' | 'approval')}
              >
                <option value="auto">Drop: Bagi Otomatis</option>
                <option value="approval">Drop: Persetujuan Kelompok</option>
              </select>
              <select
                value={activeRaidBossLevel}
                onChange={(e) => setActiveRaidBossLevel(Number(e.target.value) || 1)}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    Bos Gua Atap Lv.{lvl}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={async () => {
                const res = await social.createParty(partyNameInput, partyCreateMode, activeRaidBossLevel);
                if (!res.ok && res.error) setToast(res.error);
              }}
            >
              <Users size={15} /> Bentuk Kelompok Co-op
            </button>
          </div>

          <div className="party-list-box">
            <h4>Daftar Kelompok Aktif ({social.allParties.length})</h4>
            {social.allParties.length === 0 ? (
              <p className="empty-note">Belum ada kelompok aktif. Buat kelompok baru dan ajak pemain lain bergabung!</p>
            ) : (
              <div className="party-join-list">
                {social.allParties.map((p) => (
                  <div key={p.id} className="party-join-row">
                    <div>
                      <strong>{p.name}</strong>
                      <small>
                        {p.members.length}/6 Anggota · Bos Lv.{p.raidLevel} ·{' '}
                        {p.lootMode === 'auto' ? 'Bagi Otomatis' : 'Persetujuan'}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="btn-outline"
                      disabled={p.members.length >= 6}
                      onClick={async () => {
                        const res = await social.joinParty(p.id);
                        if (!res.ok && res.error) setToast(res.error);
                      }}
                    >
                      {p.members.length >= 6 ? 'Penuh' : 'Gabung'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={shellRef}
      className={activeTab === 'dunia' && isStageExpanded ? 'mmo-shell stage-focused' : 'mmo-shell'}
    >
      {/* 3-Zone Top Bar Contract */}
      <header className="mmo-header">
        <AppLogo />

        <nav className={mobileNavOpen ? 'mmo-nav open' : 'mmo-nav'}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={activeTab === item.id ? 'active' : ''}
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="mmo-header-actions" style={{ position: 'relative' }}>
          <button
            type="button"
            className="header-stat-readout"
            onClick={openCoinHub}
            title="Saldo Koin Nusantara — Klik untuk lihat cara mendapat & menukar koin"
          >
            <Coins size={15} />
            <span className="tabular-nums">{formatCoins(profile.coins)}</span>
          </button>
          <button
            type="button"
            className="header-icon-btn"
            onClick={() => audio.setMusicEnabled((e) => !e)}
            aria-label={audio.musicEnabled ? 'Bisukan musik dan suara' : 'Nyalakan musik dan suara'}
            title={audio.musicEnabled ? `Musik: ${audio.currentTrack.title}` : 'Musik dibisukan'}
          >
            {audio.musicEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button
            type="button"
            className={audioMixerOpen ? 'header-icon-btn active-mixer' : 'header-icon-btn'}
            onClick={() => setAudioMixerOpen((o) => !o)}
            aria-label="Buka mixer musik & volume"
            title="Mixer BGM, SFX & Suara Alam"
          >
            <SlidersHorizontal size={15} />
          </button>
          <button
            type="button"
            className={isFullModeActive ? 'header-icon-btn active-mixer' : 'header-icon-btn'}
            onClick={() => void enterFullScreen()}
            aria-label="Full Screen"
            title="Full Screen / Layar Penuh (F)"
          >
            <Maximize size={15} />
          </button>
          <button
            type="button"
            className="header-icon-btn"
            onClick={() => void minimizeScreen()}
            aria-label="Minimize"
            title={isFullModeActive ? 'Minimize / Keluar dari Layar Penuh' : 'Minimize / Ringkas Panel HUD'}
          >
            <Minimize size={15} />
          </button>
          <button
            type="button"
            className="header-icon-btn mobile-only"
            onClick={() => setMobileNavOpen((o) => !o)}
            aria-label="Menu navigasi"
          >
            {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
          <button type="button" className="account-btn" onClick={logout} title="Keluar akun">
            <span>{profile.name}</span>
            <LogOut size={14} />
          </button>

          <AudioMixerPanel
            open={audioMixerOpen}
            onClose={() => setAudioMixerOpen(false)}
            volumes={audio.volumes}
            onSetMuted={audio.setMuted}
            onSetVolume={audio.setChannelVolume}
            currentTrack={audio.currentTrack}
            manualTrack={audio.manualTrack}
            combatIntensity={audio.combatIntensity}
            tracks={audio.tracks}
            onSelectTrack={audio.selectTrack}
          />
        </div>
      </header>

      {social.connectionMode === 'conflict' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-400/35 bg-rose-950/90 px-4 py-2 text-xs text-rose-100"
        >
          <span>
            <strong>Sesi Digantikan / Konflik Lintas Perangkat:</strong> Akun <strong>{profile.id}</strong> sedang aktif di perangkat atau tab lain sehingga transaksi di sini dijeda.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={authBusy}
              onClick={() =>
                void enterAccount({
                  mode: 'login',
                  id: profile.id,
                  name: profile.name,
                  pin: '',
                  existingProfile: profile,
                  forceTakeover: true,
                })
              }
              className="rounded border border-emerald-300/45 bg-emerald-400/20 px-2.5 py-1 font-bold text-emerald-100 hover:bg-emerald-400/30 disabled:opacity-40"
            >
              Ambil Alih Sesi ke Sini
            </button>
            <button
              type="button"
              onClick={logout}
              className="rounded border border-rose-300/40 bg-rose-400/20 px-2.5 py-1 font-bold text-rose-100 hover:bg-rose-400/30"
            >
              Keluar &amp; Ganti Akun
            </button>
          </div>
        </div>
      )}

      {/* DUNIA BUMI: Full-Viewport Albion / Ragnarok 3D Open World */}
      {activeTab === 'dunia' && (
        <main className="world-stage">
          <WorldScene
            ref={worldRef}
            currentPlayerId={profile.id}
            currentPlayerName={profile.name}
            currentEra={currentEra}
            hasFireTech={hasFireTech}
            worldSize={social.worldMetrics.worldSize}
            localAppearance={{
              era: currentEra,
              equippedWeapon: profile.equippedWeapon,
              equippedArmor: profile.equippedArmor,
              equippedAccessory: profile.equippedAccessory || 'tanpa-asesoris',
              equippedTool: profile.equippedTool,
              activeVehicle: profile.activeVehicle,
              torchLit: profile.torchLit,
              isLocal: true,
            }}
            localHomeTier={profile.homeTier}
            localHomePos={profile.homePos}
            speedMultiplier={activeVehicleObj ? activeVehicleObj.speedMultiplier : 1}
            remotePlayers={social.players}
            farmPlots={profile.farmPlots}
            weaponDamage={totalAttack}
            armorDefense={totalDefense}
            fishingRod={activeFishingRod}
            timeMode={timeMode}
            weatherMode={weatherMode}
            bloomEnabled={bloomEnabled}
            autoMode={activeQuizTech || activeStory ? 'manual' : autoMode}
            activeCaveId={activeCaveId}
            activeRaidBossLevel={activeCaveId === 'gua_atap' ? raidLevelInUse : 1}
            raidBossHpOverride={
              social.raidBoss &&
              activeCaveId &&
              social.raidBoss.caveId === activeCaveId &&
              social.raidBoss.bossLevel === (activeCaveId === 'gua_atap' ? raidLevelInUse : 1)
                ? { hp: social.raidBoss.hp, maxHp: social.raidBoss.maxHp, defeated: social.raidBoss.defeated }
                : null
            }
            onEnterCave={(cid) => {
              setActiveCaveId(cid);
              const spec = getCaveDefinition(cid);
              setToast(
                `Memasuki ${spec.name} (${spec.levelRange})! Gali mineral dengan tombol G / Gali, atau aktifkan Auto Gali / Auto Semua.`,
              );
            }}
            onExitCave={() => {
              setActiveCaveId(null);
              setToast('Keluar dari gua kembali ke Alam Bebas Nusantara.');
            }}
            onCaveBlocked={(reason) => setToast(reason)}
            onDamageBoss={(cid, lvl, dmg) => {
              markCombatActivity(true);
              if (cid === 'gua_pindul' || cid === 'gua_atap') {
                void social.damageRaidBoss(cid, lvl, dmg);
              }
            }}
            onDefeatBoss={(cid, lvl) => handleDefeatCaveBoss(cid, lvl)}
            onCollect={collectResource}
            onMineAction={handleCaveMine}
            onMove={social.sendMove}
            onFarmPlot={interactWithFarmPlot}
            onDamage={takeDamage}
            onDefeat={defeatWildAnimal}
            onCatchFish={catchStrangeFish}
            onFishingBlocked={(reason) => setToast(reason)}
            onMeleeHit={(isCrit) => audio.playCombatSound(isCrit)}
            onGatherSfx={() => audio.playSfx('gather')}
            onBeastSound={(beastId, mood) => audio.playAnimalSfx(beastId, mood)}
            onSelectRemotePlayer={(p) => setSelectedRemote(p)}
            onHudUpdate={setWorldHud}
          />

          {/* Top-Left Biome & Zone Safety Strip (Draggable) */}
          {!hudHidden && (
            <div
              className={`hud-top-left hud-movable${draggingHud === 'topLeft' ? ' dragging' : ''}`}
              style={hudTransformStyle('topLeft')}
              onPointerDown={(e) => startHudDrag('topLeft', e, e.currentTarget, true)}
            >
              {infoMinimized ? (
                <div className="hud-card hud-compact-bar">
                  <button
                    type="button"
                    className="hud-mini-btn hud-drag-grip"
                    onPointerDown={(e) => startHudDrag('topLeft', e, e.currentTarget.closest('.hud-top-left'))}
                    aria-label="Geser panel info wilayah"
                    title="Tahan & geser panel info wilayah"
                  >
                    <Move size={12} />
                  </button>
                  <div className="hud-compact-info">
                    <span className={`zone-badge ${worldHud.zoneSafety}`}>
                      {worldHud.zoneSafety === 'safe' ? (
                        <ShieldCheck size={12} />
                      ) : worldHud.zoneSafety === 'danger' ? (
                        <AlertTriangle size={12} />
                      ) : (
                        <Compass size={12} />
                      )}
                      {activeCaveId
                        ? worldHud.activeCaveName || 'Dalam Gua'
                        : worldHud.zoneSafety === 'safe'
                          ? 'Zona Aman'
                          : worldHud.zoneSafety === 'danger'
                            ? 'Bahaya Gunung'
                            : 'Alam Bebas'}
                    </span>
                    <span>·</span>
                    <span className="tabular-nums">{worldHud.playerX},{worldHud.playerZ}</span>
                    <span>·</span>
                    <span
                      className={
                        social.connectionMode === 'ws' || social.connectionMode === 'http'
                          ? 'hud-status-live'
                          : 'hud-status-warn'
                      }
                    >
                      {social.connectionMode === 'conflict'
                        ? 'Konflik ID'
                        : social.connectionMode === 'connecting'
                          ? 'Menghubungkan'
                          : `${social.players.length} Online`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="hud-mini-btn"
                    onClick={() => setInfoMinimized(false)}
                    aria-label="Perluas info wilayah"
                    title="Perluas info wilayah"
                  >
                    <Maximize2 size={13} />
                  </button>
                </div>
              ) : (
                <div className="hud-card hud-biome-card">
                  <div className="hud-card-header-row">
                    <div className="hud-meta-row">
                      <span className={`zone-badge ${worldHud.zoneSafety}`}>
                        {worldHud.zoneSafety === 'safe' ? (
                          <ShieldCheck size={13} />
                        ) : worldHud.zoneSafety === 'danger' ? (
                          <AlertTriangle size={13} />
                        ) : (
                          <Compass size={13} />
                        )}
                        {worldHud.zoneLabel}
                      </span>
                      <span>·</span>
                      <span>{worldHud.biomeName}</span>
                      <span>·</span>
                      <span className="tabular-nums">X {worldHud.playerX}, Z {worldHud.playerZ}</span>
                      <span>·</span>
                      <span style={{ color: ERA_COLORS[currentEra] }}>{ERA_LABELS[currentEra]}</span>
                    </div>
                    <div className="hud-card-head-tools">
                      <button
                        type="button"
                        className="hud-mini-btn hud-drag-grip"
                        onPointerDown={(e) => startHudDrag('topLeft', e, e.currentTarget.closest('.hud-top-left'))}
                        aria-label="Geser panel info wilayah"
                        title="Tahan & geser panel info wilayah"
                      >
                        <Move size={12} />
                      </button>
                      <button
                        type="button"
                        className="hud-mini-btn"
                        onClick={() => setInfoMinimized(true)}
                        aria-label="Minimalkan info wilayah"
                        title="Minimalkan info wilayah"
                      >
                        <Minimize2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="hud-sub-row">
                    <span
                      className={
                        social.connectionMode === 'ws' || social.connectionMode === 'http'
                          ? 'hud-status-live'
                          : 'hud-status-warn'
                      }
                    >
                      {social.connectionMode === 'conflict'
                        ? 'Konflik ID'
                        : social.connectionMode === 'connecting'
                          ? 'Menghubungkan...'
                          : `${social.players.length} Pemain`}
                    </span>
                    <span>·</span>
                    <span className="tabular-nums">
                      Tambang Lv.{profile.miningLevel || 1}
                    </span>
                    <span>·</span>
                    <span>
                      {activeCaveId
                        ? `Di dalam ${worldHud.activeCaveName || 'Gua'}! Klik Gali (G)`
                        : worldHud.nearPortalName
                          ? `Portal ${worldHud.nearPortalName} · Masuk Gua`
                          : worldHud.nearestLabel
                            ? `Dekat: ${worldHud.nearestLabel} (Spasi / 1)`
                            : worldHud.nearestPondName
                              ? `${worldHud.nearestPondName} (${worldHud.nearestPondDist}m)`
                              : `Portal Gua terdekat · ${worldHud.caveDist}m`}
                    </span>
                  </div>

                  {/* Cave Interior Status, Boss HP Bar & 5 Portal Quick Bar */}
                  {activeCaveId ? (
                    <div className="cave-interior-banner">
                      <div className="cave-interior-head">
                        <span>
                          ⛏️ <strong>{getCaveDefinition(activeCaveId).name}</strong> ({getCaveDefinition(activeCaveId).levelRange})
                        </span>
                        <div className="cave-interior-btns">
                          {activeCaveId === 'gua_atap' && (
                            <button
                              type="button"
                              className="cave-mini-btn"
                              onClick={() => setPartyModalOpen(true)}
                              title="Kelola Kelompok Co-op & Mode Drop Bos Gua Atap"
                            >
                              <Users size={12} /> Kelompok ({social.party ? social.party.members.length : 0})
                              {partyPendingLootCount > 0 ? ` · ${partyPendingLootCount} Drop` : ''}
                            </button>
                          )}
                          <button
                            type="button"
                            className="cave-mini-btn exit"
                            onClick={() => worldRef.current?.exitCave()}
                          >
                            <DoorOpen size={12} /> Keluar Gua
                          </button>
                        </div>
                      </div>
                      {activeCaveId === 'gua_atap' && (
                        <div className="atap-raid-level-row">
                          <span>Bos Tingkat:</span>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              className={raidLevelInUse === lvl ? 'active' : ''}
                              disabled={Boolean(social.party && social.party.leaderId !== profile.id)}
                              onClick={() => {
                                setActiveRaidBossLevel(lvl);
                                if (social.party && social.party.leaderId === profile.id) {
                                  void social.setPartyLootMode(social.party.lootMode, lvl);
                                }
                              }}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>
                      )}
                      {worldHud.bossInfo && (
                        <div className="boss-hp-card">
                          <div className="boss-hp-head">
                            <span>
                              <Skull size={12} /> {worldHud.bossInfo.name}
                            </span>
                            <span className="tabular-nums">
                              {worldHud.bossInfo.hp}/{worldHud.bossInfo.maxHp} HP
                            </span>
                          </div>
                          <div className="boss-hp-track">
                            <div
                              className="boss-hp-fill"
                              style={{
                                width: `${Math.max(0, Math.min(100, (worldHud.bossInfo.hp / Math.max(1, worldHud.bossInfo.maxHp)) * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="cave-portal-strip">
                      {CAVE_PORTALS.map((portal) => (
                        <button
                          key={portal.id}
                          type="button"
                          className={worldHud.nearPortalId === portal.id ? 'portal-chip near' : 'portal-chip'}
                          style={{ ['--portal-accent' as string]: portal.accentColor }}
                          onClick={() => worldRef.current?.navigateToPortal(portal.id)}
                          title={`${portal.name} (${portal.levelLabel}) — ${portal.summary}`}
                        >
                          <span className="portal-dot" />
                          <span>{portal.name}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        className={`portal-chip party ${social.party ? 'joined' : ''}`}
                        onClick={() => setPartyModalOpen(true)}
                        title="Bentuk / gabung Kelompok Co-op Bos Gua Atap (Lv.1–10)"
                      >
                        <Users size={11} />
                        <span>
                          Kelompok{social.party ? ` (${social.party.members.length})` : ''}
                          {partyPendingLootCount > 0 ? ` · ${partyPendingLootCount}` : ''}
                        </span>
                      </button>
                    </div>
                  )}

                  {worldHud.nearPortalId && !activeCaveId && (
                    <div className="cave-hint flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Di depan Portal <strong>{worldHud.nearPortalName}</strong>! Klik masuk untuk menambang mineral &amp; menghadapi monster gua.
                      </span>
                      <button
                        type="button"
                        className="cave-mini-btn enter"
                        onClick={() => worldRef.current?.enterNearestPortal()}
                      >
                        Masuk Gua
                      </button>
                    </div>
                  )}
                  {social.connectionMode === 'conflict' && (
                    <div className="darkness-hint flex flex-wrap items-center justify-between gap-2">
                      <span>Sesi akun ini konflik atau sedang dipakai di tempat lain.</span>
                      <button
                        type="button"
                        onClick={logout}
                        className="rounded border border-amber-300/40 bg-amber-300/15 px-2 py-0.5 text-[11px] font-bold text-amber-200"
                      >
                        Keluar & Ganti Akun
                      </button>
                    </div>
                  )}
                  {!activeCaveId && worldHud.zoneSafety === 'danger' && (
                    <div className="danger-hint">
                      Peringatan Pegunungan Berbahaya: Hewan buas (Serigala, Macan Tebing, Beruang Cadas) menjaga puncak ini. Desa Damai (0,0) selalu aman!
                    </div>
                  )}
                  {!activeCaveId && currentEra === 'kegelapan' && !profile.torchLit && (
                    <div className="darkness-hint">
                      Desa Damai aman untuk pemula: kumpulkan Kayu & Serat untuk menempa Obor Damar dan Joran Pancing Bambu, atau masuki Portal Gua Teras untuk mulai menambang!
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Floating Window Bar when HUD hidden & Stage expanded (Draggable) */}
          {hudHidden && (
            <div
              className={`hud-top-right hud-movable${draggingHud === 'topRight' ? ' dragging' : ''}`}
              style={hudTransformStyle('topRight')}
              onPointerDown={(e) => startHudDrag('topRight', e, e.currentTarget, true)}
            >
              <div className="world-screen-bar" role="group" aria-label="Kontrol Layar">
                <button
                  type="button"
                  className="hud-drag-grip"
                  onPointerDown={(e) => startHudDrag('topRight', e, e.currentTarget.closest('.hud-top-right'))}
                  aria-label="Geser panel layar"
                  title="Tahan & geser panel ini"
                >
                  <Move size={12} />
                </button>
                <button
                  type="button"
                  className={isFullModeActive ? 'active' : ''}
                  onClick={() => void enterFullScreen()}
                  title="Full Screen / Layar Penuh (F)"
                >
                  <Maximize size={13} />
                  <span>Full Screen</span>
                </button>
                <button
                  type="button"
                  onClick={() => void minimizeScreen()}
                  title="Minimize / Kembalikan Layar & Bilah Menu"
                >
                  <Minimize size={13} />
                  <span>Minimize</span>
                </button>
              </div>
            </div>
          )}

          {/* Top-Right Radar Minimap & Atmosphere Switch (Draggable) */}
          {!hudHidden && (
            <div
              className={`hud-top-right hud-movable${draggingHud === 'topRight' ? ' dragging' : ''}`}
              style={hudTransformStyle('topRight')}
              onPointerDown={(e) => startHudDrag('topRight', e, e.currentTarget, true)}
            >
              <div className="world-screen-bar" role="group" aria-label="Kontrol Layar">
                <button
                  type="button"
                  className="hud-drag-grip"
                  onPointerDown={(e) => startHudDrag('topRight', e, e.currentTarget.closest('.hud-top-right'))}
                  aria-label="Geser panel peta & waktu"
                  title="Tahan & geser panel peta & waktu"
                >
                  <Move size={12} />
                </button>
                <button
                  type="button"
                  className={isFullModeActive ? 'active' : ''}
                  onClick={() => void enterFullScreen()}
                  title="Full Screen / Layar Penuh (F)"
                >
                  <Maximize size={12} />
                  <span>Full Screen</span>
                </button>
                <button
                  type="button"
                  onClick={() => void minimizeScreen()}
                  title={isFullModeActive ? 'Minimize / Keluar Layar Penuh' : 'Minimize / Ringkas HUD'}
                >
                  <Minimize size={12} />
                  <span>Minimize</span>
                </button>
              </div>
              {radarMinimized ? (
                <button
                  type="button"
                  className="hud-chip-btn"
                  onClick={() => setRadarMinimized(false)}
                  aria-label="Buka peta radar"
                  title="Buka peta radar & waktu"
                >
                  <Map size={14} />
                  <span>Peta</span>
                </button>
              ) : (
                <>
                  <div className="radar-box" aria-label="Peta Radar Dunia">
                    <button
                      type="button"
                      className="radar-min-btn"
                      onClick={() => setRadarMinimized(true)}
                      aria-label="Minimalkan peta radar"
                      title="Minimalkan peta"
                    >
                      <Minimize2 size={12} />
                    </button>
                    <div
                      className="radar-river"
                      style={{
                        top: `${Math.max(-10, Math.min(110, 50 + wrapDelta(riverCenterZ(worldHud.playerX, social.worldMetrics.worldSize), worldHud.playerZ, social.worldMetrics.worldSize) * 1.1))}%`,
                      }}
                    />
                    {/* Pond markers */}
                    {worldHud.pondCoords.map((pond) => {
                      const dx = 50 + wrapDelta(pond.x, worldHud.playerX, social.worldMetrics.worldSize) * 1.3;
                      const dz = 50 + wrapDelta(pond.z, worldHud.playerZ, social.worldMetrics.worldSize) * 1.3;
                      if (dx < 5 || dx > 95 || dz < 5 || dz > 95) return null;
                      return (
                        <span
                          key={pond.id}
                          className="radar-dot pond"
                          style={{ left: `${dx}%`, top: `${dz}%` }}
                          title={pond.name}
                        />
                      );
                    })}
                    {/* Nearby resource dots */}
                    {worldHud.nearbyNodes.slice(0, 18).map((n, idx) => {
                      const dx = 50 + wrapDelta(n.x, worldHud.playerX, social.worldMetrics.worldSize) * 1.3;
                      const dz = 50 + wrapDelta(n.z, worldHud.playerZ, social.worldMetrics.worldSize) * 1.3;
                      if (dx < 6 || dx > 94 || dz < 6 || dz > 94) return null;
                      return (
                        <span
                          key={idx}
                          className="radar-dot resource"
                          style={{ left: `${dx}%`, top: `${dz}%` }}
                          title={RESOURCE_NAMES[n.type]}
                        />
                      );
                    })}
                    {/* Remote player dots colored by their Era */}
                    {social.players
                      .filter((p) => p.personalId !== profile.id)
                      .map((p) => {
                        const dx = 50 + wrapDelta(p.x, worldHud.playerX, social.worldMetrics.worldSize) * 1.3;
                        const dz = 50 + wrapDelta(p.y, worldHud.playerZ, social.worldMetrics.worldSize) * 1.3;
                        return (
                          <span
                            key={p.personalId}
                            className="radar-dot player"
                            style={{
                              left: `${Math.max(8, Math.min(92, dx))}%`,
                              top: `${Math.max(8, Math.min(92, dz))}%`,
                              background: ERA_COLORS[(p.era as keyof typeof ERA_COLORS) || 'kegelapan'],
                            }}
                            title={`${p.playerName} (${ERA_LABELS[(p.era as keyof typeof ERA_LABELS) || 'kegelapan']})`}
                          />
                        );
                      })}
                    <span className="radar-self" />
                  </div>

                  <div className="time-switcher" role="group" aria-label="Waktu Dunia">
                    <button type="button" className={timeMode === 'auto' ? 'active' : ''} onClick={() => setTimeMode('auto')} title="Sesuai Era">
                      <Compass size={13} /> Auto
                    </button>
                    <button type="button" className={timeMode === 'day' ? 'active' : ''} onClick={() => setTimeMode('day')} title="Siang Hari">
                      <Sun size={13} />
                    </button>
                    <button type="button" className={timeMode === 'dusk' ? 'active' : ''} onClick={() => setTimeMode('dusk')} title="Senja">
                      <Sunset size={13} />
                    </button>
                    <button type="button" className={timeMode === 'night' ? 'active' : ''} onClick={() => setTimeMode('night')} title="Malam">
                      <Moon size={13} />
                    </button>
                  </div>

                  <div className="weather-bloom-bar" role="group" aria-label="Cuaca dan Efek Visual">
                    <button
                      type="button"
                      className={weatherMode !== 'auto' ? 'active' : ''}
                      onClick={cycleWeatherMode}
                      title="Ganti partikel cuaca dunia (Auto / Kelopak / Hujan / Salju / Cerah)"
                    >
                      {weatherMode === 'rain' ? (
                        <CloudRain size={12} />
                      ) : weatherMode === 'snow' ? (
                        <Snowflake size={12} />
                      ) : (
                        <Sparkles size={12} />
                      )}
                      <span>{WEATHER_LABELS[weatherMode]}</span>
                    </button>
                    <button
                      type="button"
                      className={bloomEnabled ? 'active' : ''}
                      onClick={() => setBloomEnabled((b) => !b)}
                      title="Aktifkan/nonaktifkan efek cahaya Bloom & Vignette"
                    >
                      <span>{bloomEnabled ? 'Bloom On' : 'Ringan'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Floating Interactive Trade & Parcel Notification Card (Draggable, visible even in Full Screen) */}
          {(social.tradeOffers.length > 0 || social.parcels.length > 0 || social.outgoingTradeOffers.length > 0) && (
            <div
              className={`world-trade-alert hud-movable${draggingHud === 'tradeAlert' ? ' dragging' : ''}`}
              style={hudTransformStyle('tradeAlert')}
              onPointerDown={(e) => startHudDrag('tradeAlert', e, e.currentTarget, true)}
              role="region"
              aria-label="Notifikasi Transaksi Pemain"
            >
              <div className="world-trade-alert-head">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="hud-mini-btn hud-drag-grip"
                    onPointerDown={(e) => startHudDrag('tradeAlert', e, e.currentTarget.closest('.world-trade-alert'))}
                    aria-label="Geser panel notifikasi transaksi"
                    title="Tahan & geser panel ini"
                  >
                    <Move size={11} />
                  </button>
                  <strong>
                    {social.tradeOffers.length + social.parcels.length > 0
                      ? `Transaksi Masuk (${social.tradeOffers.length + social.parcels.length})`
                      : `Menunggu Balasan (${social.outgoingTradeOffers.length})`}
                  </strong>
                </div>
                <div className="world-trade-alert-btns">
                  {social.tradeOffers.some((offer) => offer.price > profile.coins) && (
                    <button type="button" onClick={openCoinHub} title="Cari koin dari beasiswa & tukar hasil survival">
                      Cari Koin
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-accept"
                    onClick={() => {
                      const focusPartnerId =
                        social.tradeOffers[0]?.fromPersonalId ||
                        social.outgoingTradeOffers[0]?.toPersonalId ||
                        '';
                      if (focusPartnerId) {
                        setTradeTarget(focusPartnerId);
                        setPostTarget(focusPartnerId);
                      }
                      setTradeDeskMode(social.parcels.length > 0 && social.tradeOffers.length === 0 ? 'parcel' : 'trade');
                      setLiveTradeModalOpen(true);
                      social.refreshNow();
                    }}
                  >
                    Meja 2 Layar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('bursa');
                      setMobileNavOpen(false);
                      window.setTimeout(() => {
                        document.getElementById('bursa-direct-trade')?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }, 80);
                    }}
                  >
                    Buka Bursa
                  </button>
                </div>
              </div>
              <div className="world-trade-alert-list">
                {social.tradeOffers.map((offer) => (
                  <div className="world-trade-alert-row incoming" key={offer.id}>
                    <div>
                      <strong>{offer.fromName} mengajak berdagang</strong>
                      <span>
                        {offer.quantity}x {itemLabel(offer.item)} ·{' '}
                        {offer.price === 0 ? 'Gratis (0 koin)' : `${formatCoins(offer.price)} koin`}
                      </span>
                    </div>
                    <div className="world-trade-alert-btns">
                      <button
                        type="button"
                        className="btn-accept"
                        onClick={async () => {
                          const res = await social.acceptTrade(offer.id);
                          if (!res.ok && res.error) setToast(res.error);
                        }}
                      >
                        Terima
                      </button>
                      <button
                        type="button"
                        className="btn-decline"
                        onClick={() => void social.declineTrade(offer.id)}
                      >
                        Tolak
                      </button>
                    </div>
                  </div>
                ))}
                {social.parcels.map((parcel) => (
                  <div className="world-trade-alert-row incoming" key={parcel.id}>
                    <div>
                      <strong>Paket dari {parcel.fromName}</strong>
                      <span>
                        {parcel.quantity}x {itemLabel(parcel.item)}
                        {parcel.message ? ` · "${parcel.message}"` : ''}
                      </span>
                    </div>
                    <div className="world-trade-alert-btns">
                      <button
                        type="button"
                        className="btn-accept"
                        onClick={async () => {
                          const res = await social.claimParcel(parcel.id);
                          if (!res.ok && res.error) setToast(res.error);
                        }}
                      >
                        Ambil
                      </button>
                    </div>
                  </div>
                ))}
                {social.outgoingTradeOffers.map((offer) => (
                  <div className="world-trade-alert-row outgoing" key={offer.id}>
                    <div>
                      <strong>Menunggu {offer.toName || offer.toPersonalId}</strong>
                      <span>
                        {offer.quantity}x {itemLabel(offer.item)} ·{' '}
                        {offer.price === 0 ? 'Gratis' : `${formatCoins(offer.price)} koin`}
                      </span>
                    </div>
                    <div className="world-trade-alert-btns">
                      <button
                        type="button"
                        className="btn-decline"
                        onClick={() => void social.cancelTrade(offer.id)}
                      >
                        Batalkan
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Selected Remote Player Inspector (Draggable) */}
          {liveSelectedRemote && !hudHidden && (
            <div
              className={`inspect-card hud-movable${draggingHud === 'inspect' ? ' dragging' : ''}`}
              style={hudTransformStyle('inspect')}
              onPointerDown={(e) => startHudDrag('inspect', e, e.currentTarget, true)}
            >
              <div className="inspect-head">
                <div>
                  <strong>{liveSelectedRemote.playerName}</strong>
                  <div className="hud-meta-row">
                    <span>Lv.{liveSelectedRemote.level || 1}</span>
                    <span>·</span>
                    <span style={{ color: ERA_COLORS[(liveSelectedRemote.era as keyof typeof ERA_COLORS) || 'kegelapan'] }}>
                      {ERA_LABELS[(liveSelectedRemote.era as keyof typeof ERA_LABELS) || 'kegelapan']}
                    </span>
                    <span>·</span>
                    <span>{formatCoins(liveSelectedRemote.coins ?? 0)} Koin</span>
                  </div>
                </div>
                <div className="hud-card-head-tools">
                  <button
                    type="button"
                    className="hud-drag-grip"
                    onPointerDown={(e) => startHudDrag('inspect', e, e.currentTarget.closest('.inspect-card'))}
                    aria-label="Geser kartu profil pemain"
                    title="Tahan & geser panel ini"
                  >
                    <Move size={12} />
                  </button>
                  <button type="button" onClick={() => setSelectedRemote(null)} aria-label="Tutup">
                    <X size={14} />
                  </button>
                </div>
              </div>
              <div className="inspect-gear">
                <span>Senjata: {itemLabel(liveSelectedRemote.equippedWeapon || 'tangan-kosong')}</span>
                <span>Pakaian: {itemLabel(liveSelectedRemote.equippedArmor || 'kain-lusuh')}</span>
                <span>Asesoris: {itemLabel(liveSelectedRemote.equippedAccessory || 'tanpa-asesoris')}</span>
                <span>Rumah: {liveSelectedRemote.homeTier ? `Tingkat ${liveSelectedRemote.homeTier}` : 'Belum dibangun'}</span>
                <span>
                  Tas Rekan:{' '}
                  {Object.entries(liveSelectedRemote.inventory || {})
                    .filter(([, q]) => q > 0)
                    .slice(0, 3)
                    .map(([k, q]) => `${itemLabel(k)} x${q}`)
                    .join(', ') || 'Kosong'}
                </span>
              </div>
              <div className="inspect-actions">
                <button
                  type="button"
                  onClick={() => {
                    setTradeTarget(liveSelectedRemote.personalId);
                    setPostTarget(liveSelectedRemote.personalId);
                    setTradeDeskMode('trade');
                    setLiveTradeModalOpen(true);
                    social.refreshNow();
                  }}
                >
                  Ajak Berdagang
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTradeTarget(liveSelectedRemote.personalId);
                    setPostTarget(liveSelectedRemote.personalId);
                    setTradeDeskMode('parcel');
                    setLiveTradeModalOpen(true);
                    social.refreshNow();
                  }}
                >
                  Kirim Paket
                </button>
              </div>
            </div>
          )}

          {/* Bottom-Left: Ragnarok Vitals + Live Chat Box (Draggable) */}
          {!hudHidden && (
            <div
              className={`hud-bottom-left hud-movable${draggingHud === 'bottomLeft' ? ' dragging' : ''}`}
              style={hudTransformStyle('bottomLeft')}
              onPointerDown={(e) => startHudDrag('bottomLeft', e, e.currentTarget, true)}
            >
              {chatOpen && (
                <div className="world-chat-box">
                  <div className="world-chat-tabs">
                    {(['dunia', 'bursa', 'area'] as ChatChannel[]).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        className={chatChannel === ch ? 'active' : ''}
                        onClick={() => setChatChannel(ch)}
                      >
                        {ch === 'dunia' ? 'Dunia' : ch === 'bursa' ? 'Bursa' : 'Area'}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="hud-mini-btn hud-drag-grip ml-auto"
                      onPointerDown={(e) => startHudDrag('bottomLeft', e, e.currentTarget.closest('.hud-bottom-left'))}
                      aria-label="Geser panel status & chat"
                      title="Tahan & geser panel status & chat"
                    >
                      <Move size={11} />
                    </button>
                    <button type="button" className="chat-collapse" onClick={() => setChatOpen(false)} title="Tutup chat">
                      <ChevronDown size={14} />
                    </button>
                  </div>
                  <div className="world-chat-feed" aria-live="polite">
                    {filteredChat.slice(-16).map((msg) => (
                      <div key={msg.id} className="world-chat-line">
                        <strong style={{ color: ERA_COLORS[(msg.senderEra as keyof typeof ERA_COLORS) || 'kegelapan'] }}>
                          {msg.senderName}
                        </strong>
                        <span>{msg.text}</span>
                      </div>
                    ))}
                    {filteredChat.length === 0 && <div className="world-chat-empty">Belum ada percakapan di kanal ini.</div>}
                  </div>
                  <form
                    className="world-chat-input"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const pending = chatInput.trim();
                      if (!pending) return;
                      const result = await social.sendChat(pending, chatChannel);
                      if (result.ok) {
                        setChatInput('');
                      } else {
                        setToast(result.error || 'Pesan belum terkirim. Periksa koneksi server.');
                      }
                    }}
                  >
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      maxLength={160}
                      placeholder={`Sapa sopan & beradab di kanal ${chatChannel}...`}
                    />
                    <button type="submit" aria-label="Kirim pesan">
                      <Send size={14} />
                    </button>
                  </form>
                </div>
              )}

              {vitalsMinimized ? (
                <div className="vitals-panel compact">
                  <div className="vitals-compact-summary tabular-nums">
                    <span className="vital-hp">HP {profile.health}</span>
                    <span>·</span>
                    <span className="vital-stm">STM {profile.stamina}</span>
                    <span>·</span>
                    <span>Lv.{profile.level}</span>
                  </div>
                  <div className="vitals-head-actions">
                    <button
                      type="button"
                      className="hud-mini-btn hud-drag-grip"
                      onPointerDown={(e) => startHudDrag('bottomLeft', e, e.currentTarget.closest('.hud-bottom-left'))}
                      aria-label="Geser panel status & chat"
                      title="Tahan & geser panel status & chat"
                    >
                      <Move size={12} />
                    </button>
                    <button
                      type="button"
                      className="chat-reopen-btn"
                      onClick={() => setChatOpen((o) => !o)}
                      title={chatOpen ? 'Tutup chat' : 'Buka chat'}
                    >
                      <MessageSquare size={13} />
                    </button>
                    <button
                      type="button"
                      className="hud-mini-btn"
                      onClick={() => setVitalsMinimized(false)}
                      aria-label="Perluas panel HP, STM, EXP"
                      title="Perluas HP, STM, EXP"
                    >
                      <Maximize2 size={13} />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="vitals-panel">
                  <div className="vitals-head">
                    <div>
                      <strong>{profile.name}</strong>
                      <span className="vitals-sub">{ERA_TITLES[currentEra]} · Lv.{profile.level}</span>
                    </div>
                    <div className="vitals-head-actions">
                      <button
                        type="button"
                        className="hud-mini-btn hud-drag-grip"
                        onPointerDown={(e) => startHudDrag('bottomLeft', e, e.currentTarget.closest('.hud-bottom-left'))}
                        aria-label="Geser panel status & chat"
                        title="Tahan & geser panel status & chat"
                      >
                        <Move size={12} />
                      </button>
                      {!chatOpen && (
                        <button type="button" className="chat-reopen-btn" onClick={() => setChatOpen(true)}>
                          <MessageSquare size={14} /> Chat
                        </button>
                      )}
                      <button
                        type="button"
                        className="hud-mini-btn"
                        onClick={() => setVitalsMinimized(true)}
                        aria-label="Minimalkan panel HP, STM, EXP"
                        title="Minimalkan HP, STM, EXP"
                      >
                        <Minimize2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="bars-stack">
                    <div className="bar-row">
                      <span>HP</span>
                      <div className="bar-track"><div className="bar-fill hp" style={{ width: `${(profile.health / profile.maxHealth) * 100}%` }} /></div>
                      <em className="tabular-nums">{profile.health}/{profile.maxHealth}</em>
                    </div>
                    <div className="bar-row">
                      <span>STM</span>
                      <div className="bar-track"><div className="bar-fill stm" style={{ width: `${(profile.stamina / profile.maxStamina) * 100}%` }} /></div>
                      <em className="tabular-nums">{profile.stamina}/{profile.maxStamina}</em>
                    </div>
                    <div className="bar-row">
                      <span>EXP</span>
                      <div className="bar-track"><div className="bar-fill xp" style={{ width: `${levelProgress}%` }} /></div>
                      <em className="tabular-nums">{levelProgress}%</em>
                    </div>
                  </div>
                  <div className="vitals-stats">
                    <span>ATK {totalAttack}</span>
                    <span>·</span>
                    <span>DEF {totalDefense}</span>
                    <span>·</span>
                    <span>Tambang Lv.{profile.miningLevel || 1}</span>
                    <span>·</span>
                    <span>Tas {Object.values(profile.inventory).reduce((a, b) => a + b, 0)}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom-Center Draggable & Collapsible Action Hotbar */}
          <div
            className={`hud-bottom-dock hud-movable${draggingHud === 'dock' ? ' dragging' : ''}`}
            style={hudTransformStyle('dock')}
            onPointerDown={(e) => startHudDrag('dock', e, e.currentTarget, true)}
          >
            <div className="hud-dock-controls">
              <button
                type="button"
                className="hud-toggle-btn dock-drag-handle hud-drag-grip"
                onPointerDown={(e) => startHudDrag('dock', e, e.currentTarget.closest('.hud-bottom-dock'))}
                title="Tahan & geser panel tombol ini ke posisi yang tidak menghalangi layar"
              >
                <Move size={13} />
                <span>Geser</span>
              </button>
              {hasAnyHudMoved && (
                <button
                  type="button"
                  className="hud-toggle-btn"
                  onClick={resetAllHudOffsets}
                  title="Kembalikan posisi semua panel HUD ke posisi awal"
                >
                  <span>Reset HUD</span>
                </button>
              )}
              {!hudHidden && (
                <button
                  type="button"
                  className="hud-toggle-btn"
                  onClick={() => {
                    const allMinimized = infoMinimized && radarMinimized && vitalsMinimized && !chatOpen;
                    if (allMinimized) {
                      setInfoMinimized(false);
                      setRadarMinimized(false);
                      setVitalsMinimized(false);
                    } else {
                      setInfoMinimized(true);
                      setRadarMinimized(true);
                      setVitalsMinimized(true);
                      setChatOpen(false);
                    }
                  }}
                >
                  {infoMinimized && radarMinimized && vitalsMinimized && !chatOpen ? (
                    <Maximize2 size={13} />
                  ) : (
                    <Minimize2 size={13} />
                  )}
                  <span>
                    {infoMinimized && radarMinimized && vitalsMinimized && !chatOpen ? 'Buka Info' : 'Ringkas'}
                  </span>
                </button>
              )}
              <button
                type="button"
                className="hud-toggle-btn"
                onClick={() => setHudHidden((h) => !h)}
              >
                {hudHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                <span>{hudHidden ? 'Tampilkan HUD' : 'Mode Luas'}</span>
              </button>
              <button
                type="button"
                className={isFullModeActive ? 'hud-toggle-btn active-screen' : 'hud-toggle-btn'}
                onClick={() => {
                  if (isFullModeActive) {
                    void minimizeScreen();
                  } else {
                    void enterFullScreen();
                  }
                }}
                title={isFullModeActive ? 'Minimize / Kembalikan Ukuran Normal' : 'Full Screen (F)'}
              >
                {isFullModeActive ? <Minimize size={13} /> : <Maximize size={13} />}
                <span>{isFullModeActive ? 'Minimize' : 'Full'}</span>
              </button>
              {hudHidden && autoMode !== 'manual' && (
                <button
                  type="button"
                  className="hud-toggle-btn auto-stop-chip"
                  onClick={selectManualMode}
                  title="Hentikan mode otomatis dan kembali ke Manual (0)"
                >
                  <Square size={12} />
                  <span>Stop Auto</span>
                </button>
              )}
            </div>

            {!hudHidden && (
              <>
                <div className="auto-skill-unified" role="group" aria-label="Mode Otomatis dan Jurus Elemen">
                  <div className="auto-action-bar" role="group" aria-label="Pilih Mode Kumpul, Gali, Berburu, dan Semuanya">
                    <button
                      type="button"
                      className={autoMode === 'manual' ? 'active' : ''}
                      aria-pressed={autoMode === 'manual'}
                      onClick={selectManualMode}
                      title="Mode Manual: gerak & klik target sendiri (Tombol 0)"
                    >
                      <Hand size={12} />
                      <span>Manual</span>
                    </button>
                    <button
                      type="button"
                      className={autoMode === 'gather' ? 'active' : ''}
                      aria-pressed={autoMode === 'gather'}
                      onClick={() => toggleAutoMode('gather')}
                      title="Auto Kumpul: otomatis mengumpulkan sumber daya alam di luar gua (Tombol 8)"
                    >
                      <Pickaxe size={12} />
                      <span>Kumpul</span>
                    </button>
                    <button
                      type="button"
                      className={autoMode === 'mine' ? 'active' : ''}
                      aria-pressed={autoMode === 'mine'}
                      onClick={() => toggleAutoMode('mine')}
                      title="Auto Gali: otomatis masuk portal & menggali mineral tambang di dalam gua (Tombol M)"
                    >
                      <Gem size={12} />
                      <span>Gali</span>
                    </button>
                    <button
                      type="button"
                      className={autoMode === 'hunt' ? 'active' : ''}
                      aria-pressed={autoMode === 'hunt'}
                      onClick={() => toggleAutoMode('hunt')}
                      title="Auto Berburu: otomatis memburu hewan buas, monster gua, & bos (Tombol 9)"
                    >
                      <Swords size={12} />
                      <span>Berburu</span>
                    </button>
                    <button
                      type="button"
                      className={autoMode === 'all' ? 'active' : ''}
                      aria-pressed={autoMode === 'all'}
                      onClick={() => toggleAutoMode('all')}
                      title="Auto Semua: kumpul, gali gua, & berburu otomatis sesuai lokasi (Tombol N)"
                    >
                      <Repeat size={12} />
                      <span>Semua</span>
                    </button>
                    {autoMode !== 'manual' && (
                      <button
                        type="button"
                        className="auto-stop-btn"
                        onClick={selectManualMode}
                        title="Hentikan mode otomatis sekarang (Tombol 0)"
                      >
                        <Square size={11} />
                        <span>Stop</span>
                      </button>
                    )}
                  </div>

                  <span className="auto-skill-divider" aria-hidden="true" />

                  <div className="skill-strip" role="toolbar" aria-label="Jurus Elemen & Pemulihan Survival">
                    {(['fire', 'ice', 'lightning', 'heal'] as ElementalSkillId[]).map((skillId) => {
                      const availability = evaluateSkillAvailability(skillId, profile);
                      const spec = ELEMENTAL_SKILLS[skillId];
                      const IconComp =
                        skillId === 'fire'
                          ? Flame
                          : skillId === 'ice'
                            ? Snowflake
                            : skillId === 'lightning'
                              ? Zap
                              : Sparkles;
                      const tooltip = availability.ready && availability.matchedMaterial
                        ? `${spec.name} (${spec.hotkey}) · Pakai ${availability.matchedMaterial.qty}x ${itemLabel(availability.matchedMaterial.itemId)} & ${spec.staminaCost} STM`
                        : `${spec.name} (${spec.hotkey}) · ${availability.lockReason || spec.scienceNote}`;
                      return (
                        <button
                          key={skillId}
                          type="button"
                          className={`skill-${skillId} ${!availability.ready ? 'locked' : ''}`}
                          onClick={() => castElementalSkill(skillId)}
                          title={tooltip}
                        >
                          {!availability.unlocked ? (
                            <Lock size={11} className="skill-lock-icon" />
                          ) : (
                            <IconComp size={12} />
                          )}
                          <span>{spec.shortLabel}</span>
                          <kbd>{spec.hotkey}</kbd>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="action-hotbar" role="toolbar" aria-label="Aksi Cepat">
                <button
                  type="button"
                  className={autoMode === 'gather' || autoMode === 'all' ? 'active' : ''}
                  onClick={() => worldRef.current?.gatherNearest()}
                  title="Kumpulkan sumber daya terdekat sekali (1 / Spasi)"
                >
                  <Pickaxe size={17} />
                  <span>Kumpul</span>
                  <kbd>1</kbd>
                </button>
                <button
                  type="button"
                  className={activeCaveId || worldHud.nearPortalId || autoMode === 'mine' || autoMode === 'all' ? 'active cave-dig-ready' : ''}
                  onClick={() => {
                    if (!activeCaveId && worldHud.nearPortalId) {
                      worldRef.current?.enterNearestPortal();
                    } else {
                      worldRef.current?.mineNearest();
                    }
                  }}
                  title={
                    activeCaveId
                      ? `Gali mineral di ${worldHud.activeCaveName || 'dalam gua'} (Skill Lv.${profile.miningLevel || 1}) · Tombol G`
                      : worldHud.nearPortalName
                        ? `Masuk ke Portal ${worldHud.nearPortalName} untuk menambang mineral`
                        : 'Tidak bisa menggali di alam bebas — klik untuk berjalan menuju Portal Gua terdekat (Tombol G)'
                  }
                >
                  {activeCaveId ? <Gem size={17} /> : worldHud.nearPortalId ? <DoorOpen size={17} /> : <Gem size={17} />}
                  <span>
                    {activeCaveId ? 'Gali Gua' : worldHud.nearPortalId ? 'Masuk Gua' : 'Portal Gua'}
                  </span>
                  <kbd>G</kbd>
                </button>
                {activeCaveId && (
                  <button
                    type="button"
                    className="active"
                    onClick={() => worldRef.current?.exitCave()}
                    title="Keluar dari gua dan kembali ke Alam Bebas Nusantara"
                  >
                    <DoorOpen size={17} />
                    <span>Keluar</span>
                  </button>
                )}
                <button
                  type="button"
                  className={autoMode === 'hunt' || autoMode === 'all' ? 'active' : ''}
                  onClick={() => worldRef.current?.attackNearest()}
                  title="Serang hewan liar terdekat sekali (2)"
                >
                  <Swords size={17} />
                  <span>Berburu</span>
                  <kbd>2</kbd>
                </button>
                <button type="button" className={profile.torchLit ? 'active' : ''} onClick={toggleTorch} title="Nyalakan / matikan obor cahaya">
                  <Flame size={17} />
                  <span>Obor</span>
                  <kbd>3</kbd>
                </button>
                <button type="button" className={profile.activeVehicle ? 'active' : ''} onClick={toggleVehicleMount} title="Naik / turun kendaraan">
                  <Rocket size={17} />
                  <span>Armada</span>
                  <kbd>4</kbd>
                </button>
                <button type="button" onClick={consumeFoodOrRest} title="Makan bekal atau istirahat memulihkan HP">
                  <Heart size={17} />
                  <span>Pulihkan</span>
                  <kbd>5</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!profile.homePos) {
                      setToast('Kamu belum membangun rumah. Bangun di tab Rumah & Armada.');
                      return;
                    }
                    worldRef.current?.moveToHome(profile.homePos);
                  }}
                  title="Pulang ke rumah pemukimanmu"
                >
                  <Home size={17} />
                  <span>Rumah</span>
                  <kbd>6</kbd>
                </button>
                <button
                  type="button"
                  className={activeFishingRod ? 'active' : ''}
                  onClick={() => worldRef.current?.castFishingNearest()}
                  title={
                    activeFishingRod
                      ? `Pancing ikan aneh dengan ${itemLabel(activeFishingRod)} (Tombol 7 / F)`
                      : 'Butuh Joran Pancing Bambu — buat di Tempa & Lab'
                  }
                >
                  <Fish size={17} />
                  <span>Mancing</span>
                  <kbd>7</kbd>
                </button>
              </div>
              </>
            )}
          </div>
        </main>
      )}

      {/* TEMPA & LAB: Creative Discovery Bench, Smelting, Equipment & Vault */}
      {activeTab === 'tempa' && (
        <main className="page-container">
          <section className="page-header">
            <div>
              <span className="kicker">Alkimia & Teknik Material Nyata</span>
              <h1>Tempa, Penemuan & Gudang</h1>
              <p>
                Tidak ada barang ajaib dari NPC. Semua alat, senjata, pakaian, dan komponen
                ditempa sendiri dari sumber daya Bumi sesuai kajian teknik nyata.
              </p>
            </div>
            <div className="page-metrics">
              <div><strong className="tabular-nums">{inventoryKeys.length}</strong><span>Jenis di Tas</span></div>
              <div><strong className="tabular-nums">{vaultTotalCount}/{homeCapacity}</strong><span>Gudang Rumah</span></div>
              <div><strong className="tabular-nums">{profile.discoveredExperiments.length}/{DISCOVERY_EXPERIMENTS.length}</strong><span>Eksperimen</span></div>
            </div>
          </section>

          {/* Creative Discovery Bench */}
          <section className="lab-panel">
            <div className="lab-info">
              <span className="kicker">Meja Penemuan Kreatif</span>
              <h2>Gabungkan 3 Bahan Alam</h2>
              <p>
                Uji kombinasi bahan nyata (misal: <strong>Kayu + Batu + Bijih Besi</strong> untuk Cangkul,
                atau <strong>Bijih Besi + Batu Bara + Tanah Liat</strong> untuk peleburan besi).
              </p>
            </div>
            <div className="lab-slots">
              {labSlots.map((slot, idx) => (
                <select
                  key={idx}
                  value={slot}
                  onChange={(e) => {
                    const next: [string, string, string] = [...labSlots] as [string, string, string];
                    next[idx] = e.target.value;
                    setLabSlots(next);
                  }}
                >
                  <option value="">Pilih Bahan #{idx + 1}</option>
                  {inventoryKeys.map((id) => (
                    <option key={id} value={id}>
                      {itemLabel(id)} ({profile.inventory[id]})
                    </option>
                  ))}
                </select>
              ))}
              <button type="button" className="btn-primary" onClick={runDiscoveryExperiment}>
                <Sparkles size={15} /> Uji Penemuan
              </button>
            </div>
          </section>

          {/* Crafting & Smelting Workbench */}
          <section className="section-block">
            <div className="block-head">
              <div>
                <h2>Bengkel Tempa & Peleburan</h2>
                <p>Gunakan tungku, kayu, batu, dan bijih bumi untuk menempa perlengkapan kerja.</p>
              </div>
              <div className="filter-bar">
                {(['semua', 'alat', 'olahan', 'komponen', 'konsumsi', 'senjata', 'pakaian', 'asesoris'] as CraftFilter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={craftFilter === f ? 'active' : ''}
                    onClick={() => {
                      setCraftFilter(f);
                      setFocusedCraftCardId(null);
                    }}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {craftJumpBack && (
              <div className="craft-jump-back-bar">
                <span>
                  Sedang menyiapkan bahan untuk <strong>{craftJumpBack.label}</strong>
                </span>
                <div className="craft-jump-back-actions">
                  <button type="button" className="btn-outline" onClick={jumpBackFromCraft}>
                    ← Kembali ke {craftJumpBack.label}
                  </button>
                  <button
                    type="button"
                    className="hud-mini-btn"
                    onClick={() => setCraftJumpBack(null)}
                    aria-label="Tutup pintasan kembali"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            )}

            {craftFilter !== 'senjata' && craftFilter !== 'pakaian' && craftFilter !== 'asesoris' && (
              <div className="cards-grid three">
                {filteredRecipes.map((recipe) => {
                  const locked = Boolean(recipe.requiredTech && !profile.unlockedTechs.includes(recipe.requiredTech));
                  const canCraft =
                    !locked &&
                    Object.entries(recipe.requirements).every(([mat, qty]) => (profile.inventory[mat] || 0) >= qty);
                  const cardDomId = `craft-card-${recipe.id}`;
                  const origin = { label: recipe.outputName, tab: 'tempa' as TabKey, cardDomId, filter: craftFilter };
                  return (
                    <article
                      id={cardDomId}
                      className={`surface-card ${locked ? 'muted' : ''} ${focusedCraftCardId === cardDomId ? 'craft-focus-target' : ''}`}
                      key={recipe.id}
                    >
                      <div className="card-meta">
                        <span>{recipe.category}</span>
                        <span>·</span>
                        <span>{ERA_LABELS[recipe.era]}</span>
                      </div>
                      <h3>{recipe.outputName}</h3>
                      <p>{recipe.description}</p>
                      <div className="science-note">{recipe.scienceFact}</div>
                      <div className="req-list">
                        {Object.entries(recipe.requirements).map(([mat, qty]) => renderRequirementRow(mat, qty, origin))}
                      </div>
                      <button
                        type="button"
                        className="btn-outline"
                        disabled={locked || !canCraft}
                        onClick={() => craftRecipe(recipe)}
                      >
                        {locked
                          ? `Butuh ${TECHNOLOGIES.find((t) => t.id === recipe.requiredTech)?.name}`
                          : canCraft
                            ? 'Tempa Sekarang'
                            : 'Bahan Belum Cukup'}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}

            {(craftFilter === 'semua' || craftFilter === 'senjata') && (
              <>
                <h3 className="sub-heading">Senjata Pertahanan ({activeWeapon.name} · ATK {activeWeapon.damage})</h3>
                <div className="cards-grid three">
                  {WEAPONS.map((w) => {
                    const owned = w.id === 'tangan-kosong' || (profile.inventory[w.id] || 0) > 0;
                    const equipped = profile.equippedWeapon === w.id;
                    const cardDomId = `craft-card-weapon-${w.id}`;
                    const origin = { label: w.name, tab: 'tempa' as TabKey, cardDomId, filter: craftFilter };
                    return (
                      <article
                        id={cardDomId}
                        className={`surface-card ${equipped ? 'highlight' : ''} ${focusedCraftCardId === cardDomId ? 'craft-focus-target' : ''}`}
                        key={w.id}
                      >
                        <div className="card-meta">
                          <span>ATK +{w.damage}</span>
                          <span>·</span>
                          <span>{ERA_LABELS[w.era]}</span>
                        </div>
                        <h3>{w.name}</h3>
                        <p>{w.description}</p>
                        {Object.keys(w.requirements).length > 0 && (
                          <div className="req-list">
                            {Object.entries(w.requirements).map(([mat, qty]) => renderRequirementRow(mat, qty, origin))}
                          </div>
                        )}
                        <button
                          type="button"
                          className="btn-outline"
                          disabled={equipped}
                          onClick={() => (owned ? equipGear(w.id, 'weapon') : craftGear(w, 'weapon'))}
                        >
                          {equipped ? 'Sedang Dipakai' : owned ? 'Pakai Senjata' : 'Tempa Senjata'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {(craftFilter === 'semua' || craftFilter === 'pakaian') && (
              <>
                <h3 className="sub-heading">
                  Pakaian & Pelindung Tubuh ({activeArmor.name} · DEF {activeArmor.defense}
                  {activeArmor.hpBonus > 0 ? ` · +${activeArmor.hpBonus} HP Maks` : ''})
                </h3>
                <div className="cards-grid three">
                  {ARMORS.map((a) => {
                    const owned = a.id === 'kain-lusuh' || (profile.inventory[a.id] || 0) > 0;
                    const equipped = profile.equippedArmor === a.id;
                    const cardDomId = `craft-card-armor-${a.id}`;
                    const origin = { label: a.name, tab: 'tempa' as TabKey, cardDomId, filter: craftFilter };
                    return (
                      <article
                        id={cardDomId}
                        className={`surface-card ${equipped ? 'highlight' : ''} ${focusedCraftCardId === cardDomId ? 'craft-focus-target' : ''}`}
                        key={a.id}
                      >
                        <div className="card-meta">
                          <span>DEF +{a.defense}</span>
                          {a.hpBonus > 0 && (
                            <>
                              <span>·</span>
                              <span className="hp-bonus-tag">+{a.hpBonus} HP Maks</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{ERA_LABELS[a.era]}</span>
                        </div>
                        <h3>{a.name}</h3>
                        <p>{a.description}</p>
                        {Object.keys(a.requirements).length > 0 && (
                          <div className="req-list">
                            {Object.entries(a.requirements).map(([mat, qty]) => renderRequirementRow(mat, qty, origin))}
                          </div>
                        )}
                        <button
                          type="button"
                          className="btn-outline"
                          disabled={equipped}
                          onClick={() => (owned ? equipGear(a.id, 'armor') : craftGear(a, 'armor'))}
                        >
                          {equipped ? 'Sedang Dikenakan' : owned ? 'Kenakan' : 'Jahit / Tempa'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {(craftFilter === 'semua' || craftFilter === 'asesoris') && (
              <>
                <h3 className="sub-heading">
                  Tempa Asesoris Acak (Item &amp; Bonus HP / DEF / ATK Teracak)
                </h3>
                {lastRandomAccessoryRoll && (
                  <div className="random-roll-banner">
                    <div>
                      <strong>
                        Hasil Tempa [{lastRandomAccessoryRoll.roll.rarity}]: {lastRandomAccessoryRoll.accessory.name}
                      </strong>
                      <span>
                        Bonus acak:{' '}
                        {[
                          lastRandomAccessoryRoll.roll.hpBonus > 0 ? `+${lastRandomAccessoryRoll.roll.hpBonus} HP Maks` : null,
                          lastRandomAccessoryRoll.roll.defenseBonus > 0 ? `+${lastRandomAccessoryRoll.roll.defenseBonus} DEF` : null,
                          lastRandomAccessoryRoll.roll.attackBonus > 0 ? `+${lastRandomAccessoryRoll.roll.attackBonus} ATK` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="hud-mini-btn"
                      onClick={() => setLastRandomAccessoryRoll(null)}
                      aria-label="Tutup hasil tempa acak"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
                <div className="cards-grid three">
                  {RANDOM_ACCESSORY_FORGES.map((forge) => {
                    const cardDomId = `craft-card-random-${forge.id}`;
                    const origin = { label: forge.name, tab: 'tempa' as TabKey, cardDomId, filter: craftFilter };
                    return (
                      <article
                        id={cardDomId}
                        className={`surface-card random-forge-card ${focusedCraftCardId === cardDomId ? 'craft-focus-target' : ''}`}
                        key={forge.id}
                      >
                        <div className="card-meta">
                          <span className="hp-bonus-tag">{forge.tierLabel}</span>
                          <span>·</span>
                          <span>Item &amp; Stat Acak</span>
                        </div>
                        <h3>{forge.name}</h3>
                        <p>{forge.description}</p>
                        <div className="random-forge-range">
                          <span>Peluang Bonus:</span>
                          <span className="tabular-nums">
                            HP +{forge.hpRange[0]}–{forge.hpRange[1]} · DEF +{forge.defRange[0]}–{forge.defRange[1]} · ATK +{forge.atkRange[0]}–{forge.atkRange[1]}
                          </span>
                        </div>
                        <div className="req-list">
                          {Object.entries(forge.requirements).map(([mat, qty]) => renderRequirementRow(mat, qty, origin))}
                        </div>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => craftRandomAccessory(forge.id)}
                        >
                          <Sparkles size={14} /> Tempa Item Acak
                        </button>
                      </article>
                    );
                  })}
                </div>

                <h3 className="sub-heading">
                  Asesoris Penambah HP, DEF &amp; ATK ({activeAccessory.name}
                  {activeAccessory.hpBonus + (activeAccessoryRoll?.hpBonus || 0) > 0
                    ? ` · +${activeAccessory.hpBonus + (activeAccessoryRoll?.hpBonus || 0)} HP Maks`
                    : ''}
                  {' · '}Total HP Maks: {effectiveMaxHealth})
                </h3>
                <div className="cards-grid three">
                  {ACCESSORIES.map((acc) => {
                    const owned = acc.id === 'tanpa-asesoris' || (profile.inventory[acc.id] || 0) > 0;
                    const equipped = (profile.equippedAccessory || 'tanpa-asesoris') === acc.id;
                    const roll = acc.id !== 'tanpa-asesoris' ? profile.accessoryRolls?.[acc.id] : undefined;
                    const totalHp = acc.hpBonus + (roll?.hpBonus || 0);
                    const totalDef = acc.defenseBonus + (roll?.defenseBonus || 0);
                    const totalAtk = acc.attackBonus + (roll?.attackBonus || 0);
                    const cardDomId = `craft-card-accessory-${acc.id}`;
                    const origin = { label: acc.name, tab: 'tempa' as TabKey, cardDomId, filter: craftFilter };
                    return (
                      <article
                        id={cardDomId}
                        className={`surface-card ${equipped ? 'highlight' : ''} ${focusedCraftCardId === cardDomId ? 'craft-focus-target' : ''}`}
                        key={acc.id}
                      >
                        <div className="card-meta">
                          <span className="hp-bonus-tag">+{totalHp} HP Maks</span>
                          {totalDef > 0 && (
                            <>
                              <span>·</span>
                              <span>DEF +{totalDef}</span>
                            </>
                          )}
                          {totalAtk > 0 && (
                            <>
                              <span>·</span>
                              <span>ATK +{totalAtk}</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{ERA_LABELS[acc.era]}</span>
                        </div>
                        <h3>{acc.name}</h3>
                        <p>{acc.description}</p>
                        {roll && (
                          <div className="accessory-roll-badge">
                            Tempa Acak ({roll.rarity}):{' '}
                            {[
                              roll.hpBonus > 0 ? `+${roll.hpBonus} HP` : null,
                              roll.defenseBonus > 0 ? `+${roll.defenseBonus} DEF` : null,
                              roll.attackBonus > 0 ? `+${roll.attackBonus} ATK` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {Object.keys(acc.requirements).length > 0 && (
                          <div className="req-list">
                            {Object.entries(acc.requirements).map(([mat, qty]) => renderRequirementRow(mat, qty, origin))}
                          </div>
                        )}
                        <button
                          type="button"
                          className="btn-outline"
                          disabled={equipped}
                          onClick={() => (owned ? equipGear(acc.id, 'accessory') : craftGear(acc, 'accessory'))}
                        >
                          {equipped
                            ? 'Sedang Dipakai'
                            : owned
                              ? acc.id === 'tanpa-asesoris'
                                ? 'Lepas Asesoris'
                                : 'Pakai Asesoris'
                              : 'Tempa Asesoris'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* Backpack & Personal Storage Vault */}
          <section className="section-block two-col">
            <div className="panel-box">
              <div className="panel-box-head">
                <h3><Backpack size={17} /> Tas Inventaris</h3>
                <label className="qty-control">
                  Jumlah pindah:
                  <input
                    type="number"
                    min={1}
                    value={vaultAmount}
                    onChange={(e) => setVaultAmount(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  />
                </label>
              </div>
              <div className="inventory-list">
                {inventoryKeys.map((id) => (
                  <div className="inventory-row" key={id}>
                    <div>
                      <strong>{itemLabel(id)}</strong>
                      <small>{ITEMS[id]?.scienceNote || 'Perlengkapan siap pakai'}</small>
                    </div>
                    <div className="inventory-row-actions">
                      <span className="tabular-nums">{profile.inventory[id]}x</span>
                      {ITEMS[id]?.category === 'alat' && (
                        <button
                          type="button"
                          className={profile.equippedTool === id ? 'active-mini' : ''}
                          onClick={() => equipGear(id, 'tool')}
                        >
                          {profile.equippedTool === id ? 'Alat Aktif' : 'Pasang'}
                        </button>
                      )}
                      <button type="button" onClick={() => moveItemToVault(id, true)}>Simpan ke Gudang</button>
                    </div>
                  </div>
                ))}
                {inventoryKeys.length === 0 && (
                  <p className="empty-note">Tas masih kosong. Jelajahi dunia untuk mengumpulkan sumber daya alam.</p>
                )}
              </div>
            </div>

            <div className="panel-box">
              <div className="panel-box-head">
                <h3><Warehouse size={17} /> Gudang Pribadi ({vaultTotalCount}/{homeCapacity})</h3>
                <span>Tingkatkan rumah untuk menambah kapasitas</span>
              </div>
              <div className="inventory-list">
                {Object.entries(profile.vault)
                  .filter(([, q]) => q > 0)
                  .map(([id, qty]) => (
                    <div className="inventory-row" key={id}>
                      <div>
                        <strong>{itemLabel(id)}</strong>
                        <small>Tersimpan aman di pemukiman</small>
                      </div>
                      <div className="inventory-row-actions">
                        <span className="tabular-nums">{qty}x</span>
                        <button type="button" onClick={() => moveItemToVault(id, false)}>Ambil ke Tas</button>
                      </div>
                    </div>
                  ))}
                {vaultTotalCount === 0 && (
                  <p className="empty-note">Gudang penyimpanan kosong. Simpan hasil tambang dan pangan berlebih di sini.</p>
                )}
              </div>
            </div>
          </section>
        </main>
      )}

      {/* PERADABAN: Real-World Science & Technology Tree */}
      {activeTab === 'peradaban' && (
        <main className="page-container">
          <section className="page-header">
            <div>
              <span className="kicker">Kajian Ilmu Pengetahuan & Sejarah Teknologi</span>
              <h1>Evolusi Peradaban Manusia</h1>
              <p>
                Setiap lompatan era membuka teknologi nyata baru dan mengubah tampilan pakaian,
                alat, rumah, serta suasana duniamu di hadapan pemain lain.
              </p>
            </div>
            <div className="page-metrics">
              <div><strong>{ERA_LABELS[currentEra]}</strong><span>Era Melekat</span></div>
              <div><strong className="tabular-nums">{profile.unlockedTechs.length}/{TECHNOLOGIES.length}</strong><span>Teknologi</span></div>
            </div>
          </section>

          <div className="era-progress-strip">
            {ERA_ORDER.map((e) => (
              <div key={e} className={`era-step ${e === currentEra ? 'current' : ERA_ORDER.indexOf(e) < ERA_ORDER.indexOf(currentEra) ? 'done' : ''}`}>
                <span>{ERA_LABELS[e]}</span>
              </div>
            ))}
          </div>

          <div className="cards-grid four">
            {TECHNOLOGIES.map((tech, idx) => {
              const Icon = tech.icon;
              const owned = profile.unlockedTechs.includes(tech.id);
              const unlockedPrereq = !tech.required || profile.unlockedTechs.includes(tech.required);
              return (
                <article className={`surface-card ${owned ? 'highlight' : ''} ${!unlockedPrereq ? 'muted' : ''}`} key={tech.id}>
                  <div className="card-meta">
                    <span>{String(idx + 1).padStart(2, '0')}</span>
                    <span>·</span>
                    <span>{ERA_LABELS[tech.era]}</span>
                  </div>
                  <div className="card-icon"><Icon size={22} /></div>
                  <h3>{tech.name}</h3>
                  <p>{tech.description}</p>
                  <div className="science-note">{tech.sciencePrinciple}</div>
                  <div className="tech-benefit-line"><Check size={14} /> {tech.benefit}</div>

                  {tech.materialRequirement && (
                    <div className="req-list">
                      {Object.entries(tech.materialRequirement).map(([mat, qty]) => (
                        <div key={mat} className={(profile.inventory[mat] || 0) >= qty ? 'ok' : 'low'}>
                          <span>{itemLabel(mat)}</span>
                          <span className="tabular-nums">{profile.inventory[mat] || 0}/{qty}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn-outline"
                    disabled={owned || !unlockedPrereq}
                    onClick={() => startTechDiscovery(tech)}
                  >
                    {owned
                      ? 'Sudah Dikuasai'
                      : !unlockedPrereq
                        ? 'Terkunci'
                        : tech.cost > 0
                          ? `Teliti · ${formatCoins(tech.cost)} Koin`
                          : 'Uji Pemahaman & Buka'}
                  </button>
                </article>
              );
            })}
          </div>
        </main>
      )}

      {/* ENSIKLOPEDIA ALAM: Zoning, Ponds, Strange Fish & Mountain Beasts */}
      {activeTab === 'alam' && (
        <main className="page-container">
          <section className="page-header">
            <div>
              <span className="kicker">Ekologi, Zoologi & Geografi Nusantara</span>
              <h1>Ensiklopedia Alam & Zona Dunia</h1>
              <p>
                Kenali zona aman Desa Damai, telaga kolam berisi ikan-ikan aneh untuk dipancing,
                serta pegunungan terjal tempat hewan buas berkeliaran jauh dari pemukiman.
              </p>
            </div>
            <div className="page-metrics">
              <div>
                <strong className="tabular-nums">
                  {(profile.discoveredFish || []).length}/{FISH_SPECIES.length}
                </strong>
                <span>Ikan Aneh Ditemukan</span>
              </div>
              <div>
                <strong className="tabular-nums">
                  {(profile.discoveredBeasts || []).length}/{WILD_BEAST_SPECIES.length}
                </strong>
                <span>Satwa Gunung</span>
              </div>
              <div>
                <strong>{activeFishingRod ? itemLabel(activeFishingRod) : 'Belum Ada Joran'}</strong>
                <span>Alat Pancing</span>
              </div>
            </div>
          </section>

          <section className="cards-grid three">
            <article className="surface-card highlight">
              <div className="card-meta">
                <span>Radius 0–30m</span>
                <span>·</span>
                <span>Zona Aman</span>
              </div>
              <div className="card-icon"><ShieldCheck size={22} /></div>
              <h3>Desa Damai & Telaga Teratai</h3>
              <p>
                Pusat peradaban yang dilindungi perisai desa. Hewan buas gunung tidak akan pernah masuk ke area ini.
                Cocok untuk bertani, membangun rumah pertama, dan memancing ikan unik di Telaga Teratai.
              </p>
              <div className="science-note">
                Koordinat Pusat: (0, 0) · Telaga Teratai Desa: (12, -8)
              </div>
            </article>

            <article className="surface-card">
              <div className="card-meta">
                <span>Kolam & Danau</span>
                <span>·</span>
                <span>Budidaya & Pancing</span>
              </div>
              <div className="card-icon"><Waves size={22} /></div>
              <h3>Teknik Memancing & Ikan Aneh</h3>
              <p>
                Tempa <strong>Joran Pancing Bambu</strong> (2 Kayu + 2 Serat) langsung di Era Kegelapan atau tingkatkan
                ke <strong>Joran Pancing Logam Presisi</strong> untuk meningkatkan peluang ikan langka & legendaris.
              </p>
              <div className="science-note">
                Klik langsung air kolam di 3D atau tekan tombol <strong>Mancing (7 / F)</strong>.
              </div>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setActiveTab('tempa');
                  setCraftFilter('alat');
                }}
              >
                <Fish size={15} /> Cek Resep Alat Pancing
              </button>
            </article>

            <article className="surface-card">
              <div className="card-meta">
                <span>5 Portal Gua</span>
                <span>·</span>
                <span>Skill Tambang Lv.{profile.miningLevel || 1}/{MAX_MINING_LEVEL}</span>
              </div>
              <div className="card-icon"><Gem size={22} /></div>
              <h3>5 Gua Nusantara &amp; Tambang Khusus Gua</h3>
              <p>
                Penambangan hanya dapat dilakukan <strong>di dalam gua</strong> melalui 5 Portal Gua (tidak bisa menggali di alam bebas).
                Mulai dari <strong>Gua Teras (Lv.1–10)</strong> hingga <strong>Gua Atap (Co-op Bos Lv.1–10)</strong>!
              </p>
              <div className="science-note">
                XP Tambang: {profile.miningXp || 0} / {miningXpForLevel(Math.min(MAX_MINING_LEVEL, (profile.miningLevel || 1) + 1))}
              </div>
            </article>
          </section>

          <section className="section-block">
            <div className="block-head">
              <div>
                <h2><DoorOpen size={20} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 8 }} />5 Jenis Gua Dungeon &amp; Bos Monster</h2>
                <p>Masuki portal masing-masing gua di dunia 3D untuk menambang mineral bertingkat, melawan hewan buas gua, atau menaklukkan Bos Monster bersama grup.</p>
              </div>
            </div>
            <div className="cards-grid three">
              {CAVE_DEFINITIONS.map((cave) => {
                const portal = CAVE_PORTALS.find((p) => p.id === cave.id);
                const boss = getCaveBossSpec(cave.id, cave.id === 'gua_atap' ? raidLevelInUse : 1);
                return (
                  <article key={cave.id} className={`surface-card ${cave.hasBoss ? 'highlight' : ''}`}>
                    <div className="card-meta">
                      <span>Gua #{cave.number}</span>
                      <span>·</span>
                      <span>{cave.levelRange}</span>
                      {portal && (
                        <>
                          <span>·</span>
                          <span className="tabular-nums">({portal.wx}, {portal.wz})</span>
                        </>
                      )}
                    </div>
                    <h3>{cave.name}</h3>
                    <p>{cave.description}</p>
                    <div className="science-note">
                      <strong>Mineral:</strong> {cave.allowedOres.map((o) => itemLabel(o)).join(', ')}
                    </div>
                    {boss && (
                      <div className="tech-benefit-line">
                        <Skull size={14} /> Bos: {boss.name} (Drop: {boss.drops.map((d) => itemLabel(d.itemId)).join(', ')})
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => {
                        setActiveTab('dunia');
                        window.setTimeout(() => worldRef.current?.navigateToPortal(cave.id), 100);
                      }}
                    >
                      <DoorOpen size={15} /> Jalan ke Portal {cave.name}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="section-block">
            <div className="block-head">
              <div>
                <h2><Gem size={20} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 8 }} />Tingkatan Skill Menambang (Lv.{profile.miningLevel || 1}/{MAX_MINING_LEVEL})</h2>
                <p>Semakin sering menggali di dalam 5 Gua Nusantara, semakin tinggi level tambang dan semakin berharga mineral yang terbuka.</p>
              </div>
            </div>
            <div className="mining-tier-grid">
              {MINING_ORE_TIERS.map((tier) => {
                const unlocked = (profile.miningLevel || 1) >= tier.requiredMiningLevel;
                const stock = (profile.inventory[tier.itemId] || 0) + (profile.vault[tier.itemId] || 0);
                return (
                  <article key={tier.itemId} className={`surface-card ${unlocked ? 'highlight' : 'muted'}`}>
                    <div className="card-meta">
                      <span>Syarat Lv.{tier.requiredMiningLevel}</span>
                      <span>·</span>
                      <span>{unlocked ? 'Terbuka' : 'Terkunci'}</span>
                    </div>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="ore-swatch" style={{ background: tier.colorHex }} />
                      {tier.name}
                    </h3>
                    <p>{tier.lore}</p>
                    <div className="species-status-row">
                      <span>+{tier.xpPerUnit} XP Tambang/unit</span>
                      <span className="tabular-nums">Dimiliki: {stock}x</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="section-block">
            <div className="block-head">
              <div>
                <h2><Fish size={20} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 8 }} />Katalog Ikan Aneh Kolam ({(profile.discoveredFish || []).length}/{FISH_SPECIES.length})</h2>
                <p>Tangkap ikan unik lalu pajang di Galeri Ikan Bursa untuk menerima suka, donasi, atau lelang terbuka!</p>
              </div>
            </div>
            <div className="cards-grid three">
              {FISH_SPECIES.map((fish) => {
                const discovered = (profile.discoveredFish || []).includes(fish.id);
                const stock = (profile.inventory[fish.id] || 0) + (profile.vault[fish.id] || 0);
                const bagQty = profile.inventory[fish.id] || 0;
                return (
                  <article className={`surface-card ${discovered ? 'highlight' : ''}`} key={fish.id}>
                    <div className="card-meta">
                      <span>{fish.rarity}</span>
                      <span>·</span>
                      <span>{fish.lengthCm}</span>
                      <span>·</span>
                      <span>+{fish.xp} XP</span>
                    </div>
                    <h3>{fish.name}</h3>
                    <div className="species-latin">{fish.scientificName}</div>
                    <p><strong>Habitat:</strong> {fish.habitat}</p>
                    <div className="science-note"><strong>Ilmu Biologi:</strong> {fish.scienceNote}</div>
                    <div className="tech-benefit-line"><BookOpen size={14} /> {fish.ecologicalRole}</div>
                    <div className="species-status-row">
                      <span>{discovered ? 'Sudah Terpancing' : 'Belum Terpancing'}</span>
                      <span className="tabular-nums">Dimiliki: {stock}x</span>
                    </div>
                    {bagQty > 0 && (
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => {
                          setGalleryFishId(fish.id);
                          setAuctionFishId(fish.id);
                          setActiveTab('bursa');
                          window.setTimeout(() => {
                            document.getElementById('bursa-fish-gallery')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 80);
                        }}
                      >
                        Pajang / Lelang di Galeri ({bagQty} di Tas)
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <section className="section-block">
            <div className="block-head">
              <div>
                <h2><AlertTriangle size={20} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 8 }} />Satwa Buas Pegunungan ({(profile.discoveredBeasts || []).length}/{WILD_BEAST_SPECIES.length})</h2>
                <p>Hanya menetap di lereng &amp; puncak Pegunungan Berbahaya (jauh di luar Desa Damai).</p>
              </div>
            </div>
            <div className="cards-grid two">
              {WILD_BEAST_SPECIES.map((beast) => {
                const discovered = (profile.discoveredBeasts || []).includes(beast.id);
                return (
                  <article className={`surface-card ${discovered ? 'highlight' : ''}`} key={beast.id}>
                    <div className="card-meta">
                      <span>Bahaya: {beast.dangerLevel}</span>
                      <span>·</span>
                      <span className="tabular-nums">HP {beast.maxHealth}</span>
                      <span>·</span>
                      <span className="tabular-nums">ATK {beast.attackDamage}</span>
                    </div>
                    <h3>{beast.name}</h3>
                    <div className="species-latin">{beast.scientificName} · {beast.habitat}</div>
                    <div className="science-note"><strong>Adaptasi Fauna:</strong> {beast.scienceNote}</div>
                    <p><strong>Panduan Keselamatan:</strong> {beast.safetyTip}</p>
                    <div className="species-status-row">
                      <span>
                        Hasil Buruan:{' '}
                        {Object.entries(beast.drops)
                          .map(([id, qty]) => `${qty}x ${itemLabel(id)}`)
                          .join(', ')}
                      </span>
                      <span>{discovered ? 'Pernah Dihadapi' : 'Belum Dihadapi'}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="section-block">
            <div className="block-head">
              <div>
                <h2><ScrollText size={20} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 8 }} />Jurnal Kejutan &amp; Alur Cerita Nusantara ({(profile.completedStories || []).length}/{STORY_CHAPTERS.length})</h2>
                <p>Setiap penemuan, gua, ikan unik, lapak usaha, hingga toko online membuka bab cerita kejutan berhadiah mineral langka.</p>
              </div>
            </div>
            <div className="cards-grid three">
              {STORY_CHAPTERS.map((ch) => {
                const completed = (profile.completedStories || []).includes(ch.id);
                return (
                  <article key={ch.id} className={`surface-card ${completed ? 'highlight' : ''}`}>
                    <div className="card-meta">
                      <span>{ch.twistTag}</span>
                      <span>·</span>
                      <span>{completed ? 'Tuntas' : ch.triggerLabel}</span>
                    </div>
                    <h3>{ch.title}</h3>
                    <p>{ch.narrative}</p>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => {
                        setStoryOutcome(null);
                        setActiveStory(ch);
                      }}
                    >
                      {completed ? 'Baca Ulang Bab' : 'Buka Kejutan Cerita'}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        </main>
      )}

      {/* BURSA PEMAIN: Zero-NPC Albion Marketplace, P2P Trade, Post & Leaderboard */}
      {activeTab === 'bursa' && (
        <main className="page-container">
          <section className="page-header">
            <div>
              <span className="kicker">Ekonomi Murni Antar-Pemain · Tanpa NPC</span>
              <h1>Bursa Pemain & Komunitas</h1>
              <p>
                {social.connected
                  ? `${social.players.length} perintis aktif di server. Jual hasil tambang dan tempaanmu langsung ke pemain lain.`
                  : 'Menghubungkan ke server multiplayer...'}
              </p>
            </div>
            <div className="page-metrics">
              <div><strong className="tabular-nums">{social.marketListings.length}</strong><span>Barang di Bursa</span></div>
              <div><strong className="tabular-nums">{social.tradeOffers.length}</strong><span>Tawaran Langsung</span></div>
              <div><strong className="tabular-nums">{social.parcels.length}</strong><span>Paket Masuk</span></div>
            </div>
          </section>

          <div className="bursa-layout">
            {/* Sumber & Cetak Koin Nusantara */}
            <section id="bursa-coin-hub" className="panel-box span-2 coin-hub-panel">
              <div className="panel-box-head">
                <h3><Coins size={17} /> Sumber & Cetak Koin Nusantara</h3>
                <span className="coin-balance-chip tabular-nums">
                  Saldo kamu: {formatCoins(profile.coins)} Koin
                </span>
              </div>

              <div className="coin-sources-guide">
                <div>
                  <strong>1. Beasiswa Level & Ilmu</strong>
                  <span>Klaim hadiah koin satu kali tiap naik level atau menemukan ilmu baru.</span>
                </div>
                <div>
                  <strong>2. Tukar Hasil Survival</strong>
                  <span>Setor kayu, batu, ikan pancingan, masakan, trofi buruan, atau cetak emas.</span>
                </div>
                <div>
                  <strong>3. Jual ke Pemain Lain</strong>
                  <span>Pasang barang di Bursa Lelang atau tawarkan langsung ke pemain lain.</span>
                </div>
                <div>
                  <strong>4. Barter 0 Koin / Paket</strong>
                  <span>Isi harga 0 koin pada Dagang Langsung atau kirim via Pos Paket tanpa koin.</span>
                </div>
              </div>

              <div className="coin-section-block">
                <div className="coin-section-title">
                  <h4>Beasiswa Pencapaian Level & Teknologi</h4>
                  <span>Sekali klaim per akun · diverifikasi server</span>
                </div>
                <div className="coin-milestone-grid">
                  {COIN_MILESTONES.map((milestone) => {
                    const claimed = social.claimedMilestones.includes(milestone.id);
                    const levelMet = !milestone.minLevel || profile.level >= milestone.minLevel;
                    const techMet = !milestone.requiredTech || profile.unlockedTechs.includes(milestone.requiredTech);
                    const eligible = levelMet && techMet;
                    const reqTechName = milestone.requiredTech
                      ? TECHNOLOGIES.find((t) => t.id === milestone.requiredTech)?.name || milestone.requiredTech
                      : '';
                    return (
                      <article
                        key={milestone.id}
                        className={`coin-offer-card ${claimed ? 'claimed' : eligible ? 'ready' : 'locked'}`}
                      >
                        <div className="coin-offer-head">
                          <strong>{milestone.title}</strong>
                          <span className="coin-reward-badge tabular-nums">+{milestone.coins} Koin</span>
                        </div>
                        <p>{milestone.description}</p>
                        <div className="coin-offer-foot">
                          <span className="coin-req-status">
                            {claimed
                              ? 'Sudah diterima'
                              : !levelMet
                                ? `Butuh Level ${milestone.minLevel} (Saat ini Lv.${profile.level})`
                                : !techMet
                                  ? `Butuh ilmu: ${reqTechName}`
                                  : 'Syarat terpenuhi!'}
                          </span>
                          <button
                            type="button"
                            className={eligible && !claimed ? 'btn-accept' : 'btn-outline'}
                            disabled={claimed || !eligible}
                            onClick={async () => {
                              const res = await social.claimMilestone(milestone.id);
                              if (!res.ok && res.error) setToast(res.error);
                            }}
                          >
                            {claimed ? 'Sudah Diklaim' : eligible ? `Klaim +${milestone.coins}` : 'Terkunci'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>

              <div className="coin-section-block">
                <div className="coin-section-title">
                  <h4>Tukar Hasil Usaha Survival Menjadi Koin</h4>
                  <div className="coin-filter-row" role="tablist" aria-label="Kategori penukaran koin">
                    {(
                      [
                        ['semua', 'Semua'],
                        ['pemula', 'Pemula'],
                        ['olahan', 'Olahan'],
                        ['mancing', 'Mancing'],
                        ['buruan', 'Buruan'],
                        ['emas', 'Emas'],
                      ] as const
                    ).map(([cat, label]) => (
                      <button
                        key={cat}
                        type="button"
                        className={coinCategory === cat ? 'active' : ''}
                        onClick={() => setCoinCategory(cat)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="coin-exchange-grid">
                  {COIN_EXCHANGE_OFFERS.filter(
                    (offer) => coinCategory === 'semua' || offer.category === coinCategory,
                  ).map((offer) => {
                    const reqEntries = Object.entries(offer.requirements);
                    const hasAllMaterials = reqEntries.every(
                      ([mat, qty]) => (profile.inventory[mat] || 0) >= qty,
                    );
                    return (
                      <article
                        id={`coin-offer-${offer.id}`}
                        key={offer.id}
                        className={`coin-offer-card ${hasAllMaterials ? 'ready' : ''} ${focusedCraftCardId === `coin-offer-${offer.id}` ? 'craft-focus-target' : ''}`}
                      >
                        <div className="coin-offer-head">
                          <strong>{offer.label}</strong>
                          <span className="coin-reward-badge tabular-nums">+{offer.coins} Koin</span>
                        </div>
                        <p>{offer.hint}</p>
                        <div className="coin-req-chips">
                          {reqEntries.map(([mat, qty]) => {
                            const owned = profile.inventory[mat] || 0;
                            const craftTarget = resolveCraftTargetForItem(mat, profile.unlockedTechs);
                            return (
                              <button
                                type="button"
                                key={mat}
                                className={`coin-req-chip ${owned >= qty ? 'ok' : 'low'}`}
                                onClick={() =>
                                  jumpToCraftRequirement(mat, {
                                    label: offer.label,
                                    tab: 'bursa',
                                    cardDomId: `coin-offer-${offer.id}`,
                                  })
                                }
                                title={craftTarget ? `Klik menuju tempa ${craftTarget.label}` : `Sumber ${itemLabel(mat)}`}
                              >
                                {qty}x {itemLabel(mat)} ({owned}/{qty}) {craftTarget ? '↗' : ''}
                              </button>
                            );
                          })}
                        </div>
                        <div className="coin-offer-foot">
                          <span className="coin-req-status">
                            {hasAllMaterials ? 'Siap ditukar sekarang' : 'Kumpulkan bahan dulu'}
                          </span>
                          <button
                            type="button"
                            className={hasAllMaterials ? 'btn-accept' : 'btn-outline'}
                            disabled={!hasAllMaterials}
                            onClick={async () => {
                              const res = await social.exchangeCoins(offer.id);
                              if (!res.ok && res.error) setToast(res.error);
                            }}
                          >
                            {hasAllMaterials ? `Tukar +${offer.coins} Koin` : 'Bahan Kurang'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Global Albion-Style Player Marketplace */}
            <section className="panel-box span-2">
              <div className="panel-box-head">
                <h3><Store size={17} /> Bursa Lelang Pemain (Global Order Book)</h3>
                <span>100% barang hasil usaha pemain</span>
              </div>

              <div className="market-sell-bar">
                <select value={marketSellItem} onChange={(e) => setMarketSellItem(e.target.value)}>
                  <option value="">Pilih barang dari tas...</option>
                  {inventoryKeys.map((id) => (
                    <option key={id} value={id}>
                      {itemLabel(id)} (Stok: {profile.inventory[id]})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={marketSellQty}
                  onChange={(e) => setMarketSellQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  aria-label="Jumlah jual"
                  placeholder="Jumlah (bebas)"
                />
                <input
                  type="number"
                  min={1}
                  max={1000000000}
                  value={marketSellPrice}
                  onChange={(e) => setMarketSellPrice(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  aria-label="Harga per unit"
                  placeholder="Harga/unit"
                />
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    if (!marketSellItem) return;
                    social.listMarketItem(marketSellItem, marketSellQty, marketSellPrice);
                  }}
                >
                  Jual ke Bursa
                </button>
              </div>

              <div className="market-table">
                {social.marketListings.map((listing) => {
                  const isOwn = listing.sellerId === profile.id;
                  const chosenBuyQty = Math.min(listing.quantity, Math.max(1, marketBuyQtyMap[listing.id] || 1));
                  const totalBuyCost = chosenBuyQty * listing.pricePerUnit;
                  return (
                    <div className="market-row" key={listing.id}>
                      <div>
                        <strong>{itemLabel(listing.item)}</strong>
                        <div className="hud-meta-row">
                          <span>Penjual: {listing.sellerName}</span>
                          <span>·</span>
                          <span style={{ color: ERA_COLORS[(listing.sellerEra as keyof typeof ERA_COLORS) || 'kegelapan'] }}>
                            {ERA_LABELS[(listing.sellerEra as keyof typeof ERA_LABELS) || 'kegelapan']}
                          </span>
                        </div>
                      </div>
                      <div className="market-row-right">
                        <span className="tabular-nums">{listing.quantity} unit</span>
                        <strong className="tabular-nums price-tag">{formatCoins(listing.pricePerUnit)} koin/unit</strong>
                        {isOwn ? (
                          <button type="button" onClick={() => social.cancelMarketItem(listing.id)}>
                            Batal Jual
                          </button>
                        ) : (
                          <div className="market-buy-controls">
                            <input
                              type="number"
                              min={1}
                              max={listing.quantity}
                              value={chosenBuyQty}
                              onChange={(e) => {
                                const val = Math.min(listing.quantity, Math.max(1, Math.floor(Number(e.target.value) || 1)));
                                setMarketBuyQtyMap((prev) => ({ ...prev, [listing.id]: val }));
                              }}
                              aria-label={`Jumlah beli ${itemLabel(listing.item)}`}
                            />
                            <button
                              type="button"
                              onClick={() => social.buyMarketItem(listing.id, chosenBuyQty)}
                            >
                              Beli {chosenBuyQty} ({formatCoins(totalBuyCost)})
                            </button>
                            {listing.quantity > 1 && chosenBuyQty !== listing.quantity && (
                              <button
                                type="button"
                                onClick={() => social.buyMarketItem(listing.id, listing.quantity)}
                                title="Beli seluruh stok listing ini"
                              >
                                Semua
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                {social.marketListings.length === 0 && (
                  <p className="empty-note">Belum ada pemain yang menjual barang di bursa. Jadilah pemasok pertama!</p>
                )}
              </div>
            </section>

            {/* Leaderboard & Online Players */}
            <section className="panel-box">
              <div className="panel-box-head">
                <h3><Trophy size={17} /> Peringkat Perintis & Pemain Aktif</h3>
                <span>Berdasarkan total sumber daya & penemuan</span>
              </div>
              <div className="leaderboard-list">
                {leaderboard.map((entry, idx) => (
                  <div className={`leaderboard-row ${entry.isSelf ? 'self' : ''}`} key={entry.personalId}>
                    <span className="rank-num tabular-nums">#{idx + 1}</span>
                    <div className="lb-info">
                      <strong>{entry.playerName} {entry.isSelf ? '(Kamu)' : ''}</strong>
                      <div className="hud-meta-row">
                        <span style={{ color: ERA_COLORS[(entry.era as keyof typeof ERA_COLORS) || 'kegelapan'] }}>
                          {ERA_LABELS[(entry.era as keyof typeof ERA_LABELS) || 'kegelapan']}
                        </span>
                        <span>·</span>
                        <span>Lv.{entry.level}</span>
                        <span>·</span>
                        <span>Rumah Lv.{entry.homeTier}</span>
                      </div>
                    </div>
                    <div className="lb-score">
                      <strong className="tabular-nums">{formatCoins(entry.resourceScore)}</strong>
                      {!entry.isSelf && (
                        <button
                          type="button"
                          onClick={() => {
                            setTradeTarget(entry.personalId);
                            setPostTarget(entry.personalId);
                            setToast(`Pemain dipilih: ${entry.playerName} (${entry.personalId}).`);
                          }}
                        >
                          Pilih
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Galeri Ikan Buruan & Balai Lelang Ikan Unik */}
            <section id="bursa-fish-gallery" className="panel-box span-2 gallery-auction-panel">
              <div className="panel-box-head">
                <h3><Fish size={17} /> Galeri Akuarium Ikan Buruan &amp; Balai Lelang Unik</h3>
                <span>Pajang ikan langka, terima suka &amp; donasi pemain, jual ke kurator, atau buka lelang terbuka</span>
              </div>

              <div className="gallery-forms-grid">
                <div className="gallery-action-box">
                  <h4>Pajang Ikan ke Galeri Publik</h4>
                  <div className="gallery-form-row">
                    <select value={galleryFishId} onChange={(e) => setGalleryFishId(e.target.value)}>
                      <option value="">Pilih ikan dari tas...</option>
                      {ownedFishIds.map((fid) => (
                        <option key={fid} value={fid}>
                          {itemLabel(fid)} (Stok: {profile.inventory[fid]})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      maxLength={64}
                      value={galleryCaption}
                      onChange={(e) => setGalleryCaption(e.target.value)}
                      placeholder="Judul/cerita tangkapan (opsional)"
                    />
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!galleryFishId}
                      onClick={async () => {
                        if (!galleryFishId) return;
                        const res = await social.exhibitFish(galleryFishId, galleryCaption);
                        if (res.ok) {
                          setGalleryCaption('');
                        } else if (res.error) {
                          setToast(res.error);
                        }
                      }}
                    >
                      Pajang Ikan
                    </button>
                  </div>
                </div>

                <div className="gallery-action-box">
                  <h4>Buka Lelang Ikan Unik (Escrow Koin)</h4>
                  <div className="gallery-form-row">
                    <select value={auctionFishId} onChange={(e) => setAuctionFishId(e.target.value)}>
                      <option value="">Pilih ikan untuk dilelang...</option>
                      {ownedFishIds.map((fid) => (
                        <option key={fid} value={fid}>
                          {itemLabel(fid)} (Stok: {profile.inventory[fid]})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={5}
                      max={100000}
                      value={auctionStartPrice}
                      onChange={(e) => setAuctionStartPrice(Math.max(5, Number(e.target.value) || 5))}
                      aria-label="Harga pembuka lelang"
                      placeholder="Harga awal (min. 5)"
                    />
                    <select
                      value={auctionDurationMin}
                      onChange={(e) => setAuctionDurationMin(Number(e.target.value) || 2)}
                      aria-label="Durasi lelang"
                    >
                      <option value={1}>1 Menit</option>
                      <option value={2}>2 Menit</option>
                      <option value={5}>5 Menit</option>
                    </select>
                    <button
                      type="button"
                      className="btn-accept"
                      disabled={!auctionFishId}
                      onClick={async () => {
                        if (!auctionFishId) return;
                        const res = await social.createFishAuction(
                          auctionFishId,
                          auctionStartPrice,
                          auctionDurationMin,
                        );
                        if (!res.ok && res.error) setToast(res.error);
                      }}
                    >
                      <Gavel size={14} /> Buka Lelang
                    </button>
                  </div>
                </div>
              </div>

              <div className="gallery-sub-head">
                <h4>Pameran Akuarium ({social.fishExhibits.length} Ikan Dipajang)</h4>
                <span>Setiap suka menambah +4 koin nilai jual kurator (maks. +35) · Pemain lain bisa berdonasi langsung</span>
              </div>
              <div className="gallery-grid">
                {social.fishExhibits.map((ex) => {
                  const isOwner = ex.ownerId === profile.id;
                  const liked = ex.likes.includes(profile.id);
                  const fishMeta = FISH_SPECIES.find((f) => f.id === ex.fishId);
                  const customDonate = donateCustomMap[ex.id] ?? 15;
                  const estCuratorCoins =
                    (fishMeta?.id === 'koi_kristal'
                      ? 95
                      : fishMeta?.id === 'belut_listrik'
                        ? 78
                        : fishMeta?.id === 'nautilus_pelangi'
                          ? 55
                          : fishMeta?.id === 'ikan_gergaji'
                            ? 42
                            : fishMeta?.id === 'lele_kaca'
                              ? 30
                              : 22) +
                    Math.min(35, ex.likes.length * 4);
                  return (
                    <article key={ex.id} className={`fish-aquarium-card ${isOwner ? 'mine' : ''}`}>
                      <FishSvgPreview fishId={ex.fishId} />
                      <div className="fish-card-body">
                        <div className="card-meta">
                          <span>{fishMeta?.rarity || 'Ikan Unik'}</span>
                          <span>·</span>
                          <span>Pemilik: {ex.ownerName}</span>
                        </div>
                        <h4>{itemLabel(ex.fishId)}</h4>
                        {ex.caption && <p className="fish-caption">&ldquo;{ex.caption}&rdquo;</p>}
                        <div className="fish-stats-row">
                          <span>❤️ {ex.likes.length} Suka</span>
                          <span className="tabular-nums">🪙 {formatCoins(ex.donationsTotal)} Donasi</span>
                        </div>
                        <div className="fish-actions-row">
                          {isOwner ? (
                            <>
                              <button
                                type="button"
                                className="btn-accept"
                                onClick={async () => {
                                  const res = await social.sellExhibitToCurator(ex.id);
                                  if (!res.ok && res.error) setToast(res.error);
                                }}
                              >
                                Jual ke Kurator (+{formatCoins(estCuratorCoins)})
                              </button>
                              <button
                                type="button"
                                className="btn-outline"
                                onClick={async () => {
                                  const res = await social.withdrawExhibit(ex.id);
                                  if (!res.ok && res.error) setToast(res.error);
                                }}
                              >
                                Tarik ke Tas
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className={liked ? 'btn-accept' : 'btn-outline'}
                                disabled={liked}
                                onClick={async () => {
                                  const res = await social.likeExhibit(ex.id);
                                  if (!res.ok && res.error) setToast(res.error);
                                }}
                              >
                                <ThumbsUp size={13} /> {liked ? 'Sudah Disukai' : 'Suka'}
                              </button>
                              <button
                                type="button"
                                className="btn-outline"
                                disabled={profile.coins < 10}
                                onClick={async () => {
                                  const res = await social.donateExhibit(ex.id, 10);
                                  if (!res.ok && res.error) setToast(res.error);
                                }}
                              >
                                Donasi 10
                              </button>
                              <div className="donate-custom-group">
                                <input
                                  type="number"
                                  min={1}
                                  max={10000}
                                  value={customDonate}
                                  onChange={(e) =>
                                    setDonateCustomMap((prev) => ({
                                      ...prev,
                                      [ex.id]: Math.max(1, Number(e.target.value) || 1),
                                    }))
                                  }
                                  aria-label="Nominal donasi"
                                />
                                <button
                                  type="button"
                                  className="btn-primary"
                                  disabled={profile.coins < customDonate}
                                  onClick={async () => {
                                    const res = await social.donateExhibit(ex.id, customDonate);
                                    if (!res.ok && res.error) setToast(res.error);
                                  }}
                                >
                                  Kirim
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
                {social.fishExhibits.length === 0 && (
                  <p className="empty-note">Belum ada ikan dipajang di Galeri. Tangkap ikan aneh lalu pajang agar pemain lain dapat menyukai dan berdonasi!</p>
                )}
              </div>

              <div className="gallery-sub-head">
                <h4>Balai Lelang Ikan Berlangsung ({social.fishAuctions.length})</h4>
                <span>Penawar tertinggi sementara mengunci koin (escrow) dan otomatis kembali jika tersalip</span>
              </div>
              <div className="gallery-grid">
                {social.fishAuctions.map((auc) => {
                  const remainingMs = Math.max(0, auc.endsAt - nowMs);
                  const expired = remainingMs <= 0;
                  const isSeller = auc.sellerId === profile.id;
                  const isHighest = auc.highestBidderId === profile.id;
                  const minNextBid = auc.bidCount === 0 ? auc.startingPrice : auc.highestBid + 5;
                  const bidVal = auctionBidInputs[auc.id] ?? minNextBid;
                  return (
                    <article key={auc.id} className={`auction-card ${expired ? 'ended' : ''}`}>
                      <FishSvgPreview fishId={auc.fishId} />
                      <div className="fish-card-body">
                        <div className="card-meta">
                          <span>Penjual: {auc.sellerName}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {expired ? 'Waktu Habis' : `Sisa ${formatCountdownMs(remainingMs)}`}
                          </span>
                        </div>
                        <h4>{itemLabel(auc.fishId)}</h4>
                        <div className="fish-stats-row">
                          <strong className="tabular-nums price-tag">
                            {formatCoins(auc.highestBid)} Koin ({auc.bidCount} tawar)
                          </strong>
                          <span>
                            {auc.highestBidderName
                              ? isHighest
                                ? 'Tertinggi: Kamu'
                                : `Tertinggi: ${auc.highestBidderName}`
                              : 'Belum ada penawar'}
                          </span>
                        </div>
                        <div className="fish-actions-row">
                          {expired ? (
                            <button
                              type="button"
                              className="btn-accept"
                              onClick={async () => {
                                const res = await social.settleFishAuction(auc.id);
                                if (!res.ok && res.error) setToast(res.error);
                              }}
                            >
                              {auc.bidCount > 0 ? 'Selesaikan & Serahkan' : 'Tutup Lelang'}
                            </button>
                          ) : isSeller ? (
                            <button
                              type="button"
                              className="btn-outline"
                              disabled={auc.bidCount > 0}
                              onClick={async () => {
                                const res = await social.settleFishAuction(auc.id);
                                if (!res.ok && res.error) setToast(res.error);
                              }}
                            >
                              {auc.bidCount > 0 ? 'Menunggu Lelang Selesai' : 'Batalkan Lelang'}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn-outline"
                                disabled={profile.coins < minNextBid}
                                onClick={async () => {
                                  const res = await social.bidFishAuction(auc.id, minNextBid);
                                  if (!res.ok && res.error) setToast(res.error);
                                }}
                              >
                                Tawar Cepat {formatCoins(minNextBid)}
                              </button>
                              <div className="donate-custom-group">
                                <input
                                  type="number"
                                  min={minNextBid}
                                  max={1000000}
                                  value={bidVal}
                                  onChange={(e) =>
                                    setAuctionBidInputs((prev) => ({
                                      ...prev,
                                      [auc.id]: Math.max(minNextBid, Number(e.target.value) || minNextBid),
                                    }))
                                  }
                                  aria-label="Nominal tawar"
                                />
                                <button
                                  type="button"
                                  className="btn-primary"
                                  disabled={profile.coins < bidVal || bidVal < minNextBid}
                                  onClick={async () => {
                                    const res = await social.bidFishAuction(auc.id, bidVal);
                                    if (!res.ok && res.error) setToast(res.error);
                                  }}
                                >
                                  Tawar
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
                {social.fishAuctions.length === 0 && (
                  <p className="empty-note">Belum ada lelang ikan terbuka saat ini. Buka lelang ikan unikmu di atas!</p>
                )}
              </div>
            </section>

            {/* Direct Trade & Parcel Post — Meja 2 Layar Inventori */}
            <section id="bursa-direct-trade" className="panel-box span-2">
              <div className="panel-box-head">
                <h3><Package size={17} /> Meja Berdagang 2 Layar & Pos Paket</h3>
                <span>Inventori kedua pemain tampil langsung · Semua perintis Lv.1+ bisa langsung berdagang</span>
              </div>

              <DualTradeDesk
                playerId={profile.id}
                playerName={profile.name}
                playerLevel={profile.level}
                playerCoins={profile.coins}
                playerInventory={profile.inventory}
                onlineOtherPlayers={onlineOtherPlayers}
                tradeOffers={social.tradeOffers}
                outgoingTradeOffers={social.outgoingTradeOffers}
                parcels={social.parcels}
                transactions={social.transactions}
                mode={tradeDeskMode}
                onModeChange={setTradeDeskMode}
                tradeTarget={tradeTarget}
                onTradeTargetChange={setTradeTarget}
                tradeItem={tradeItem}
                onTradeItemChange={setTradeItem}
                tradeQuantity={tradeQuantity}
                onTradeQuantityChange={setTradeQuantity}
                tradePrice={tradePrice}
                onTradePriceChange={setTradePrice}
                postTarget={postTarget}
                onPostTargetChange={setPostTarget}
                postItem={postItem}
                onPostItemChange={setPostItem}
                postQuantity={postQuantity}
                onPostQuantityChange={setPostQuantity}
                postMessage={postMessage}
                onPostMessageChange={setPostMessage}
                onSendTrade={social.sendTrade}
                onAcceptTrade={social.acceptTrade}
                onDeclineTrade={social.declineTrade}
                onCancelTrade={social.cancelTrade}
                onSendParcel={social.sendParcel}
                onClaimParcel={social.claimParcel}
                onRefresh={social.refreshNow}
                onOpenCoinHub={openCoinHub}
                onToast={setToast}
                itemLabel={itemLabel}
                formatCoins={formatCoins}
              />
            </section>

            {/* Kelompok Co-op & Bos Gua Atap (Lv.1-10) */}
            <section id="bursa-coop-party" className="panel-box span-2">
              <div className="panel-box-head">
                <h3><Users size={17} /> Kelompok Co-op &amp; Bos Monster Gua Atap (Lv.1–10)</h3>
                <span>Kerja sama kalahkan Bos &amp; atur pembagian drop Otomatis atau Persetujuan Kelompok</span>
              </div>
              {renderPartyCoopPanel(false)}
            </section>
          </div>
        </main>
      )}

      {/* RUMAH & ARMADA: 3D Visible Player Housing & Vehicles */}
      {activeTab === 'rumah' && (
        <main className="page-container">
          <section className="page-header">
            <div>
              <span className="kicker">Pemukiman Nyata & Mobilitas Lintas Era</span>
              <h1>Rumah & Armada Kendaraan</h1>
              <p>
                Rumah yang kamu bangun berdiri secara nyata di Bumi bulat ({social.worldMetrics.worldSize}×{social.worldMetrics.worldSize}m ·
                Skala {social.worldMetrics.worldTier}). Setiap 10 pemain baru, luas Bumi bertambah otomatis
                (ekspansi berikutnya di {social.worldMetrics.nextExpansionAt} pemain) agar setiap perintis punya lahan luas tanpa berdesakan.
              </p>
            </div>
            <div className="page-metrics">
              <div><strong className="tabular-nums">Tingkat {profile.homeTier}/5</strong><span>Status Rumah</span></div>
              <div><strong className="tabular-nums">{homeCapacity}</strong><span>Kapasitas Gudang</span></div>
              <div><strong className="tabular-nums">{social.worldMetrics.worldSize}m</strong><span>Lingkar Bumi</span></div>
              <div><strong>{activeVehicleObj?.name || 'Jalan Kaki'}</strong><span>Transportasi</span></div>
            </div>
          </section>

          <section className="section-block">
            <div className="block-head">
              <div>
                <h2>Evolusi Hunian &amp; Usaha: Tikar → Kios → Warung → Ruko → Toko Online</h2>
                <p>Mulai dari lapak tikar &amp; vending sederhana hingga membangun ruko modern bertingkat dan pusat Toko Online sesuai perkembangan teknologi.</p>
              </div>
              {profile.homePos && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={relocateHomeToCurrentPos}
                    title={`Pindahkan rumah ke posisimu saat ini (${worldHud.playerX}, ${worldHud.playerZ})`}
                  >
                    <Compass size={15} /> Pindah ke Posisiku ({worldHud.playerX}, {worldHud.playerZ})
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setActiveTab('dunia');
                      window.setTimeout(() => profile.homePos && worldRef.current?.moveToHome(profile.homePos), 120);
                    }}
                  >
                    <Home size={15} /> Pulang ke Rumahmu
                  </button>
                </div>
              )}
            </div>

            <div className="cards-grid three">
              {HOME_BLUEPRINTS.map((bp) => {
                const built = profile.homeTier >= bp.tier;
                const Icon = bp.icon;
                const cardDomId = `home-card-${bp.id}`;
                const origin = { label: bp.name, tab: 'rumah' as TabKey, cardDomId };
                return (
                  <article
                    id={cardDomId}
                    className={`surface-card ${built ? 'highlight' : ''} ${focusedCraftCardId === cardDomId ? 'craft-focus-target' : ''}`}
                    key={bp.id}
                  >
                    <div className="card-meta">
                      <span>Tingkat {bp.tier}</span>
                      <span>·</span>
                      <span>{ERA_LABELS[bp.era]}</span>
                    </div>
                    <div className="card-icon"><Icon size={22} /></div>
                    <h3>{bp.name}</h3>
                    <p>{bp.description}</p>
                    <div className="science-note">Kapasitas Gudang: {bp.storageBonus} barang</div>
                    <div className="req-list">
                      {Object.entries(bp.requirements).map(([mat, qty]) => renderRequirementRow(mat, qty, origin))}
                    </div>
                    <button
                      type="button"
                      className="btn-outline"
                      disabled={built}
                      onClick={() => buildOrUpgradeHome(bp)}
                    >
                      {built ? 'Sudah Berdiri di Dunia' : 'Bangun Rumah'}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="section-block">
            <div className="block-head">
              <div>
                <h2>Perakitan Kendaraan</h2>
                <p>Rakit sendiri alat transportasimu untuk menjelajahi tambang gunung dan hutan luas lebih cepat.</p>
              </div>
            </div>
            <div className="cards-grid four">
              {VEHICLE_BLUEPRINTS.map((v) => {
                const owned = profile.ownedVehicles.includes(v.id);
                const active = profile.activeVehicle === v.id;
                const Icon = v.icon;
                const cardDomId = `vehicle-card-${v.id}`;
                const origin = { label: v.name, tab: 'rumah' as TabKey, cardDomId };
                return (
                  <article
                    id={cardDomId}
                    className={`surface-card ${active ? 'highlight' : ''} ${focusedCraftCardId === cardDomId ? 'craft-focus-target' : ''}`}
                    key={v.id}
                  >
                    <div className="card-meta">
                      <span className="tabular-nums">{v.speedKmh} km/j</span>
                      <span>·</span>
                      <span>{ERA_LABELS[v.era]}</span>
                    </div>
                    <div className="card-icon"><Icon size={22} /></div>
                    <h3>{v.name}</h3>
                    <p>{v.description}</p>
                    {!owned && (
                      <div className="req-list">
                        {Object.entries(v.requirements).map(([mat, qty]) => renderRequirementRow(mat, qty, origin))}
                      </div>
                    )}
                    <button type="button" className="btn-outline" onClick={() => craftOrToggleVehicle(v)}>
                      {active ? 'Turun dari Kendaraan' : owned ? 'Kendarai Sekarang' : 'Rakit Kendaraan'}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="section-block">
            <div className="panel-box">
              <div className="panel-box-head">
                <h3><KeyRound size={17} /> PIN Pemulihan Akun Lintas Perangkat</h3>
                <span>Gunakan akun {profile.id} di HP/Tablet lain saat perangkat ini sedang keluar</span>
              </div>
              <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => void saveRecoveryPin(e)}>
                <input
                  type="password"
                  value={newRecoveryPin}
                  onChange={(e) => setNewRecoveryPin(e.target.value)}
                  placeholder="Buat / ubah PIN (min. 4 karakter)"
                  minLength={4}
                  maxLength={32}
                  className="h-9 min-w-[220px] flex-1 rounded-md border border-white/15 bg-[#08110e] px-3 text-sm"
                />
                <button type="submit" className="btn-outline">
                  Simpan PIN Pemulihan
                </button>
              </form>
            </div>
          </section>
        </main>
      )}

      {/* Co-op Party & Gua Atap Loot Approval Modal inside Dunia Bumi */}
      {partyModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="party-coop-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPartyModalOpen(false);
          }}
        >
          <div className="live-trade-modal">
            <div className="live-trade-modal-head">
              <div>
                <span className="kicker">Co-op Gua Atap · Bos Monster Lv.1–10</span>
                <h2 id="party-coop-modal-title">Kelompok Pertempuran &amp; Pembagian Drop Bos</h2>
              </div>
              <button
                type="button"
                className="live-trade-close-btn"
                onClick={() => setPartyModalOpen(false)}
                aria-label="Tutup panel kelompok"
              >
                <X size={16} />
              </button>
            </div>
            {renderPartyCoopPanel(true)}
          </div>
        </div>
      )}

      {/* Live 2-Screen Trade & Parcel Modal directly inside Dunia Bumi */}
      {liveTradeModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="live-trade-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLiveTradeModalOpen(false);
          }}
        >
          <div className="live-trade-modal">
            <div className="live-trade-modal-head">
              <div>
                <span className="kicker">Transaksi Langsung Antar Perintis</span>
                <h2 id="live-trade-title">Meja Berdagang & Pos Paket (2 Layar Inventori)</h2>
              </div>
              <button
                type="button"
                className="live-trade-close-btn"
                onClick={() => setLiveTradeModalOpen(false)}
                aria-label="Tutup meja transaksi"
              >
                <X size={16} />
              </button>
            </div>
            <DualTradeDesk
              compact
              playerId={profile.id}
              playerName={profile.name}
              playerLevel={profile.level}
              playerCoins={profile.coins}
              playerInventory={profile.inventory}
              onlineOtherPlayers={onlineOtherPlayers}
              tradeOffers={social.tradeOffers}
              outgoingTradeOffers={social.outgoingTradeOffers}
              parcels={social.parcels}
              transactions={social.transactions}
              mode={tradeDeskMode}
              onModeChange={setTradeDeskMode}
              tradeTarget={tradeTarget}
              onTradeTargetChange={setTradeTarget}
              tradeItem={tradeItem}
              onTradeItemChange={setTradeItem}
              tradeQuantity={tradeQuantity}
              onTradeQuantityChange={setTradeQuantity}
              tradePrice={tradePrice}
              onTradePriceChange={setTradePrice}
              postTarget={postTarget}
              onPostTargetChange={setPostTarget}
              postItem={postItem}
              onPostItemChange={setPostItem}
              postQuantity={postQuantity}
              onPostQuantityChange={setPostQuantity}
              postMessage={postMessage}
              onPostMessageChange={setPostMessage}
              onSendTrade={social.sendTrade}
              onAcceptTrade={social.acceptTrade}
              onDeclineTrade={social.declineTrade}
              onCancelTrade={social.cancelTrade}
              onSendParcel={social.sendParcel}
              onClaimParcel={social.claimParcel}
              onRefresh={social.refreshNow}
              onOpenCoinHub={() => {
                setLiveTradeModalOpen(false);
                openCoinHub();
              }}
              onToast={setToast}
              itemLabel={itemLabel}
              formatCoins={formatCoins}
            />
          </div>
        </div>
      )}

      {/* Real-World Tech Comprehension Quiz Modal */}
      {activeQuizTech && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="quiz-title">
          <div className="quiz-modal">
            <div className="quiz-head">
              <span>Kajian Teknologi Nyata · {ERA_LABELS[activeQuizTech.era]}</span>
              <button type="button" onClick={() => setActiveQuizTech(null)} aria-label="Tutup">
                <X size={16} />
              </button>
            </div>
            <h2 id="quiz-title">Membuka {activeQuizTech.name}</h2>
            <p className="quiz-principle">{activeQuizTech.sciencePrinciple}</p>
            <div className="quiz-question">{activeQuizTech.quizPrompt.question}</div>
            <div className="quiz-options">
              {activeQuizTech.quizPrompt.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={quizChoice === idx ? 'selected' : ''}
                  onClick={() => {
                    setQuizChoice(idx);
                    setQuizFeedback('');
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
            {quizFeedback && <p className="quiz-feedback">{quizFeedback}</p>}
            <div className="quiz-actions">
              <button type="button" className="btn-outline" onClick={() => setActiveQuizTech(null)}>Batal</button>
              <button type="button" className="btn-primary" disabled={quizChoice === null} onClick={confirmTechQuiz}>
                Verifikasi & Temukan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Storyline Surprise Modal */}
      {activeStory && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="story-modal-title">
          <div className="story-modal">
            <div className="quiz-head">
              <span>{activeStory.twistTag} · {activeStory.triggerLabel}</span>
              <button
                type="button"
                onClick={() => {
                  dismissedStoriesRef.current.add(activeStory.id);
                  setActiveStory(null);
                  setStoryOutcome(null);
                }}
                aria-label="Tutup cerita"
              >
                <X size={16} />
              </button>
            </div>
            <h2 id="story-modal-title">{activeStory.title}</h2>
            <p className="story-narrative">{activeStory.narrative}</p>

            {storyOutcome ? (
              <div className="story-outcome-box">
                <strong>Pilihanmu: {storyOutcome.choiceLabel}</strong>
                <p>{storyOutcome.twistText}</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    dismissedStoriesRef.current.add(activeStory.id);
                    setActiveStory(null);
                    setStoryOutcome(null);
                  }}
                >
                  Lanjutkan Petualangan
                </button>
              </div>
            ) : (
              <div className="quiz-options">
                {activeStory.choices.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleStoryChoice(activeStory, ch)}
                  >
                    <strong>{ch.label}</strong>
                    <span className="story-reward-preview">
                      {[
                        ch.rewardItems
                          ? Object.entries(ch.rewardItems)
                              .map(([k, q]) => `+${q} ${itemLabel(k)}`)
                              .join(', ')
                          : '',
                        ch.rewardXp ? `+${ch.rewardXp} XP` : '',
                        ch.rewardMiningXp ? `+${ch.rewardMiningXp} XP Tambang` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
