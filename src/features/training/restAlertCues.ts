export type RestAlertCue = {
  id: string;
  thresholdSec: number;
  phrase: string;
  kind: "milestone" | "countdown";
};

export const restAlertCues: RestAlertCue[] = [
  { id: "voice-120", thresholdSec: 120, phrase: "2 minutes remaining", kind: "milestone" },
  { id: "voice-60", thresholdSec: 60, phrase: "1 minute remaining", kind: "milestone" },
  { id: "voice-30", thresholdSec: 30, phrase: "30 seconds remaining", kind: "milestone" },
  { id: "voice-10", thresholdSec: 10, phrase: "10 seconds remaining", kind: "milestone" },
  { id: "countdown-3", thresholdSec: 3, phrase: "3", kind: "countdown" },
  { id: "countdown-2", thresholdSec: 2, phrase: "2", kind: "countdown" },
  { id: "countdown-1", thresholdSec: 1, phrase: "1", kind: "countdown" }
];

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
