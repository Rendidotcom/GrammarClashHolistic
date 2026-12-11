import { Music, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import type { BgmTrackId, TrackSpec, VolumeSettings } from '../services/proceduralBgmEngine';

interface AudioMixerPanelProps {
  open: boolean;
  onClose: () => void;
  volumes: VolumeSettings;
  onSetMuted: (muted: boolean) => void;
  onSetVolume: (channel: 'master' | 'bgm' | 'sfx' | 'ambient', value: number) => void;
  currentTrack: TrackSpec;
  manualTrack: BgmTrackId | 'auto';
  combatIntensity: number;
  tracks: TrackSpec[];
  onSelectTrack: (track: BgmTrackId | 'auto') => void;
}

export function AudioMixerPanel({
  open,
  onClose,
  volumes,
  onSetMuted,
  onSetVolume,
  currentTrack,
  manualTrack,
  combatIntensity,
  tracks,
  onSelectTrack,
}: AudioMixerPanelProps) {
  if (!open) return null;

  return (
    <div className="audio-mixer-popover" role="dialog" aria-label="Pengaturan Musik & Audio Dunia">
      <div className="audio-mixer-head">
        <div className="audio-mixer-title">
          <Music size={15} />
          <span>Mixer Musik & Suara Alam</span>
        </div>
        <div className="audio-mixer-head-actions">
          <button
            type="button"
            className="audio-mute-btn"
            onClick={() => onSetMuted(!volumes.muted)}
            aria-label={volumes.muted ? 'Bunyikan suara' : 'Bisukan semua suara'}
          >
            {volumes.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>{volumes.muted ? 'Mati' : 'Aktif'}</span>
          </button>
          <button
            type="button"
            className="hud-mini-btn"
            onClick={onClose}
            aria-label="Tutup panel audio"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="audio-now-playing">
        <strong>{currentTrack.title}</strong>
        <div className="audio-track-meta">
          <span>{currentTrack.scaleLabel}</span>
          <span>·</span>
          <span className="tabular-nums">{currentTrack.bpm} BPM</span>
          <span>·</span>
          <span>
            {combatIntensity === 2
              ? 'Klimaks Boss'
              : combatIntensity === 1
                ? 'Layer Tempur'
                : currentTrack.mood}
          </span>
        </div>
      </div>

      <div className="audio-sliders">
        <label className="audio-slider-row">
          <span>Master</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volumes.master * 100)}
            onChange={(e) => onSetVolume('master', Number(e.target.value) / 100)}
          />
          <span className="tabular-nums">{Math.round(volumes.master * 100)}%</span>
        </label>
        <label className="audio-slider-row">
          <span>BGM Orkestra</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volumes.bgm * 100)}
            onChange={(e) => onSetVolume('bgm', Number(e.target.value) / 100)}
          />
          <span className="tabular-nums">{Math.round(volumes.bgm * 100)}%</span>
        </label>
        <label className="audio-slider-row">
          <span>Efek (SFX)</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volumes.sfx * 100)}
            onChange={(e) => onSetVolume('sfx', Number(e.target.value) / 100)}
          />
          <span className="tabular-nums">{Math.round(volumes.sfx * 100)}%</span>
        </label>
        <label className="audio-slider-row">
          <span>Alam & Angin</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volumes.ambient * 100)}
            onChange={(e) => onSetVolume('ambient', Number(e.target.value) / 100)}
          />
          <span className="tabular-nums">{Math.round(volumes.ambient * 100)}%</span>
        </label>
      </div>

      <div className="audio-track-select-wrap">
        <label htmlFor="bgm-track-select">
          <SlidersHorizontal size={13} />
          <span>Mode Track BGM (10 Tema)</span>
        </label>
        <select
          id="bgm-track-select"
          value={manualTrack}
          onChange={(e) => onSelectTrack(e.target.value as BgmTrackId | 'auto')}
        >
          <option value="auto">Otomatis · Ikuti Wilayah & Waktu</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} ({t.bpm} BPM)
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
