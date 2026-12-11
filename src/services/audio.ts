import { sharedAudioEngine } from './proceduralBgmEngine';

export type SfxType = 'hit' | 'critical' | 'miss' | 'ko';

/**
 * Memutar efek suara duel Arena melalui bus SFX terpusat sehingga
 * mengikuti pengatur volume SFX dan tombol mute pemain.
 */
export function playArcadeSfx(type: SfxType, soundOn: boolean): void {
  if (!soundOn) return;
  try {
    sharedAudioEngine.playSfx(type);
  } catch {
    // Abaikan diam-diam bila Web Audio diblokir browser
  }
}
