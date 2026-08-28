export type RestAlertCue = {
  id: string;
  thresholdSec: number;
  phrase: string;
  kind: "milestone" | "countdown";
};

export type RestAlertSoundCue = {
  id: "uplifter" | "riser" | "completion-drum";
  path: string;
  durationSec: number;
  timing: "end-at-zero" | "start-at-zero";
  volumeScale?: number;
};

export const restAlertCues: RestAlertCue[] = [
  { id: "voice-120", thresholdSec: 120, phrase: "2 minutes remaining", kind: "milestone" },
  { id: "voice-60", thresholdSec: 60, phrase: "1 minute remaining", kind: "milestone" },
  { id: "voice-30", thresholdSec: 30, phrase: "30 seconds remaining", kind: "milestone" },
  { id: "voice-10", thresholdSec: 10, phrase: "10 seconds remaining", kind: "milestone" },
  { id: "countdown-3", thresholdSec: 3, phrase: "3", kind: "countdown" },
  { id: "countdown-2", thresholdSec: 2, phrase: "2", kind: "countdown" },
  { id: "countdown-1", thresholdSec: 1, phrase: "1", kind: "countdown" },
  { id: "countdown-go", thresholdSec: 0, phrase: "Go", kind: "countdown" }
];

export const restAlertSoundCues: RestAlertSoundCue[] = [
  {
    id: "uplifter",
    path: "/training/audio/uplifter.wav",
    durationSec: 9.6,
    timing: "end-at-zero",
    volumeScale: 0.7
  },
  {
    id: "riser",
    path: "/training/audio/cinematic-riser.wav",
    durationSec: 1.714271,
    timing: "end-at-zero"
  },
  {
    id: "completion-drum",
    path: "/training/audio/completion-drum.wav",
    durationSec: 2.541458,
    timing: "start-at-zero"
  }
];

export function getRestAlertSoundTiming(cue: RestAlertSoundCue, remainingSec: number) {
  if (cue.timing === "start-at-zero") {
    return { delaySec: Math.max(0, remainingSec), offsetSec: 0 };
  }

  return {
    delaySec: Math.max(0, remainingSec - cue.durationSec),
    offsetSec: Math.max(0, cue.durationSec - remainingSec)
  };
}

export function getInitialRestAlertCue(durationSec: number) {
  return restAlertCues.find((cue) => cue.kind === "milestone" && cue.thresholdSec === Math.round(durationSec));
}

export function getCrossedRestAlertCue(
  previousRemainingSec: number,
  currentRemainingSec: number,
  durationSec: number,
  playedCueIds: ReadonlySet<string>
) {
  const crossed = restAlertCues.filter((cue) => (
    durationSec >= cue.thresholdSec
    && previousRemainingSec > cue.thresholdSec
    && currentRemainingSec <= cue.thresholdSec
    && !playedCueIds.has(cue.id)
  ));

  // If the browser delayed a timer tick, announce only the most current cue.
  return crossed.at(-1);
}
