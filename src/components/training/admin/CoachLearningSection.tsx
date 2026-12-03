"use client";

import type { AdminOverview } from "@/features/training/adminConsole";
import { exerciseById } from "@/features/training/seed";
import { RATING_LABELS, type SetRating } from "@/features/training/aimRating";

/**
 * Coach learning (2026-12-03): per account, how the coach's suggested steps have landed, judged against what each set
 * aimed for. "Step size" is the learned multiplier on progression (×1 = the rules were right, above = they were too
 * careful, below = jumps were too big). Flags show where the rules miss so they can be tuned.
 */
const FOCUS_LABELS: Record<string, string> = { strength: "Max strength", hypertrophy: "Muscle building", endurance: "Endurance", prehab: "Prehab", recovery: "Recovery", explosive: "Explosive", other: "Other" };

function flagLabel(flag: "jumpsTooBig" | "tooCareful") {
  return flag === "jumpsTooBig" ? "Jumps too big" : "Coach too careful";
}

function trend(current: number, previous: number | null) {
  if (previous === null || Math.abs(current - previous) < 0.05) return "";
  return current > previous ? ` (up from ×${previous})` : ` (down from ×${previous})`;
}

export function CoachLearningSection({ overview, onOpenUser }: { overview: AdminOverview; onOpenUser: (id: string) => void }) {
  const rows = overview.users.filter((user) => user.coachLearning && (user.coachLearning.events30d.under + user.coachLearning.events30d.over + user.coachLearning.events30d.onTarget > 0 || user.coachLearning.lifts.length > 0));
  const flagged = rows.filter((user) => user.coachLearning?.flag || user.coachLearning?.lifts.length);
  return (
    <div className="admin-stack" data-testid="admin-coach-learning">
      <section className="admin-card">
        <h3>Coach learning</h3>
        <p className="admin-muted">How suggested weights landed, judged against what each set aimed for. Step size ×1 means the rules were right; above means users found suggestions too light, below means jumps were too big. It is the account-wide part: each lift adds its own on top, so a lift someone keeps raising gets the biggest steps.</p>
        {flagged.length ? <p className="admin-message" role="status">{flagged.length} {flagged.length === 1 ? "account needs" : "accounts need"} a look: the rules miss for them.</p> : null}
        {rows.length ? (
          <table className="admin-table">
            <thead><tr><th>Account</th><th>Step size</th><th>Last 30 days</th><th>Where the rules miss</th><th>Ratings, last 30 days</th><th /></tr></thead>
            <tbody>{rows.map((user) => {
              const learning = user.coachLearning!;
              return (
                <tr key={user.id} data-testid="coach-learning-row">
                  <td><strong>{user.name || user.email}</strong>{user.name ? <small>{user.email}</small> : null}</td>
                  <td>×{learning.globalRate}{trend(learning.globalRate, learning.previousRate)}{learning.flag ? <small className="admin-flag">{flagLabel(learning.flag)}</small> : null}</td>
                  <td>{learning.events30d.under} too light · {learning.events30d.over} too heavy · {learning.events30d.onTarget} on target</td>
                  <td>{learning.lifts.length ? learning.lifts.slice(0, 4).map((lift) => (
                    <small key={lift.exerciseId}>{exerciseById.get(lift.exerciseId)?.name ?? lift.exerciseId}: {lift.flag === "jumpsTooBig" ? "jump too big" : "too light"} ×{lift.count}</small>
                  )) : <span className="admin-muted">Nothing repeated</span>}</td>
                  <td>{Object.entries(learning.ratingSpread30d).map(([focus, counts]) => (
                    <small key={focus}>{FOCUS_LABELS[focus] ?? focus}: {counts!.map((count, index) => count ? `${count} ${RATING_LABELS[(index + 1) as SetRating]}` : null).filter(Boolean).join(", ")}</small>
                  ))}</td>
                  <td><button type="button" className="admin-button" onClick={() => onOpenUser(user.id)}>Open</button></td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : <p className="admin-muted">No rated sets with a suggestion yet.</p>}
      </section>
    </div>
  );
}
