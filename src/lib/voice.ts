// Quiet female voice prompt helper using the free browser Web Speech API.
// Strictly used only for "Start navigation" and "Arrived" so she doesn't talk too much.

const FEMALE_VOICE_HINTS = [
  'female',
  'samantha',
  'karen',
  'moira',
  'tessa',
  'fiona',
  'victoria',
  'allison',
  'ava',
  'susan',
  'zira',
  'hazel',
  'sonia',
  'aria',
  'jenny',
  'libby',
  'kate',
  'serena',
  'martha',
  'nicky',
  'veena',
  'google uk english female',
  'google us english',
];

function pickFemaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  const pool = english.length ? english : voices;

  for (const hint of FEMALE_VOICE_HINTS) {
    const match = pool.find((v) => v.name.toLowerCase().includes(hint));
    if (match) return match;
  }

  return pool[0] || voices[0] || null;
}

export function speakLadyCue(phrase: 'Start navigation' | 'Arrived'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    const emit = () => {
      const voices = synth.getVoices();
      const chosen = pickFemaleVoice(voices);
      const utterance = new SpeechSynthesisUtterance(phrase);
      if (chosen) {
        utterance.voice = chosen;
        utterance.lang = chosen.lang || 'en-US';
      } else {
        utterance.lang = 'en-US';
      }
      utterance.rate = 0.96;
      utterance.pitch = 1.08;
      utterance.volume = 1;
      synth.cancel();
      synth.speak(utterance);
    };

    if (synth.getVoices().length > 0) {
      emit();
    } else {
      const handleVoices = () => {
        synth.removeEventListener('voiceschanged', handleVoices);
        emit();
      };
      synth.addEventListener('voiceschanged', handleVoices);
      // Fallback in case voiceschanged doesn't fire on this browser
      setTimeout(() => {
        synth.removeEventListener('voiceschanged', handleVoices);
        if (!synth.speaking) {
          emit();
        }
      }, 350);
    }
  } catch {
    // Non-fatal if speech synthesis is blocked or unavailable
  }
}

export function stopLadyVoice(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {}
}
