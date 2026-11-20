"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { estimateRemainingWorkout } from "@/features/training/workoutPace";
import type { WorkoutSession } from "@/features/training/types";

function formatElapsed(totalSec: number) {
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return `${hours ? `${hours}:${String(minutes).padStart(2, "0")}` : minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Running workout time, time left at the current pace, and the estimated finish clock time. */
export function WorkoutClock({ workout, startedAt, warmupDone, restRemainingSec = 0 }: { workout: Pick<WorkoutSession, "sessionType" | "exercises">; startedAt: string; warmupDone: boolean; restRemainingSec?: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);
  if (now === null) return null;
  const elapsedSec = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const { remainingSec, remainingSets } = estimateRemainingWorkout(workout, { elapsedSec, warmupDone, restRemainingSec });
  const finish = new Date(now + remainingSec * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return <p className="training-workout-clock" data-testid="workout-clock">
    <Timer size={14} aria-hidden="true" />
    <span aria-label={`Workout time ${formatElapsed(elapsedSec)}`}><strong>{formatElapsed(elapsedSec)}</strong></span>
    {remainingSets > 0 ? <span>~{Math.max(1, Math.round(remainingSec / 60))} min left · done ≈ {finish}</span> : <span>All planned sets done</span>}
  </p>;
}
