"use client";

/** A short, soft two-tone "ding" (and a tiny buzz where supported). Best effort: browsers may block audio. */
export function playDoneChime() {
  try {
    navigator.vibrate?.([18, 40, 28]);
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const context = new AudioCtor();
    const start = context.currentTime + 0.02;
    [[1318.5, 0], [1975.5, 0.11]].forEach(([frequency, offset]) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.14, start + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.9);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.95);
    });
    window.setTimeout(() => void context.close(), 1400);
  } catch {
    // Sound is decoration only.
  }
}

