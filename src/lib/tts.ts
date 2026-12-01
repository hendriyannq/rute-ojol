import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

let lastSpokenKey = '';
let lastSpokenAt = 0;

export async function speakNav(text: string, dedupeKey?: string): Promise<void> {
  const now = Date.now();
  if (dedupeKey && dedupeKey === lastSpokenKey && now - lastSpokenAt < 12000) {
    return;
  }
  lastSpokenKey = dedupeKey ?? text;
  lastSpokenAt = now;

  try {
    if (Capacitor.isNativePlatform()) {
      await TextToSpeech.speak({
        text,
        lang: 'id-ID',
        rate: 1.0,
        pitch: 1.0,
        volume: 1.0,
        category: 'ambient',
      });
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      utterance.rate = 1.02;
      window.speechSynthesis.speak(utterance);
    }
  } catch {
    // Voice guidance is best-effort; never crash navigation
  }
}

export function resetSpeechHistory(): void {
  lastSpokenKey = '';
  lastSpokenAt = 0;
}
