const CLICK_SOUND_KEY = 'casually_click_sound_enabled';
const BELL_SOUND_KEY = 'casually_bell_sound_enabled';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxCtor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AudioCtxCtor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {
      // Browser may block resume until next gesture
    });
  }
  return audioCtx;
}

export function unlockAudioContext(): void {
  getAudioContext();
}

export function isClickSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(CLICK_SOUND_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setClickSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLICK_SOUND_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function isBellSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(BELL_SOUND_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setBellSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BELL_SOUND_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function playClickSound(force = false): void {
  if (!force && !isClickSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.045);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.06);
  } catch {
    // Ignore synthesis failures
  }
}

function scheduleBellChime(
  ctx: AudioContext,
  startTime: number,
  baseFreq: number,
  peakGain: number,
  duration: number
): void {
  const harmonics = [
    { ratio: 1, weight: 1 },
    { ratio: 2, weight: 0.42 },
    { ratio: 2.756, weight: 0.22 },
  ];

  harmonics.forEach(({ ratio, weight }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * ratio, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain * weight, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration / (ratio > 1 ? 1.4 : 1));

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.04);
  });
}

export function playBellSound(force = false): void {
  if (!force && !isBellSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;

  try {
    const now = ctx.currentTime;
    // Double ring chime for a crisp notification bell feel
    scheduleBellChime(ctx, now, 1174.66, 0.11, 0.42); // D6
    scheduleBellChime(ctx, now + 0.19, 1567.98, 0.1, 0.56); // G6
  } catch {
    // Ignore synthesis failures
  }
}
