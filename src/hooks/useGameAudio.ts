import { useCallback, useEffect, useRef, useState } from 'react';

const MUSIC_KEY = 'techonline_music_enabled';
const COMBAT_KEY = 'techonline_combat_sound_enabled';

export function useGameAudio() {
  const [musicEnabled, setMusicEnabled] = useState(() => localStorage.getItem(MUSIC_KEY) !== 'false');
  const [combatSoundEnabled, setCombatSoundEnabled] = useState(() => localStorage.getItem(COMBAT_KEY) !== 'false');
  const audioContextRef = useRef<AudioContext | null>(null);
  const musicTimerRef = useRef<number | null>(null);
  const musicStartedRef = useRef(false);

  const getContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    if (audioContextRef.current.state === 'suspended') {
      void audioContextRef.current.resume();
    }
    return audioContextRef.current;
  }, []);

  const playTone = useCallback((frequency: number, duration: number, volume: number, delay = 0) => {
    const context = getContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }, [getContext]);

  const playCombatSound = useCallback(() => {
    if (!combatSoundEnabled) return;
    playTone(95, 0.14, 0.075);
    playTone(62, 0.22, 0.055, 0.05);
  }, [combatSoundEnabled, playTone]);

  useEffect(() => {
    localStorage.setItem(MUSIC_KEY, String(musicEnabled));
    if (!musicEnabled) {
      if (musicTimerRef.current) window.clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
      musicStartedRef.current = false;
      return;
    }

    const notes = [110, 146.83, 164.81, 130.81, 196, 164.81];
    let index = 0;
    const startMusic = () => {
      if (musicStartedRef.current) return;
      musicStartedRef.current = true;
      const playAmbience = () => {
        playTone(notes[index % notes.length], 1.8, 0.018);
        playTone(notes[(index + 2) % notes.length] / 2, 2.4, 0.012, 0.15);
        index += 1;
      };
      playAmbience();
      musicTimerRef.current = window.setInterval(playAmbience, 2400);
    };
    window.addEventListener('pointerdown', startMusic, { once: true });
    window.addEventListener('keydown', startMusic, { once: true });
    return () => {
      if (musicTimerRef.current) window.clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
      musicStartedRef.current = false;
      window.removeEventListener('pointerdown', startMusic);
      window.removeEventListener('keydown', startMusic);
    };
  }, [musicEnabled, playTone]);

  useEffect(() => {
    localStorage.setItem(COMBAT_KEY, String(combatSoundEnabled));
  }, [combatSoundEnabled]);

  useEffect(() => () => {
    if (musicTimerRef.current) window.clearInterval(musicTimerRef.current);
    void audioContextRef.current?.close();
  }, []);

  return {
    musicEnabled,
    combatSoundEnabled,
    setMusicEnabled,
    setCombatSoundEnabled,
    playCombatSound,
  };
}
