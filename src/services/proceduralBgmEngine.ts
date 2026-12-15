/**
 * Sistem Musik Prosedural & Soundscape Ambient MMORPG (Web Audio API)
 * -------------------------------------------------------------------
 * Dirancang 100% prosedural tanpa aset audio eksternal, ringan di browser/HP menengah,
 * terinspirasi dari nuansa epik & hangat MMORPG klasik dengan komposisi orisinal.
 */

export type BgmTrackId =
  | 'menu_utama'
  | 'kota_utama'
  | 'desa'
  | 'hutan'
  | 'gurun'
  | 'gua'
  | 'dungeon'
  | 'pertempuran'
  | 'pertempuran_boss'
  | 'malam_hari';

export type InstrumentKind =
  | 'harpa'
  | 'seruling'
  | 'string'
  | 'piano'
  | 'pad_ambient'
  | 'perkusi_orkestra'
  | 'bass';

export type CombatIntensity = 0 | 1 | 2; // 0: damai, 1: pertempuran biasa, 2: boss / darurat

export interface AmbientMix {
  wind: number; // 0..1 (angin pegunungan / malam)
  water: number; // 0..1 (aliran sungai & telaga kolam)
  birds: number; // 0..1 (kicau burung pagi/siang desa & hutan)
  campfire: number; // 0..1 (api unggun pendopo & obor)
}

export interface VolumeSettings {
  master: number; // 0..1
  bgm: number; // 0..1
  sfx: number; // 0..1
  ambient: number; // 0..1
  muted: boolean;
}

export type ProceduralSfxKind =
  | 'hit'
  | 'critical'
  | 'gather'
  | 'miss'
  | 'ko'
  | 'heal'
  | 'spell_fire'
  | 'spell_ice'
  | 'spell_lightning'
  | 'fish_cast'
  | 'fish_catch'
  | 'craft'
  | 'mine'
  | 'level_up'
  | 'ui_click';

export type AnimalSoundKind =
  | 'serigala_gunung'
  | 'babi_hutan'
  | 'macan_kabut'
  | 'beruang_cadas';

export type AnimalSoundMood = 'aggro' | 'attack' | 'hurt' | 'defeat';

export interface TrackSpec {
  id: BgmTrackId;
  title: string;
  mood: string;
  scaleLabel: string;
  bpm: number;
  rootMidi: number; // Nada dasar MIDI (mis. 60 = C4)
  scaleIntervals: number[]; // Interval semitone dalam 1 oktaf
  chordProgression: number[][]; // Derajat tangga nada untuk akor tiap bar (4 bar siklus)
  leadInstrument: InstrumentKind;
  arpInstrument: InstrumentKind;
  padInstrument: InstrumentKind;
  hasPercussion: boolean;
  percussionStyle: 'none' | 'gentle' | 'ethnic' | 'march' | 'boss';
  melodyDensity: number; // 0..1 peluang nada melodi per ketukan 1/8
  melodyOctaveShift: number;
  reverbMix: number;
}

/**
 * 10 Track BGM Prosedural Unik — masing-masing memiliki tangga nada,
 * tempo, progresi akor, dan karakter instrumen sendiri.
 */
export const BGM_TRACKS: Record<BgmTrackId, TrackSpec> = {
  menu_utama: {
    id: 'menu_utama',
    title: 'Simfoni Gerbang Perintis',
    mood: 'Megah & Penuh Harapan',
    scaleLabel: 'F Lydian Pentatonik',
    bpm: 84,
    rootMidi: 65, // F4
    scaleIntervals: [0, 2, 4, 6, 7, 9, 11],
    chordProgression: [
      [0, 2, 4],
      [4, 6, 1],
      [5, 0, 2],
      [3, 5, 0],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'piano',
    padInstrument: 'pad_ambient',
    hasPercussion: true,
    percussionStyle: 'gentle',
    melodyDensity: 0.58,
    melodyOctaveShift: 0,
    reverbMix: 0.44,
  },
  kota_utama: {
    id: 'kota_utama',
    title: 'Alun-Alun Kota Perdagangan',
    mood: 'Hangat, Ramai & Bersemangat',
    scaleLabel: 'G Ionian Klasik',
    bpm: 104,
    rootMidi: 67, // G4
    scaleIntervals: [0, 2, 4, 5, 7, 9, 11],
    chordProgression: [
      [0, 2, 4],
      [4, 6, 1],
      [5, 0, 2],
      [3, 5, 0],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'piano',
    padInstrument: 'string',
    hasPercussion: true,
    percussionStyle: 'gentle',
    melodyDensity: 0.68,
    melodyOctaveShift: 0,
    reverbMix: 0.34,
  },
  desa: {
    id: 'desa',
    title: 'Desa Damai Nusantara',
    mood: 'Tentram, Harmonis & Puitis',
    scaleLabel: 'D Mayor Pentatonik',
    bpm: 84,
    rootMidi: 62, // D4
    scaleIntervals: [0, 2, 4, 7, 9],
    chordProgression: [
      [0, 2, 3],
      [3, 0, 2],
      [4, 1, 3],
      [0, 2, 4],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'harpa',
    padInstrument: 'pad_ambient',
    hasPercussion: false,
    percussionStyle: 'none',
    melodyDensity: 0.56,
    melodyOctaveShift: 0,
    reverbMix: 0.44,
  },
  hutan: {
    id: 'hutan',
    title: 'Rimba Hijau Berkabut',
    mood: 'Misterius Lembut & Alami',
    scaleLabel: 'E Dorian',
    bpm: 94,
    rootMidi: 64, // E4
    scaleIntervals: [0, 2, 3, 5, 7, 9, 10],
    chordProgression: [
      [0, 2, 4],
      [3, 5, 0],
      [6, 1, 3],
      [4, 6, 1],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'harpa',
    padInstrument: 'pad_ambient',
    hasPercussion: true,
    percussionStyle: 'gentle',
    melodyDensity: 0.6,
    melodyOctaveShift: 0,
    reverbMix: 0.48,
  },
  gurun: {
    id: 'gurun',
    title: 'Bukit Senja & Kafilah',
    mood: 'Eksotis, Hangat & Luas',
    scaleLabel: 'D Phrygian Dominant',
    bpm: 100,
    rootMidi: 62, // D4
    scaleIntervals: [0, 1, 4, 5, 7, 8, 10],
    chordProgression: [
      [0, 2, 4],
      [1, 3, 5],
      [6, 1, 3],
      [0, 2, 4],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'harpa',
    padInstrument: 'string',
    hasPercussion: true,
    percussionStyle: 'ethnic',
    melodyDensity: 0.66,
    melodyOctaveShift: 0,
    reverbMix: 0.42,
  },
  gua: {
    id: 'gua',
    title: 'Gua Kristal Gema',
    mood: 'Dingin, Tenang & Menggema',
    scaleLabel: 'C# Minor Pentatonik',
    bpm: 70,
    rootMidi: 61, // C#4
    scaleIntervals: [0, 3, 5, 7, 10],
    chordProgression: [
      [0, 1, 3],
      [3, 0, 2],
      [4, 1, 3],
      [0, 2, 3],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'piano',
    padInstrument: 'pad_ambient',
    hasPercussion: false,
    percussionStyle: 'none',
    melodyDensity: 0.42,
    melodyOctaveShift: 1,
    reverbMix: 0.58,
  },
  dungeon: {
    id: 'dungeon',
    title: 'Ngarai Kuno & Lereng Buas',
    mood: 'Tenang Waspada & Misterius',
    scaleLabel: 'A Harmonic Minor',
    bpm: 102,
    rootMidi: 57, // A3
    scaleIntervals: [0, 2, 3, 5, 7, 8, 11],
    chordProgression: [
      [0, 2, 4],
      [3, 5, 0],
      [5, 0, 2],
      [4, 6, 1],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'piano',
    padInstrument: 'pad_ambient',
    hasPercussion: true,
    percussionStyle: 'gentle',
    melodyDensity: 0.58,
    melodyOctaveShift: 1,
    reverbMix: 0.48,
  },
  pertempuran: {
    id: 'pertempuran',
    title: 'Bentrok Alam Bebas',
    mood: 'Fokus, Heroik & Terkendali',
    scaleLabel: 'E Aeolian',
    bpm: 112,
    rootMidi: 64, // E4
    scaleIntervals: [0, 2, 3, 5, 7, 8, 10],
    chordProgression: [
      [0, 2, 4],
      [5, 0, 2],
      [6, 1, 3],
      [4, 6, 1],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'piano',
    padInstrument: 'string',
    hasPercussion: true,
    percussionStyle: 'march',
    melodyDensity: 0.7,
    melodyOctaveShift: 0,
    reverbMix: 0.34,
  },
  pertempuran_boss: {
    id: 'pertempuran_boss',
    title: 'Tantangan Raja Gunung',
    mood: 'Megah, Waspada & Terkendali',
    scaleLabel: 'D Harmonic Minor',
    bpm: 120,
    rootMidi: 62, // D4
    scaleIntervals: [0, 2, 3, 5, 7, 8, 11],
    chordProgression: [
      [0, 2, 4],
      [5, 0, 2],
      [3, 5, 0],
      [4, 6, 1],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'piano',
    padInstrument: 'pad_ambient',
    hasPercussion: true,
    percussionStyle: 'boss',
    melodyDensity: 0.74,
    melodyOctaveShift: 0,
    reverbMix: 0.38,
  },
  malam_hari: {
    id: 'malam_hari',
    title: 'Nyanyian Kunang-Kunang',
    mood: 'Damai, Kontemplatif & Syahdu',
    scaleLabel: 'C Major9 / Pentatonik Malam',
    bpm: 72,
    rootMidi: 60, // C4
    scaleIntervals: [0, 2, 4, 7, 9, 11],
    chordProgression: [
      [0, 2, 4],
      [5, 0, 2],
      [3, 5, 0],
      [4, 5, 1],
    ],
    leadInstrument: 'seruling',
    arpInstrument: 'piano',
    padInstrument: 'pad_ambient',
    hasPercussion: false,
    percussionStyle: 'none',
    melodyDensity: 0.46,
    melodyOctaveShift: 0,
    reverbMix: 0.56,
  },
};

export const BGM_TRACK_LIST: TrackSpec[] = Object.values(BGM_TRACKS);

/** Konversi nada MIDI ke frekuensi Hertz (standar konser A4 = 440Hz). */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Mengubah derajat tangga nada (bisa melampaui 1 oktaf) ke nada MIDI yang sesuai skala. */
export function scaleDegreeToMidi(spec: TrackSpec, degree: number, octaveOffset = 0): number {
  const len = spec.scaleIntervals.length;
  const wrapped = ((degree % len) + len) % len;
  const extraOctaves = Math.floor(degree / len) + octaveOffset;
  return spec.rootMidi + spec.scaleIntervals[wrapped] + extraOctaves * 12;
}

/**
 * Generator melodi berbasis aturan musik (stepwise voice-leading + chord-tone gravity)
 * agar melodi terasa dinyanyikan/dimainkan musisi, bukan acak total.
 */
export function pickNextScaleDegree(
  prevDegree: number,
  chordDegrees: number[],
  stepIndexInBar: number,
  scaleLen: number,
): number {
  // Ketukan kuat (0 dan 4 pada grid 1/8) menargetkan nada akor agar harmoni selalu klop
  const isStrongBeat = stepIndexInBar === 0 || stepIndexInBar === 4;
  if (isStrongBeat) {
    let best = chordDegrees[0];
    let bestDist = Infinity;
    for (const cd of chordDegrees) {
      for (let oct = -1; oct <= 1; oct += 1) {
        const candidate = cd + oct * scaleLen;
        const dist = Math.abs(candidate - prevDegree);
        if (dist < bestDist && candidate >= -2 && candidate <= scaleLen + 4) {
          bestDist = dist;
          best = candidate;
        }
      }
    }
    // Sesekali lompat ke nada kelima atau ketiga akor untuk variasi tema
    if (Math.random() < 0.35) {
      const alt = chordDegrees[Math.floor(Math.random() * chordDegrees.length)];
      return Math.max(-1, Math.min(scaleLen + 2, alt));
    }
    return best;
  }

  // Ketukan lemah: dominan gerak melangkah ±1 atau ±2 tingkat (melodi lembut mengalir)
  const r = Math.random();
  let step = 1;
  if (r < 0.28) step = -1;
  else if (r < 0.56) step = 1;
  else if (r < 0.72) step = -2;
  else if (r < 0.88) step = 2;
  else if (r < 0.94) step = 0;
  else step = prevDegree > scaleLen * 0.6 ? -3 : 3;

  return Math.max(-2, Math.min(scaleLen + 4, prevDegree + step));
}

/**
 * Menentukan track BGM otomatis berdasarkan kondisi nyata pemain di dunia game.
 */
export function selectTrackFromContext(ctx: {
  inLoginScreen: boolean;
  inCombat: boolean;
  isBossCombat: boolean;
  activeTab: string;
  zoneSafety: 'safe' | 'wild' | 'danger';
  timeOfDay: 'day' | 'dusk' | 'night';
  playerX: number;
  playerZ: number;
  nearCaveOrMine?: boolean;
}): { trackId: BgmTrackId; intensity: CombatIntensity } {
  if (ctx.inLoginScreen) {
    return { trackId: 'menu_utama', intensity: 0 };
  }
  if (ctx.isBossCombat) {
    return { trackId: 'pertempuran_boss', intensity: 2 };
  }
  if (ctx.inCombat) {
    return { trackId: 'pertempuran', intensity: 1 };
  }
  if (ctx.activeTab === 'bursa' || ctx.activeTab === 'peradaban') {
    return { trackId: 'kota_utama', intensity: 0 };
  }
  if (ctx.zoneSafety === 'danger') {
    return { trackId: 'dungeon', intensity: 1 };
  }
  if (ctx.nearCaveOrMine) {
    return { trackId: 'gua', intensity: 0 };
  }
  if (ctx.timeOfDay === 'night') {
    return { trackId: 'malam_hari', intensity: 0 };
  }
  if (ctx.zoneSafety === 'safe') {
    return { trackId: 'desa', intensity: 0 };
  }
  // Sektor timur / selatan terbuka memberi nuansa savana/bukit senja, sektor lain hutan rimba
  if (ctx.playerX > 28 && ctx.playerZ > 16) {
    return { trackId: 'gurun', intensity: 0 };
  }
  return { trackId: 'hutan', intensity: 0 };
}

interface DeckBus {
  id: BgmTrackId;
  gainNode: GainNode;
  targetGain: number;
}

/**
 * Engine utama musik prosedural & ambient berbasis Web Audio API.
 */
export class ProceduralBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private reverbMixGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private volumes: VolumeSettings = {
    master: 0.8,
    bgm: 0.65,
    sfx: 0.85,
    ambient: 0.55,
    muted: false,
  };

  // Dual-deck BGM untuk crossfade halus tanpa suara putus
  private deckA: DeckBus | null = null;
  private deckB: DeckBus | null = null;
  private activeDeck: 'A' | 'B' = 'A';
  private currentTrackId: BgmTrackId = 'menu_utama';
  private combatIntensity: CombatIntensity = 0;

  // Sequencer timing (look-ahead scheduler ringan)
  private schedulerTimer: number | null = null;
  private isPlaying = false;
  private nextStepTime = 0;
  private stepCount = 0;
  private melodyDegree = 2;

  // Ambient continuous nodes
  private ambientInitialized = false;
  private windGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private fireGain: GainNode | null = null;
  private ambientMix: AmbientMix = { wind: 0.15, water: 0.1, birds: 0.35, campfire: 0 };
  private birdTimer: number | null = null;

  constructor(initialVolumes?: Partial<VolumeSettings>) {
    if (initialVolumes) {
      this.volumes = { ...this.volumes, ...initialVolumes };
    }
  }

  public init(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtxCls =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCls) return null;
      this.ctx = new AudioCtxCls();
      this.setupGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private setupGraph(ctx: AudioContext): void {
    // Kompresor ringan agar suara orkestra prosedural tidak pernah clipping saat intens
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.01, ctx.currentTime);
    compressor.release.setValueAtTime(0.22, ctx.currentTime);
    compressor.connect(ctx.destination);

    this.masterGain = ctx.createGain();
    this.bgmGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.ambientGain = ctx.createGain();

    this.bgmGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.ambientGain.connect(this.masterGain);
    this.masterGain.connect(compressor);

    // Multi-tap stereo reverb lembut dengan warm lowpass agar musik terasa halus & luas tanpa gaung tajam
    this.reverbInput = ctx.createGain();
    this.reverbMixGain = ctx.createGain();
    this.reverbMixGain.gain.setValueAtTime(0.42, ctx.currentTime);

    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    const delayMid = ctx.createDelay(1.0);
    delayL.delayTime.setValueAtTime(0.21, ctx.currentTime);
    delayR.delayTime.setValueAtTime(0.31, ctx.currentTime);
    delayMid.delayTime.setValueAtTime(0.43, ctx.currentTime);

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    const fbMid = ctx.createGain();
    fbL.gain.setValueAtTime(0.34, ctx.currentTime);
    fbR.gain.setValueAtTime(0.32, ctx.currentTime);
    fbMid.gain.setValueAtTime(0.22, ctx.currentTime);

    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.setValueAtTime(2200, ctx.currentTime);

    this.reverbInput.connect(delayL);
    this.reverbInput.connect(delayR);
    this.reverbInput.connect(delayMid);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);
    delayMid.connect(fbMid);
    fbMid.connect(delayL);
    delayL.connect(wetFilter);
    delayR.connect(wetFilter);
    delayMid.connect(wetFilter);
    wetFilter.connect(this.reverbMixGain);
    this.reverbMixGain.connect(this.bgmGain);

    // Dua deck BGM untuk crossfade sejati
    const gainA = ctx.createGain();
    gainA.gain.setValueAtTime(1, ctx.currentTime);
    gainA.connect(this.bgmGain);
    this.deckA = { id: this.currentTrackId, gainNode: gainA, targetGain: 1 };

    const gainB = ctx.createGain();
    gainB.gain.setValueAtTime(0, ctx.currentTime);
    gainB.connect(this.bgmGain);
    this.deckB = { id: this.currentTrackId, gainNode: gainB, targetGain: 0 };

    // Buffer white noise 2 detik dibuat sekali saja (zero-GC)
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      // Pink-filtered approximation agar suara angin, air, dan snare terasa alami
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
    }
    this.noiseBuffer = buffer;

    this.applyVolumesImmediate();
    this.setupAmbientLayers(ctx);
  }

  private setupAmbientLayers(ctx: AudioContext): void {
    if (this.ambientInitialized || !this.ambientGain || !this.noiseBuffer) return;
    this.ambientInitialized = true;

    // 1. Angin (pink noise dengan filter bandpass menyapu pelan)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.setValueAtTime(340, ctx.currentTime);
    windFilter.Q.setValueAtTime(1.8, ctx.currentTime);
    const windLfo = ctx.createOscillator();
    const windLfoGain = ctx.createGain();
    windLfo.frequency.setValueAtTime(0.11, ctx.currentTime);
    windLfoGain.gain.setValueAtTime(140, ctx.currentTime);
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();
    this.windGain = ctx.createGain();
    this.windGain.gain.setValueAtTime(0, ctx.currentTime);
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.ambientGain);
    windSrc.start();

    // 2. Air telaga & sungai (filtered pink noise frekuensi menengah gemericik)
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = this.noiseBuffer;
    waterSrc.loop = true;
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.setValueAtTime(1150, ctx.currentTime);
    waterFilter.Q.setValueAtTime(0.9, ctx.currentTime);
    const waterLfo = ctx.createOscillator();
    const waterLfoGain = ctx.createGain();
    waterLfo.frequency.setValueAtTime(0.24, ctx.currentTime);
    waterLfoGain.gain.setValueAtTime(220, ctx.currentTime);
    waterLfo.connect(waterLfoGain);
    waterLfoGain.connect(waterFilter.frequency);
    waterLfo.start();
    this.waterGain = ctx.createGain();
    this.waterGain.gain.setValueAtTime(0, ctx.currentTime);
    waterSrc.connect(waterFilter);
    waterFilter.connect(this.waterGain);
    this.waterGain.connect(this.ambientGain);
    waterSrc.start();

    // 3. Api unggun hangat (gemerisik frekuensi tinggi + dengung rendah lembut)
    const fireSrc = ctx.createBufferSource();
    fireSrc.buffer = this.noiseBuffer;
    fireSrc.loop = true;
    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = 'highpass';
    fireFilter.frequency.setValueAtTime(2400, ctx.currentTime);
    this.fireGain = ctx.createGain();
    this.fireGain.gain.setValueAtTime(0, ctx.currentTime);
    fireSrc.connect(fireFilter);
    fireFilter.connect(this.fireGain);
    this.fireGain.connect(this.ambientGain);
    fireSrc.start();

    // 4. Kicau burung + percik gemericik air alami (tetes sungai & telaga lembut)
    this.birdTimer = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx || !this.ambientGain || this.volumes.muted) return;
      if (this.ambientMix.birds >= 0.08 && Math.random() <= this.ambientMix.birds * 0.72) {
        this.triggerBirdChirp(this.ctx, this.ambientMix.birds);
      }
      if (this.ambientMix.water >= 0.14 && Math.random() <= this.ambientMix.water * 0.85) {
        this.triggerWaterBrookDrops(this.ctx, this.ambientMix.water);
      }
    }, 2600);

    this.applyAmbientMix();
  }

  private triggerWaterBrookDrops(ctx: AudioContext, level: number): void {
    if (!this.ambientGain) return;
    const now = ctx.currentTime + 0.04;
    const drops = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < drops; i += 1) {
      const start = now + i * (0.14 + Math.random() * 0.18);
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const baseFreq = 680 + Math.random() * 720;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 0.85, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, start + 0.065);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2100, start);
      const amp = 0.014 * level;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(amp, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.075);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.ambientGain);
      osc.start(start);
      osc.stop(start + 0.085);
    }
  }

  private triggerBirdChirp(ctx: AudioContext, level: number): void {
    if (!this.ambientGain) return;
    const now = ctx.currentTime + 0.05;
    const chirps = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < chirps; i += 1) {
      const start = now + i * (0.11 + Math.random() * 0.05);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const baseFreq = 2100 + Math.random() * 1400;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.28 + Math.random() * 0.18), start + 0.045);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, start + 0.09);
      const amp = 0.022 * level;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(amp, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);
      osc.connect(gain);
      gain.connect(this.ambientGain);
      osc.start(start);
      osc.stop(start + 0.1);
    }
  }

  public setVolumes(next: Partial<VolumeSettings>): VolumeSettings {
    this.volumes = {
      master: clamp01(next.master ?? this.volumes.master),
      bgm: clamp01(next.bgm ?? this.volumes.bgm),
      sfx: clamp01(next.sfx ?? this.volumes.sfx),
      ambient: clamp01(next.ambient ?? this.volumes.ambient),
      muted: next.muted ?? this.volumes.muted,
    };
    this.applyVolumesImmediate();
    return { ...this.volumes };
  }

  public getVolumes(): VolumeSettings {
    return { ...this.volumes };
  }

  private applyVolumesImmediate(): void {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.sfxGain || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.volumes.muted ? 0 : this.volumes.master;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
    this.bgmGain.gain.setTargetAtTime(this.volumes.bgm, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.volumes.ambient, now, 0.08);
  }

  public setAmbientProfile(mix: Partial<AmbientMix>): void {
    this.ambientMix = {
      wind: clamp01(mix.wind ?? this.ambientMix.wind),
      water: clamp01(mix.water ?? this.ambientMix.water),
      birds: clamp01(mix.birds ?? this.ambientMix.birds),
      campfire: clamp01(mix.campfire ?? this.ambientMix.campfire),
    };
    this.applyAmbientMix();
  }

  private applyAmbientMix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.windGain?.gain.setTargetAtTime(this.ambientMix.wind * 0.14, now, 0.45);
    this.waterGain?.gain.setTargetAtTime(this.ambientMix.water * 0.12, now, 0.45);
    this.fireGain?.gain.setTargetAtTime(this.ambientMix.campfire * 0.045, now, 0.35);
  }

  public start(): void {
    const ctx = this.init();
    if (!ctx || this.isPlaying) return;
    this.isPlaying = true;
    this.nextStepTime = ctx.currentTime + 0.06;
    this.stepCount = 0;
    this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 65);
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  public dispose(): void {
    this.stop();
    if (this.birdTimer !== null) {
      window.clearInterval(this.birdTimer);
      this.birdTimer = null;
    }
    void this.ctx?.close();
    this.ctx = null;
  }

  public getCurrentTrack(): TrackSpec {
    return BGM_TRACKS[this.currentTrackId];
  }

  public getCombatIntensity(): CombatIntensity {
    return this.combatIntensity;
  }

  public setCombatIntensity(intensity: CombatIntensity): void {
    this.combatIntensity = intensity;
  }

  /**
   * Crossfade halus antar track BGM saat pemain berpindah wilayah, masuk pertempuran, atau malam tiba.
   */
  public crossfadeToTrack(trackId: BgmTrackId, fadeDurationSec = 1.6): void {
    if (this.currentTrackId === trackId) return;
    this.currentTrackId = trackId;
    const ctx = this.ctx;
    if (!ctx || !this.deckA || !this.deckB) return;

    const now = ctx.currentTime;
    const incoming = this.activeDeck === 'A' ? this.deckB : this.deckA;
    const outgoing = this.activeDeck === 'A' ? this.deckA : this.deckB;

    incoming.id = trackId;
    incoming.targetGain = 1;
    outgoing.targetGain = 0;

    incoming.gainNode.gain.cancelScheduledValues(now);
    outgoing.gainNode.gain.cancelScheduledValues(now);
    incoming.gainNode.gain.setValueAtTime(incoming.gainNode.gain.value, now);
    outgoing.gainNode.gain.setValueAtTime(outgoing.gainNode.gain.value, now);
    incoming.gainNode.gain.linearRampToValueAtTime(1, now + fadeDurationSec);
    outgoing.gainNode.gain.linearRampToValueAtTime(0, now + fadeDurationSec);

    this.activeDeck = this.activeDeck === 'A' ? 'B' : 'A';
    if (this.reverbMixGain) {
      this.reverbMixGain.gain.setTargetAtTime(BGM_TRACKS[trackId].reverbMix, now, 0.4);
    }
  }

  private getActiveDeckOutput(): GainNode | null {
    if (!this.deckA || !this.deckB) return this.bgmGain;
    return this.activeDeck === 'A' ? this.deckA.gainNode : this.deckB.gainNode;
  }

  /**
   * Look-ahead sequencer (tiap ketukan adalah 1/8 note dalam BPM track aktif).
   */
  private schedulerTick(): void {
    if (!this.ctx || !this.isPlaying) return;
    const lookAheadSec = 0.18;
    while (this.nextStepTime < this.ctx.currentTime + lookAheadSec) {
      this.scheduleEighthStep(this.stepCount, this.nextStepTime);
      const spec = BGM_TRACKS[this.currentTrackId];
      // Tempo sedikit meningkat saat intensitas pertempuran naik
      const tempoBoost = this.combatIntensity === 2 ? 1.07 : this.combatIntensity === 1 ? 1.03 : 1;
      const eighthDuration = 60 / (spec.bpm * tempoBoost) / 2;
      this.nextStepTime += eighthDuration;
      this.stepCount += 1;
    }
  }

  private scheduleEighthStep(step: number, when: number): void {
    const ctx = this.ctx;
    const out = this.getActiveDeckOutput();
    if (!ctx || !out) return;

    const spec = BGM_TRACKS[this.currentTrackId];
    const barIdx = Math.floor(step / 8) % spec.chordProgression.length;
    const stepInBar = step % 8; // 0..7 (8 ketukan seperdelapan per bar)
    const chord = spec.chordProgression[barIdx];
    const eighthSec = 60 / spec.bpm / 2;

    // 1. Pad Ambient / String Chord pada awal setiap bar (stepInBar === 0)
    if (stepInBar === 0) {
      const barDur = eighthSec * 7.8;
      for (let i = 0; i < chord.length; i += 1) {
        const midi = scaleDegreeToMidi(spec, chord[i], -1);
        this.playInstrument(spec.padInstrument, midiToHz(midi), when, barDur, 0.055, out, true);
      }
    }

    // 2. Bass Hangat (ketukan 0 dan 4, tambah ketukan ke-6 saat mode tempur)
    if (stepInBar === 0 || stepInBar === 4 || (this.combatIntensity > 0 && stepInBar === 6)) {
      const bassDeg = stepInBar === 4 && chord.length > 2 ? chord[2] : chord[0];
      const bassMidi = scaleDegreeToMidi(spec, bassDeg, -2);
      const bassVel = this.combatIntensity > 0 ? 0.14 : 0.1;
      this.playInstrument('bass', midiToHz(bassMidi), when, eighthSec * 1.75, bassVel, out, false);
    }

    // 3. Arpeggio pengiring ultra-lembut (harpa diperkecil agar seruling menjadi fokus utama)
    const arpPattern = this.combatIntensity > 0 ? stepInBar % 2 === 0 : stepInBar % 2 === 0;
    if (arpPattern) {
      const arpDegree = chord[stepInBar % chord.length];
      const arpMidi = scaleDegreeToMidi(spec, arpDegree, stepInBar >= 6 ? 1 : 0);
      const arpVel = spec.arpInstrument === 'harpa' ? 0.014 : 0.026;
      this.playInstrument(
        spec.arpInstrument,
        midiToHz(arpMidi),
        when,
        eighthSec * 1.5,
        arpVel,
        out,
        true,
      );
    }

    // 4. Melodi Utama Berbasis Aturan (Seruling ekspresif + napas frasa di bar ke-4)
    const isPhraseBreath = barIdx === spec.chordProgression.length - 1 && stepInBar >= 6;
    const shouldPlayMelody =
      !isPhraseBreath &&
      (stepInBar === 0 || Math.random() < spec.melodyDensity + this.combatIntensity * 0.04);
    if (shouldPlayMelody) {
      this.melodyDegree = pickNextScaleDegree(
        this.melodyDegree,
        chord,
        stepInBar,
        spec.scaleIntervals.length,
      );
      const melMidi = scaleDegreeToMidi(spec, this.melodyDegree, spec.melodyOctaveShift);
      const durMult = stepInBar === 0 ? 2.5 : stepInBar % 2 === 0 ? 1.7 : 1.05;
      const melVel = 0.115;
      this.playInstrument(
        'seruling',
        midiToHz(melMidi),
        when,
        eighthSec * durMult,
        melVel,
        out,
        true,
      );
    }

    // 5. Layer Orkestra Tenang-Menegangkan saat Masuk Pertempuran (wajar & tidak bising)
    if (this.combatIntensity >= 1 && stepInBar % 2 === 0) {
      const ostinatoMidi = scaleDegreeToMidi(spec, chord[0], 0);
      this.playInstrument('string', midiToHz(ostinatoMidi), when, eighthSec * 1.15, 0.028, out, true);
    }
    if (this.combatIntensity === 2 && (stepInBar === 0 || stepInBar === 4)) {
      const powerMidi = scaleDegreeToMidi(spec, chord[2] ?? chord[0], -1);
      this.playInstrument('string', midiToHz(powerMidi), when, eighthSec * 2.2, 0.046, out, true);
    }

    // 6. Perkusi Orkestra (terkendali agar tetap nyaman di telinga & HP)
    const activeStyle =
      this.combatIntensity === 2
        ? 'boss'
        : this.combatIntensity === 1 && (!spec.hasPercussion || spec.percussionStyle === 'gentle')
          ? 'march'
          : spec.percussionStyle;

    if (activeStyle !== 'none') {
      this.schedulePercussionStep(activeStyle, stepInBar, when, out);
    }
  }

  private schedulePercussionStep(
    style: Exclude<TrackSpec['percussionStyle'], 'none'>,
    stepInBar: number,
    when: number,
    out: GainNode,
  ): void {
    if (style === 'gentle') {
      if (stepInBar === 0) this.playPercussionHit('timpani_soft', when, 0.055, out);
      if (stepInBar === 2 || stepInBar === 6) this.playPercussionHit('shaker', when, 0.02, out);
      return;
    }
    if (style === 'ethnic') {
      if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6) {
        this.playPercussionHit('timpani_soft', when, 0.075, out);
      }
      if (stepInBar === 2 || stepInBar === 4 || stepInBar === 7) {
        this.playPercussionHit('shaker', when, 0.028, out);
      }
      return;
    }
    if (style === 'march') {
      if (stepInBar === 0 || stepInBar === 4) this.playPercussionHit('timpani', when, 0.095, out);
      if (stepInBar === 2 || stepInBar === 6) this.playPercussionHit('snare', when, 0.04, out);
      if (stepInBar % 2 === 1) this.playPercussionHit('shaker', when, 0.018, out);
      return;
    }
    // style === 'boss' — tegas namun tetap lembut & nyaman didengar
    if (stepInBar === 0 || stepInBar === 4) {
      this.playPercussionHit('timpani', when, 0.12, out);
    }
    if (stepInBar === 2 || stepInBar === 6) {
      this.playPercussionHit('snare', when, 0.052, out);
    }
    if (stepInBar === 3 || stepInBar === 7) {
      this.playPercussionHit('shaker', when, 0.022, out);
    }
  }

  /**
   * Sintesis 7 Instrumen Prosedural Web Audio API.
   */
  private playInstrument(
    kind: InstrumentKind,
    freq: number,
    when: number,
    duration: number,
    velocity: number,
    dest: AudioNode,
    sendToReverb: boolean,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    if (kind === 'harpa') {
      // Harpa petik halus: attack lembut tanpa klik + resonansi hangat
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      harmonic.type = 'sine';
      osc.frequency.setValueAtTime(freq, when);
      harmonic.frequency.setValueAtTime(freq * 2, when);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(4200, freq * 4.8), when);
      filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.45), when + Math.max(0.32, duration * 0.9));
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(velocity, when + 0.016);
      env.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.34, duration + 0.08));
      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.24, when);
      osc.connect(filter);
      harmonic.connect(harmGain);
      harmGain.connect(filter);
      filter.connect(env);
      env.connect(dest);
      if (sendToReverb && this.reverbInput) env.connect(this.reverbInput);
      osc.start(when);
      harmonic.start(when);
      const stopAt = when + Math.max(0.36, duration + 0.1);
      osc.stop(stopAt);
      harmonic.stop(stopAt);
      return;
    }

    if (kind === 'seruling') {
      // Seruling bambu/kayu sangat halus: vibrato masuk bertahap (delayed vibrato), harmoni hangat, release sutra
      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      const warmthFilter = ctx.createBiquadFilter();
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const env = ctx.createGain();

      osc.type = 'sine';
      subOsc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.992, when);
      osc.frequency.exponentialRampToValueAtTime(freq, when + 0.055);
      subOsc.frequency.setValueAtTime(freq * 2, when);
      subGain.gain.setValueAtTime(0.08, when);

      // Vibrato pelan yang tumbuh halus setelah awal nada
      vib.frequency.setValueAtTime(4.7, when);
      vibGain.gain.setValueAtTime(freq * 0.002, when);
      vibGain.gain.linearRampToValueAtTime(freq * 0.0085, when + Math.min(0.26, duration * 0.5));
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      warmthFilter.type = 'lowpass';
      warmthFilter.frequency.setValueAtTime(Math.min(3400, freq * 4.2), when);

      const safeDur = Math.max(0.18, duration);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(velocity, when + 0.095);
      env.gain.setValueAtTime(velocity * 0.88, when + Math.max(0.11, safeDur * 0.72));
      env.gain.exponentialRampToValueAtTime(0.0001, when + safeDur + 0.05);

      osc.connect(warmthFilter);
      subOsc.connect(subGain);
      subGain.connect(warmthFilter);
      warmthFilter.connect(env);
      env.connect(dest);
      if (sendToReverb && this.reverbInput) env.connect(this.reverbInput);

      // Napas seruling ekstra halus agar terasa bernyawa tanpa mendesis
      if (this.noiseBuffer) {
        const breath = ctx.createBufferSource();
        breath.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(freq * 1.85, when);
        bp.Q.setValueAtTime(5.2, when);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0001, when);
        bg.gain.linearRampToValueAtTime(velocity * 0.075, when + 0.055);
        bg.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(0.22, safeDur));
        breath.connect(bp);
        bp.connect(bg);
        bg.connect(dest);
        breath.start(when);
        breath.stop(when + Math.min(0.25, safeDur + 0.02));
      }

      osc.start(when);
      subOsc.start(when);
      vib.start(when);
      osc.stop(when + safeDur + 0.07);
      subOsc.stop(when + safeDur + 0.07);
      vib.stop(when + safeDur + 0.07);
      return;
    }

    if (kind === 'piano') {
      // Piano akustik hangat: transient bulat + resonansi lembut
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(freq, when);
      o2.frequency.setValueAtTime(freq * 2, when);
      g2.gain.setValueAtTime(0.22, when);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(3900, freq * 4.5), when);
      lp.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.35), when + duration);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(velocity, when + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.42, duration + 0.06));
      o1.connect(lp);
      o2.connect(g2);
      g2.connect(lp);
      lp.connect(env);
      env.connect(dest);
      if (sendToReverb && this.reverbInput) env.connect(this.reverbInput);
      o1.start(when);
      o2.start(when);
      o1.stop(when + Math.max(0.46, duration + 0.08));
      o2.stop(when + Math.max(0.46, duration + 0.08));
      return;
    }

    if (kind === 'string') {
      // String orkestra beludru: triangle + sine choral detune dengan lowpass lembut 960Hz
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(freq, when);
      o2.frequency.setValueAtTime(freq * 1.003, when);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(960, when);
      const attack = Math.min(0.22, duration * 0.3);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(velocity * 0.68, when + attack);
      env.gain.setValueAtTime(velocity * 0.6, when + Math.max(attack + 0.03, duration * 0.78));
      env.gain.exponentialRampToValueAtTime(0.0001, when + duration + 0.06);
      o1.connect(lp);
      o2.connect(lp);
      lp.connect(env);
      env.connect(dest);
      if (sendToReverb && this.reverbInput) env.connect(this.reverbInput);
      o1.start(when);
      o2.start(when);
      o1.stop(when + duration + 0.08);
      o2.stop(when + duration + 0.08);
      return;
    }

    if (kind === 'pad_ambient') {
      // Pad ambient lembut: dua sine/triangle seimbang dengan swell halus dan ekor panjang
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq, when);
      o2.frequency.setValueAtTime(freq * 0.9975, when);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(860, when);
      const attack = Math.min(0.75, duration * 0.36);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(velocity * 0.58, when + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, when + duration + 0.08);
      o1.connect(lp);
      o2.connect(lp);
      lp.connect(env);
      env.connect(dest);
      if (sendToReverb && this.reverbInput) env.connect(this.reverbInput);
      o1.start(when);
      o2.start(when);
      o1.stop(when + duration + 0.1);
      o2.stop(when + duration + 0.1);
      return;
    }

    // kind === 'bass'
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, when);
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(velocity * 0.95, when + 0.022);
    env.gain.exponentialRampToValueAtTime(0.0001, when + duration + 0.04);
    osc.connect(lp);
    lp.connect(env);
    env.connect(dest);
    osc.start(when);
    osc.stop(when + duration + 0.06);
  }

  private playPercussionHit(
    drum: 'timpani' | 'timpani_soft' | 'snare' | 'shaker',
    when: number,
    velocity: number,
    dest: AudioNode,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (drum === 'timpani' || drum === 'timpani_soft') {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(drum === 'timpani' ? 115 : 92, when);
      osc.frequency.exponentialRampToValueAtTime(48, when + 0.22);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(velocity, when + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, when + 0.32);
      osc.connect(env);
      env.connect(dest);
      osc.start(when);
      osc.stop(when + 0.34);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    if (drum === 'snare') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1950, when);
      filter.Q.setValueAtTime(1.1, when);
      env.gain.setValueAtTime(velocity, when);
      env.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
      src.connect(filter);
      filter.connect(env);
      env.connect(dest);
      src.start(when);
      src.stop(when + 0.15);
    } else {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(5200, when);
      env.gain.setValueAtTime(velocity, when);
      env.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
      src.connect(filter);
      filter.connect(env);
      env.connect(dest);
      src.start(when);
      src.stop(when + 0.07);
    }
  }

  /**
   * Pemutar Efek Suara (SFX) melalui bus sfxGain yang terpisah dari BGM.
   */
  public playSfx(kind: ProceduralSfxKind): void {
    const ctx = this.init();
    if (!ctx || !this.sfxGain || this.volumes.muted || this.volumes.sfx <= 0.01) return;
    const now = ctx.currentTime;
    const dest = this.sfxGain;

    if (kind === 'ui_click') {
      this.playInstrument('piano', 880, now, 0.09, 0.11, dest, false);
      return;
    }
    if (kind === 'craft') {
      this.playInstrument('harpa', 523.25, now, 0.18, 0.15, dest, false);
      this.playInstrument('harpa', 659.25, now + 0.07, 0.22, 0.16, dest, false);
      this.playInstrument('harpa', 783.99, now + 0.14, 0.28, 0.18, dest, false);
      return;
    }
    if (kind === 'mine') {
      // Bunyi beliung menghantam batu + kilau kristal gua
      const clang = ctx.createOscillator();
      const clangGain = ctx.createGain();
      clang.type = 'triangle';
      clang.frequency.setValueAtTime(980, now);
      clang.frequency.exponentialRampToValueAtTime(410, now + 0.11);
      clangGain.gain.setValueAtTime(0.18, now);
      clangGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      clang.connect(clangGain);
      clangGain.connect(dest);
      clang.start(now);
      clang.stop(now + 0.14);
      this.playInstrument('harpa', 1174.66, now + 0.05, 0.22, 0.11, dest, false);
      return;
    }
    if (kind === 'heal') {
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, idx) => {
        this.playInstrument('harpa', hz, now + idx * 0.07, 0.38, 0.14, dest, false);
      });
      return;
    }
    if (kind === 'fish_cast') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.26);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.29);
      return;
    }
    if (kind === 'fish_catch') {
      [587.33, 739.99, 880, 1174.66].forEach((hz, idx) => {
        this.playInstrument('piano', hz, now + idx * 0.08, 0.34, 0.17, dest, false);
      });
      return;
    }
    if (kind === 'level_up') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((hz, idx) => {
        this.playInstrument('harpa', hz, now + idx * 0.085, 0.52, 0.18, dest, false);
      });
      return;
    }
    if (kind === 'spell_fire' || kind === 'spell_ice' || kind === 'spell_lightning') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'spell_lightning' ? 'sawtooth' : kind === 'spell_fire' ? 'triangle' : 'sine';
      const f1 = kind === 'spell_lightning' ? 920 : kind === 'spell_fire' ? 220 : 1240;
      const f2 = kind === 'spell_lightning' ? 140 : kind === 'spell_fire' ? 540 : 620;
      osc.frequency.setValueAtTime(f1, now);
      osc.frequency.exponentialRampToValueAtTime(f2, now + 0.28);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.34);
      return;
    }

    // hit / critical / gather — sintesis tumbukan fisik realistis berlapis (transient kulit/kayu + sub-thud tubuh + resonansi)
    if (kind === 'hit' || kind === 'critical' || kind === 'gather') {
      const isCrit = kind === 'critical';
      const isGather = kind === 'gather';

      // Layer 1: Sub-thud tumbukan fisik (massa tubuh / batang senjata)
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = isCrit ? 'triangle' : 'sine';
      thud.frequency.setValueAtTime(isCrit ? 195 : isGather ? 175 : 155, now);
      thud.frequency.exponentialRampToValueAtTime(isCrit ? 38 : isGather ? 68 : 44, now + (isCrit ? 0.17 : 0.12));
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.linearRampToValueAtTime(isCrit ? 0.34 : isGather ? 0.16 : 0.26, now + 0.006);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + (isCrit ? 0.19 : 0.13));
      thud.connect(thudGain);
      thudGain.connect(dest);
      thud.start(now);
      thud.stop(now + 0.21);

      // Layer 2: Contact snap / transient gesekan keras dari pink noise terfilter
      if (this.noiseBuffer) {
        const snap = ctx.createBufferSource();
        snap.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(isCrit ? 2450 : isGather ? 1350 : 1750, now);
        bp.Q.setValueAtTime(isCrit ? 1.2 : 1.5, now);
        const snapGain = ctx.createGain();
        snapGain.gain.setValueAtTime(isCrit ? 0.42 : isGather ? 0.22 : 0.3, now);
        snapGain.gain.exponentialRampToValueAtTime(0.0001, now + (isCrit ? 0.085 : 0.052));
        snap.connect(bp);
        bp.connect(snapGain);
        snapGain.connect(dest);
        snap.start(now);
        snap.stop(now + 0.1);
      }

      // Layer 3: Overtone tajam untuk serangan kritikal / tebasan logam
      if (isCrit) {
        const ring = ctx.createOscillator();
        const ringFilter = ctx.createBiquadFilter();
        const ringGain = ctx.createGain();
        ring.type = 'sawtooth';
        ring.frequency.setValueAtTime(620, now + 0.004);
        ring.frequency.exponentialRampToValueAtTime(210, now + 0.16);
        ringFilter.type = 'bandpass';
        ringFilter.frequency.setValueAtTime(1100, now);
        ringFilter.Q.setValueAtTime(2.4, now);
        ringGain.gain.setValueAtTime(0.14, now + 0.004);
        ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        ring.connect(ringFilter);
        ringFilter.connect(ringGain);
        ringGain.connect(dest);
        ring.start(now + 0.004);
        ring.stop(now + 0.19);
      }
      return;
    }

    // miss / ko
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(dest);
    if (kind === 'miss') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(100, now + 0.22);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      osc.frequency.setValueAtTime(1046.5, now + 0.32);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.56);
    }
  }

  /**
   * Sintesis suara hewan liar realistis berbasis forman, modulasi tenggorokan,
   * serta noise napas/desis (Serigala, Celeng, Macan Tebing, Beruang Cadas).
   */
  public playAnimalSfx(beastId: AnimalSoundKind, mood: AnimalSoundMood): void {
    const ctx = this.init();
    if (!ctx || !this.sfxGain || this.volumes.muted || this.volumes.sfx <= 0.01) return;
    const now = ctx.currentTime;
    const dest = this.sfxGain;

    const addBreathNoise = (
      startAt: number,
      dur: number,
      centerHz: number,
      q: number,
      peakGain: number,
    ) => {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(centerHz, startAt);
      bp.Q.setValueAtTime(q, startAt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, startAt);
      g.gain.linearRampToValueAtTime(peakGain, startAt + Math.min(0.04, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(startAt);
      src.stop(startAt + dur + 0.03);
    };

    if (beastId === 'serigala_gunung') {
      if (mood === 'aggro') {
        // Lolongan & geraman serigala gunung yang realistis
        const voice = ctx.createOscillator();
        const over = ctx.createOscillator();
        const overGain = ctx.createGain();
        const formant = ctx.createBiquadFilter();
        const env = ctx.createGain();

        voice.type = 'triangle';
        over.type = 'sine';
        voice.frequency.setValueAtTime(220, now);
        voice.frequency.exponentialRampToValueAtTime(470, now + 0.24);
        voice.frequency.exponentialRampToValueAtTime(420, now + 0.56);
        voice.frequency.exponentialRampToValueAtTime(295, now + 0.85);
        over.frequency.setValueAtTime(440, now);
        over.frequency.exponentialRampToValueAtTime(940, now + 0.24);
        over.frequency.exponentialRampToValueAtTime(590, now + 0.85);
        overGain.gain.setValueAtTime(0.24, now);

        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(680, now);
        formant.frequency.linearRampToValueAtTime(980, now + 0.3);
        formant.frequency.linearRampToValueAtTime(520, now + 0.85);
        formant.Q.setValueAtTime(2.6, now);

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.2, now + 0.09);
        env.gain.setValueAtTime(0.17, now + 0.52);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);

        voice.connect(formant);
        over.connect(overGain);
        overGain.connect(formant);
        formant.connect(env);
        env.connect(dest);
        voice.start(now);
        over.start(now);
        voice.stop(now + 0.9);
        over.stop(now + 0.9);
        addBreathNoise(now, 0.55, 1100, 1.8, 0.07);
        return;
      }

      // attack / hurt / defeat untuk serigala
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      if (mood === 'attack') {
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(118, now + 0.14);
        filter.frequency.setValueAtTime(1600, now);
        env.gain.setValueAtTime(0.24, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
        addBreathNoise(now, 0.09, 2100, 1.4, 0.18);
      } else if (mood === 'hurt') {
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.exponentialRampToValueAtTime(255, now + 0.16);
        filter.frequency.setValueAtTime(1900, now);
        env.gain.setValueAtTime(0.19, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      } else {
        osc.frequency.setValueAtTime(310, now);
        osc.frequency.exponentialRampToValueAtTime(115, now + 0.34);
        filter.frequency.setValueAtTime(900, now);
        env.gain.setValueAtTime(0.16, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      }
      osc.connect(filter);
      filter.connect(env);
      env.connect(dest);
      osc.start(now);
      osc.stop(now + 0.38);
      return;
    }

    if (beastId === 'babi_hutan') {
      // Dengusan ganda & geraman berat celeng hutan (AM throat rattle)
      const pulses = mood === 'aggro' || mood === 'attack' ? [0, 0.16] : [0];
      pulses.forEach((offset, idx) => {
        const start = now + offset;
        const dur = mood === 'hurt' ? 0.22 : mood === 'defeat' ? 0.35 : 0.14;
        const osc = ctx.createOscillator();
        const rattle = ctx.createOscillator();
        const rattleGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();

        osc.type = 'sawtooth';
        const baseHz = mood === 'hurt' ? 490 : mood === 'defeat' ? 210 : 104 - idx * 14;
        osc.frequency.setValueAtTime(baseHz, start);
        osc.frequency.exponentialRampToValueAtTime(Math.max(52, baseHz * 0.62), start + dur);

        rattle.type = 'sine';
        rattle.frequency.setValueAtTime(28, start);
        rattleGain.gain.setValueAtTime(24, start);
        rattle.connect(rattleGain);
        rattleGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(mood === 'hurt' ? 1200 : 480, start);
        filter.Q.setValueAtTime(1.6, start);

        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(0.24, start + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(filter);
        filter.connect(env);
        env.connect(dest);
        osc.start(start);
        rattle.start(start);
        osc.stop(start + dur + 0.02);
        rattle.stop(start + dur + 0.02);
        addBreathNoise(start, dur * 0.9, 650, 1.3, 0.16);
      });
      return;
    }

    if (beastId === 'macan_kabut') {
      // Geraman kucing besar (FM vocal fold rasp + desis napas tajam)
      const dur = mood === 'aggro' ? 0.46 : mood === 'attack' ? 0.24 : 0.3;
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const formant = ctx.createBiquadFilter();
      const env = ctx.createGain();

      carrier.type = 'sawtooth';
      const fStart = mood === 'hurt' ? 540 : mood === 'attack' ? 260 : 148;
      const fEnd = mood === 'hurt' ? 280 : mood === 'attack' ? 105 : 88;
      carrier.frequency.setValueAtTime(fStart, now);
      carrier.frequency.exponentialRampToValueAtTime(fEnd, now + dur);

      mod.type = 'sine';
      mod.frequency.setValueAtTime(42, now);
      modGain.gain.setValueAtTime(mood === 'hurt' ? 35 : 52, now);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(mood === 'hurt' ? 1350 : 780, now);
      formant.Q.setValueAtTime(1.5, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.24, now + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      carrier.connect(formant);
      formant.connect(env);
      env.connect(dest);
      carrier.start(now);
      mod.start(now);
      carrier.stop(now + dur + 0.03);
      mod.stop(now + dur + 0.03);

      addBreathNoise(now, dur * 0.95, mood === 'attack' ? 3600 : 2900, 1.4, 0.2);
      return;
    }

    // beruang_cadas — Auman beruang cadas berat dari dada
    const dur = mood === 'aggro' ? 0.66 : mood === 'attack' ? 0.32 : mood === 'defeat' ? 0.56 : 0.24;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const rumble = ctx.createOscillator();
    const rumbleGain = ctx.createGain();
    const chestFilter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    const startHz = mood === 'hurt' ? 155 : mood === 'attack' ? 108 : 74;
    const endHz = mood === 'hurt' ? 82 : mood === 'attack' ? 52 : 44;
    o1.frequency.setValueAtTime(startHz, now);
    o1.frequency.exponentialRampToValueAtTime(endHz, now + dur);
    o2.frequency.setValueAtTime(startHz * 1.48, now);
    o2.frequency.exponentialRampToValueAtTime(endHz * 1.44, now + dur);

    rumble.type = 'sine';
    rumble.frequency.setValueAtTime(22, now);
    rumbleGain.gain.setValueAtTime(18, now);
    rumble.connect(rumbleGain);
    rumbleGain.connect(o1.frequency);

    chestFilter.type = 'lowpass';
    chestFilter.frequency.setValueAtTime(260, now);
    chestFilter.frequency.linearRampToValueAtTime(mood === 'aggro' ? 640 : 480, now + dur * 0.32);
    chestFilter.frequency.linearRampToValueAtTime(190, now + dur);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.055);
    env.gain.setValueAtTime(0.24, now + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    o1.connect(chestFilter);
    o2.connect(chestFilter);
    chestFilter.connect(env);
    env.connect(dest);

    o1.start(now);
    o2.start(now);
    rumble.start(now);
    o1.stop(now + dur + 0.04);
    o2.stop(now + dur + 0.04);
    rumble.stop(now + dur + 0.04);

    addBreathNoise(now, dur * 0.85, 460, 0.9, 0.22);
  }
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

// Singleton bersama agar hook & Arena PvP memakai mixer dan bus volume yang sama
export const sharedAudioEngine = new ProceduralBgmEngine();
