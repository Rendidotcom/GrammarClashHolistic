import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BGM_TRACK_LIST,
  BGM_TRACKS,
  selectTrackFromContext,
  sharedAudioEngine,
  type AmbientMix,
  type AnimalSoundKind,
  type AnimalSoundMood,
  type BgmTrackId,
  type CombatIntensity,
  type ProceduralSfxKind,
  type VolumeSettings,
} from '../services/proceduralBgmEngine';

const AUDIO_PREFS_KEY = 'techonline_audio_prefs_v2';
const LEGACY_MUSIC_KEY = 'techonline_music_enabled';

function loadSavedAudioPrefs(): VolumeSettings {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VolumeSettings>;
      return {
        master: typeof parsed.master === 'number' ? parsed.master : 0.8,
        bgm: typeof parsed.bgm === 'number' ? parsed.bgm : 0.65,
        sfx: typeof parsed.sfx === 'number' ? parsed.sfx : 0.85,
        ambient: typeof parsed.ambient === 'number' ? parsed.ambient : 0.55,
        muted: Boolean(parsed.muted),
      };
    }
    const legacyMuted = localStorage.getItem(LEGACY_MUSIC_KEY) === 'false';
    return {
      master: 0.8,
      bgm: 0.65,
      sfx: 0.85,
      ambient: 0.55,
      muted: legacyMuted,
    };
  } catch {
    return {
      master: 0.8,
      bgm: 0.65,
      sfx: 0.85,
      ambient: 0.55,
      muted: false,
    };
  }
}

export interface WorldAudioContextInput {
  inLoginScreen: boolean;
  inCombat: boolean;
  isBossCombat: boolean;
  activeTab: string;
  zoneSafety: 'safe' | 'wild' | 'danger';
  timeOfDay: 'day' | 'dusk' | 'night';
  playerX: number;
  playerZ: number;
  nearestPondDist: number;
  torchLit: boolean;
  nearCampfire: boolean;
  nearCaveOrMine?: boolean;
}

export function useGameAudio() {
  const [volumes, setVolumesState] = useState<VolumeSettings>(() => loadSavedAudioPrefs());
  const [manualTrack, setManualTrack] = useState<BgmTrackId | 'auto'>('auto');
  const [currentTrackId, setCurrentTrackId] = useState<BgmTrackId>('menu_utama');
  const [combatIntensity, setCombatIntensityState] = useState<CombatIntensity>(0);
  const startedRef = useRef(false);

  // Sinkronkan volume ke engine & simpan preferensi
  useEffect(() => {
    sharedAudioEngine.setVolumes(volumes);
    try {
      localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(volumes));
      localStorage.setItem(LEGACY_MUSIC_KEY, String(!volumes.muted));
    } catch {
      // Abaikan jika storage penuh
    }
  }, [volumes]);

  // Mulai Web Audio API secara aman setelah interaksi pertama pemain (pointerdown / keydown)
  useEffect(() => {
    const startAudio = () => {
      if (startedRef.current) return;
      startedRef.current = true;
      sharedAudioEngine.setVolumes(volumes);
      sharedAudioEngine.start();
    };
    window.addEventListener('pointerdown', startAudio, { once: true });
    window.addEventListener('keydown', startAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', startAudio);
      window.removeEventListener('keydown', startAudio);
    };
  }, []);

  const ensureStarted = useCallback(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      sharedAudioEngine.start();
    }
  }, []);

  const setMuted = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setVolumesState((prev) => {
      const muted = typeof next === 'function' ? next(prev.muted) : next;
      return { ...prev, muted };
    });
  }, []);

  // Kompatibilitas API lama agar toggle musik di header tetap mulus
  const musicEnabled = !volumes.muted;
  const setMusicEnabled = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      ensureStarted();
      setVolumesState((prev) => {
        const enabled = typeof next === 'function' ? next(!prev.muted) : next;
        return { ...prev, muted: !enabled };
      });
    },
    [ensureStarted],
  );

  const setChannelVolume = useCallback(
    (channel: 'master' | 'bgm' | 'sfx' | 'ambient', value: number) => {
      ensureStarted();
      const clamped = Math.max(0, Math.min(1, value));
      setVolumesState((prev) => ({
        ...prev,
        [channel]: clamped,
        muted: channel === 'master' && clamped > 0 ? false : prev.muted,
      }));
    },
    [ensureStarted],
  );

  const updateWorldContext = useCallback(
    (ctx: WorldAudioContextInput) => {
      const autoDecision = selectTrackFromContext(ctx);
      const targetTrack = manualTrack === 'auto' ? autoDecision.trackId : manualTrack;
      const targetIntensity: CombatIntensity =
        manualTrack === 'pertempuran_boss'
          ? 2
          : manualTrack === 'pertempuran'
            ? 1
            : autoDecision.intensity;

      if (targetTrack !== currentTrackId) {
        setCurrentTrackId(targetTrack);
        sharedAudioEngine.crossfadeToTrack(targetTrack, 1.6);
      }
      if (targetIntensity !== combatIntensity) {
        setCombatIntensityState(targetIntensity);
        sharedAudioEngine.setCombatIntensity(targetIntensity);
      }

      // Sesuaikan campuran suara alam (angin, air telaga, burung, api unggun)
      const waterLevel = ctx.inLoginScreen
        ? 0.08
        : ctx.nearestPondDist <= 14
          ? Math.max(0.15, 1 - ctx.nearestPondDist / 14)
          : 0.06;
      const windLevel =
        ctx.zoneSafety === 'danger' ? 0.72 : ctx.timeOfDay === 'night' ? 0.42 : 0.16;
      const birdsLevel =
        ctx.inLoginScreen || ctx.timeOfDay === 'night' || ctx.zoneSafety === 'danger'
          ? 0.04
          : ctx.zoneSafety === 'safe'
            ? 0.58
            : 0.4;
      const fireLevel = ctx.torchLit || ctx.nearCampfire ? 0.65 : 0;

      const mix: AmbientMix = {
        wind: windLevel,
        water: waterLevel,
        birds: birdsLevel,
        campfire: fireLevel,
      };
      sharedAudioEngine.setAmbientProfile(mix);
    },
    [manualTrack, currentTrackId, combatIntensity],
  );

  const selectTrack = useCallback(
    (track: BgmTrackId | 'auto') => {
      ensureStarted();
      setManualTrack(track);
      if (track !== 'auto') {
        setCurrentTrackId(track);
        sharedAudioEngine.crossfadeToTrack(track, 1.1);
        const intensity: CombatIntensity =
          track === 'pertempuran_boss' ? 2 : track === 'pertempuran' ? 1 : 0;
        setCombatIntensityState(intensity);
        sharedAudioEngine.setCombatIntensity(intensity);
      }
    },
    [ensureStarted],
  );

  const playSfx = useCallback(
    (kind: ProceduralSfxKind) => {
      ensureStarted();
      sharedAudioEngine.playSfx(kind);
    },
    [ensureStarted],
  );

  const playCombatSound = useCallback(
    (isCritical = false) => {
      ensureStarted();
      sharedAudioEngine.playSfx(isCritical ? 'critical' : 'hit');
    },
    [ensureStarted],
  );

  const playAnimalSfx = useCallback(
    (beastId: AnimalSoundKind, mood: AnimalSoundMood) => {
      ensureStarted();
      sharedAudioEngine.playAnimalSfx(beastId, mood);
    },
    [ensureStarted],
  );

  return {
    musicEnabled,
    setMusicEnabled,
    volumes,
    setMuted,
    setChannelVolume,
    currentTrack: BGM_TRACKS[currentTrackId],
    currentTrackId,
    manualTrack,
    combatIntensity,
    tracks: BGM_TRACK_LIST,
    selectTrack,
    updateWorldContext,
    playSfx,
    playCombatSound,
    playAnimalSfx,
  };
}
