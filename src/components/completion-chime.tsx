import { useAudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useEffect } from 'react';

/** Mounted only on a successful result. Never queue a sound after leaving the screen. */
export function CompletionChime({ afterCount }: { afterCount: boolean }) {
  const player = useAudioPlayer(require('../../assets/sounds/plan-complete.wav'));
  useEffect(() => {
    let cancelled = false;
    async function play() {
      const deadline = Date.now() + 4000;
      if (afterCount) await new Promise((resolve) => setTimeout(resolve, 180));
      while (!cancelled && Date.now() < deadline) {
        if (player.isLoaded && (!afterCount || !(await Speech.isSpeakingAsync()))) {
          if (!cancelled) player.play();
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
    }
    void play().catch((error) => console.warn('Completion sound unavailable', error));
    return () => { cancelled = true; };
  }, [player, afterCount]);
  return null;
}
