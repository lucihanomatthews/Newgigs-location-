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

function schedule3DBellStrike(
  ctx: AudioContext,
  destination: AudioNode,
  startTime: number,
  baseFreq: number,
  peakGain: number,
  duration: number
): void {
  // Authentic bronze/crystal bell partials + subtle metallic striker transient
  const partials = [
    { ratio: 1, weight: 1, decayScale: 1 },
    { ratio: 1.183, weight: 0.28, decayScale: 1.15 },
    { ratio: 1.506, weight: 0.34, decayScale: 1.2 },
    { ratio: 2, weight: 0.48, decayScale: 1.35 },
    { ratio: 2.756, weight: 0.22, decayScale: 1.6 },
    { ratio: 4.07, weight: 0.1, decayScale: 2.1 },
  ];

  partials.forEach(({ ratio, weight, decayScale }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = ratio > 2.5 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq * ratio, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain * weight, startTime + 0.007);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      startTime + Math.max(0.18, duration / decayScale)
    );

    osc.connect(gain);
    gain.connect(destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.06);
  });
}

function render3DBellChime(ctx: AudioContext): void {
  const now = ctx.currentTime;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.85, now);
  master.connect(ctx.destination);

  // Spatial 3D HRTF panner sweeping smoothly across front field
  const panner = ctx.createPanner();
  panner.panningModel = 'HRTF';
  panner.distanceModel = 'inverse';
  panner.refDistance = 1;
  panner.maxDistance = 10;
  panner.rolloffFactor = 1;
  if (panner.positionX && panner.positionY && panner.positionZ) {
    panner.positionX.setValueAtTime(-0.75, now);
    panner.positionX.linearRampToValueAtTime(0.55, now + 0.55);
    panner.positionY.setValueAtTime(0.3, now);
    panner.positionZ.setValueAtTime(-0.9, now);
    panner.positionZ.linearRampToValueAtTime(-0.35, now + 0.55);
  }
  panner.connect(master);

  // Left & right stereo room reflections for true 3D acoustic depth
  const warmFilter = ctx.createBiquadFilter();
  warmFilter.type = 'lowpass';
  warmFilter.frequency.setValueAtTime(2600, now);

  const delayL = ctx.createDelay(0.5);
  delayL.delayTime.setValueAtTime(0.052, now);
  const delayR = ctx.createDelay(0.5);
  delayR.delayTime.setValueAtTime(0.086, now);

  const wetGainL = ctx.createGain();
  wetGainL.gain.setValueAtTime(0.28, now);
  const wetGainR = ctx.createGain();
  wetGainR.gain.setValueAtTime(0.24, now);

  if (typeof ctx.createStereoPanner === 'function') {
    const panL = ctx.createStereoPanner();
    panL.pan.setValueAtTime(-0.82, now);
    const panR = ctx.createStereoPanner();
    panR.pan.setValueAtTime(0.82, now);

    panner.connect(warmFilter);
    warmFilter.connect(delayL);
    warmFilter.connect(delayR);
    delayL.connect(wetGainL).connect(panL).connect(master);
    delayR.connect(wetGainR).connect(panR).connect(master);
  } else {
    panner.connect(warmFilter);
    warmFilter.connect(delayL).connect(wetGainL).connect(master);
    warmFilter.connect(delayR).connect(wetGainR).connect(master);
  }

  // Polished 3-note ascending executive bell chord (D6 -> A6 -> D7 shimmer)
  schedule3DBellStrike(ctx, panner, now, 1174.66, 0.12, 0.55);
  schedule3DBellStrike(ctx, panner, now + 0.15, 1760.0, 0.1, 0.65);
  schedule3DBellStrike(ctx, panner, now + 0.31, 2349.32, 0.08, 0.85);
}

export function play3DBellSound(force = false): void {
  if (!force && !isBellSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'running') {
      render3DBellChime(ctx);
      return;
    }
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            render3DBellChime(ctx);
          }
        })
        .catch(() => {
          // Ignore autoplay restriction before user interaction
        });
    }
  } catch {
    // Ignore synthesis failures
  }
}
