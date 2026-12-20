// Zero-dependency Web Audio API tactile UI sound synthesizer (no external MP3s)

const SOUND_PREF_KEY = 'wb_sound_enabled_v1';

let audioCtx: AudioContext | null = null;
let cachedEnabled: boolean | null = null;

export function isSoundEnabled(): boolean {
  if (cachedEnabled !== null) return cachedEnabled;
  try {
    const raw = localStorage.getItem(SOUND_PREF_KEY);
    cachedEnabled = raw === null ? true : raw === 'true';
  } catch {
    cachedEnabled = true;
  }
  return cachedEnabled;
}

export function setSoundEnabled(enabled: boolean): void {
  cachedEnabled = enabled;
  try {
    localStorage.setItem(SOUND_PREF_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
  if (enabled) {
    unlockAudioContext();
    playTapSound();
  }
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudioContext(): void {
  const ctx = getContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

/**
 * Apple iOS-style Tactile Tap / Click: ultra-crisp, subtle 14ms damped harmonic pop
 */
export function playTapSound(): void {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.015);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(1.1, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.022);
  } catch {
    // ignore audio errors
  }
}

/**
 * Camera Shutter Snap: crisp mechanical shutter burst
 */
export function playShutterSound(): void {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const sampleCount = Math.floor(ctx.sampleRate * 0.065);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.exp(-i / (sampleCount * 0.25));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    // Subtle mechanical click layer
    const osc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.035);
    clickGain.gain.setValueAtTime(0.08, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    osc.connect(clickGain);
    clickGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  } catch {
    // ignore audio errors
  }
}

/**
 * Success Chime: warm two-note harmonic (C5 -> E5)
 */
export function playSuccessChime(): void {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0, dur: 0.14 },
      { freq: 659.25, start: 0.085, dur: 0.2 },
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.095, now + n.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.01);
    }
  } catch {
    // ignore audio errors
  }
}

/**
 * Alert Tone: soft low pulse for password prompts & delete confirmations
 */
export function playAlertTone(): void {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  } catch {
    // ignore audio errors
  }
}

/**
 * Crisp "Keek" confirmation chirp played the instant Green live face-match succeeds
 */
export function playKeekSound(): void {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1850, now);
    osc.frequency.exponentialRampToValueAtTime(2480, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  } catch {
    // ignore audio errors
  }
}

/**
 * Optional voice announcement for Auto Face-Scan Kiosk confirmations
 */
export function speakAttendanceConfirmation(text: string): void {
  if (!isSoundEnabled() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.pitch = 1.05;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech errors
  }
}

/**
 * Attaches a single delegated listener that unlocks AudioContext on first gesture
 * and plays the crisp soft tap on every interactive button/control unless opted out.
 */
export function installGlobalTapSoundListener(): () => void {
  const handlePointerDown = () => {
    unlockAudioContext();
  };

  const handleClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const interactive = target.closest(
      'button, [role="button"], input[type="checkbox"], select'
    ) as HTMLElement | null;
    if (!interactive) return;
    if (interactive.hasAttribute('disabled')) return;
    const customMode = interactive.getAttribute('data-sound');
    if (customMode === 'none' || customMode === 'custom') return;
    playTapSound();
  };

  window.addEventListener('pointerdown', handlePointerDown, { passive: true });
  window.addEventListener('click', handleClick, { capture: true });

  return () => {
    window.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('click', handleClick, { capture: true });
  };
}
