"use client";

import { useMemo, useState } from "react";
import { BedDouble, Check, CheckCircle2, CircleOff, Droplets, Dumbbell, Footprints, Gift, House, Plus, ShieldCheck, Sparkles, Smartphone, Trash2, Trophy, WineOff } from "lucide-react";
import { HABIT_CATALOG, REWARD_CATALOG, addCatalogReward, completionIdForQuest, getMomentumStreak, getMomentumTotals, isHabitQuest, momentumLevels, momentumPointPresets, removeMomentumQuest, removeMomentumReward, setHabitEnabled } from "@/features/training/gamification";
import { localDateKey } from "@/features/training/readinessFreshness";
import type { GamificationState, MomentumQuest, MomentumQuestCategory, MomentumQuestRepeat, MomentumQuestSize } from "@/features/training/types";

function questComplete(state: GamificationState, quest: MomentumQuest, now: Date) {
  return state.completions.some((item) => item.id === completionIdForQuest(quest, now));
}

function habitIcon(quest: Pick<MomentumQuest, "systemKey">) {
  if (quest.systemKey === "lowMobile") return Smartphone;
  if (quest.systemKey === "noCandy") return CircleOff;
  if (quest.systemKey === "steps") return Footprints;
  if (quest.systemKey === "sleep") return BedDouble;
  if (quest.systemKey === "water") return Droplets;
  if (quest.systemKey === "noAlcohol") return WineOff;
  return ShieldCheck;
}

export function MomentumTodayPanel({ state, now, onToggle }: { state: GamificationState; now: Date; onToggle: (questId: string) => void }) {
  const totals = getMomentumTotals(state);
  const habits = state.quests.filter((quest) => quest.enabled && isHabitQuest(quest));
  const nextQuest = state.quests.find((quest) => quest.enabled && !quest.systemKey && !questComplete(state, quest, now));
  const rewardProgress = totals.nextReward ? Math.min(100, (totals.points / totals.nextReward.cost) * 100) : 100;

  return (
    <section className="training-panel momentum-today" aria-label="Today's Momentum">
      <div className="momentum-today__heading">
        <div>
          <span className="training-label">Today&apos;s Momentum</span>
          <h2>{totals.points} points</h2>
          <p>{totals.level.name} · {totals.nextReward ? `${Math.max(0, totals.nextReward.cost - totals.points)} to ${totals.nextReward.title}` : "Choose your next reward"}</p>
        </div>
        <div className="momentum-level-mark" aria-label={`${totals.lifetimeXp} lifetime XP`}><Sparkles size={20} /><strong>{totals.lifetimeXp}</strong><small>XP</small></div>
      </div>
      <div className="momentum-progress" aria-label={`${Math.round(rewardProgress)} percent to next reward`}><i style={{ width: `${rewardProgress}%` }} /></div>
      {habits.length === 0 ? <p className="training-muted-copy momentum-habits__empty">Want daily habits too? Pick them in Momentum.</p> : null}
      <div className="momentum-habits">
        {habits.map((quest) => {
          const Icon = habitIcon(quest);
          const complete = questComplete(state, quest, now);
          return (
            <button key={quest.id} type="button" className={complete ? "is-complete" : ""} aria-pressed={complete} onClick={() => onToggle(quest.id)}>
              {complete ? <Check size={17} /> : <Icon size={17} />}
              <span>{quest.title}{quest.systemKey === "lowMobile" && quest.targetMinutes ? <small>Under {Math.round(quest.targetMinutes / 60 * 10) / 10}h</small> : null}</span>
              <strong>+{quest.points}</strong>
            </button>
          );
        })}
      </div>
      {nextQuest ? (
        <button type="button" className="momentum-next-quest" onClick={() => onToggle(nextQuest.id)}>
          <span><House size={17} /><strong>{nextQuest.title}</strong></span>
          <em>+{nextQuest.points}</em>
        </button>
      ) : null}
    </section>
  );
}

export function MomentumRewardsView({
  state,
  now,
  onToggle,
  onAddQuest,
  onAddReward,
  onRedeem,
  onUpdateState
}: {
  state: GamificationState;
  now: Date;
  onToggle: (questId: string) => void;
  onAddQuest: (input: { title: string; category: MomentumQuestCategory; repeat: MomentumQuestRepeat; size: MomentumQuestSize }) => void;
  onAddReward: (input: { title: string; cost: number; repeatable: boolean }) => void;
  onRedeem: (rewardId: string) => void;
  onUpdateState: (state: GamificationState) => void;
}) {
  const totals = getMomentumTotals(state);
  const streak = getMomentumStreak(state, now);
  const [questTitle, setQuestTitle] = useState("");
  const [questSize, setQuestSize] = useState<MomentumQuestSize>("standard");
  const [questRepeat, setQuestRepeat] = useState<MomentumQuestRepeat>("once");
  const [rewardTitle, setRewardTitle] = useState("");
  const [rewardCost, setRewardCost] = useState(150);
  const [rewardRepeatable, setRewardRepeatable] = useState(true);
  const customQuests = state.quests.filter((quest) => !quest.systemKey && quest.enabled && !isHabitQuest(quest));
  const rewardIdeas = REWARD_CATALOG.filter((idea) => !state.rewards.some((reward) => reward.id === idea.id && reward.enabled));
  const recent = useMemo(() => [...state.completions].sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 12), [state.completions]);
  const questById = new Map(state.quests.map((quest) => [quest.id, quest]));
  const levelProgress = totals.nextLevel
    ? Math.min(100, ((totals.lifetimeXp - totals.level.xp) / (totals.nextLevel.xp - totals.level.xp)) * 100)
    : 100;

  return (
    <section className="momentum-rewards" data-testid="momentum-rewards">
      <div className="momentum-hero">
        <div>
          <span className="training-label">Momentum level</span>
          <h2>{totals.level.name}</h2>
          <p>{totals.lifetimeXp} XP · {totals.points} spendable points · {streak.streak} day streak{streak.graceUsed ? " · grace protected" : ""}</p>
        </div>
        <Trophy size={30} />
        <div className="momentum-progress"><i style={{ width: `${levelProgress}%` }} /></div>
        <div className="momentum-level-list">
          {momentumLevels.map((level) => <span key={level.name} className={totals.lifetimeXp >= level.xp ? "is-earned" : ""}>{level.name}<small>{level.xp}</small></span>)}
        </div>
      </div>

      <section className="training-panel momentum-reward-vault">
        <div className="training-section-heading"><div><span className="training-label">Reward vault</span><h2>Make the points real</h2></div></div>
        <div className="momentum-reward-list">
          {state.rewards.filter((reward) => reward.enabled).map((reward) => (
            <article key={reward.id}>
              <Gift size={20} />
              <div><strong>{reward.title}</strong><small>{reward.repeatable ? "Repeatable" : "One-time"}</small></div>
              <button type="button" disabled={totals.points < reward.cost} onClick={() => onRedeem(reward.id)}>{reward.cost} pts</button>
              <RemoveButton label={`Remove reward ${reward.title}`} onConfirm={() => onUpdateState(removeMomentumReward(state, reward.id))} />
            </article>
          ))}
        </div>
        {state.rewards.every((reward) => !reward.enabled) ? <p className="training-muted-copy">No rewards yet. Pick an idea below or add your own.</p> : null}
        {rewardIdeas.length ? (
          <div className="momentum-ideas" aria-label="Reward ideas">
            {rewardIdeas.map((reward) => (
              <button key={reward.id} type="button" onClick={() => onUpdateState(addCatalogReward(state, reward.id, now))}><Plus size={15} /> {reward.title} · {reward.cost} pts</button>
            ))}
          </div>
        ) : null}
        <details className="training-inner-disclosure">
          <summary><span>Add reward</span><small>Choose something worth earning</small></summary>
          <form className="momentum-form" onSubmit={(event) => { event.preventDefault(); if (!rewardTitle.trim()) return; onAddReward({ title: rewardTitle, cost: rewardCost, repeatable: rewardRepeatable }); setRewardTitle(""); }}>
            <label><small>Reward</small><input value={rewardTitle} onChange={(event) => setRewardTitle(event.target.value)} placeholder="Something I want" maxLength={80} /></label>
            <label><small>Cost</small><input type="number" min="1" max="10000" value={rewardCost} onChange={(event) => setRewardCost(Math.max(1, Number(event.target.value) || 1))} /></label>
            <label className="momentum-check"><input type="checkbox" checked={rewardRepeatable} onChange={(event) => setRewardRepeatable(event.target.checked)} /> Repeatable</label>
            <button type="submit" className="training-primary-button"><Plus size={17} /> Add reward</button>
          </form>
        </details>
      </section>

      <section className="training-panel momentum-habit-picker" data-testid="momentum-habit-picker">
        <div className="training-section-heading"><div><span className="training-label">Daily habits</span><h2>Pick your own</h2><p>Optional. Tick the ones you want to earn points for each day; switch them off any time.</p></div></div>
        <HabitPicker state={state} now={now} onChange={onUpdateState} />
      </section>

      <section className="training-panel momentum-quest-board">
        <div className="training-section-heading"><div><span className="training-label">Quest board</span><h2>Useful wins</h2><p>Training leads. Life admin still counts.</p></div></div>
        <div className="momentum-quest-list">
          {customQuests.length === 0 ? <p className="training-muted-copy">Add dishes, laundry, a walk, or the thing you have been avoiding.</p> : null}
          {customQuests.map((quest) => {
            const complete = questComplete(state, quest, now);
            return (
              <div key={quest.id} className="momentum-quest-row">
                <button type="button" className={complete ? "is-complete" : ""} onClick={() => onToggle(quest.id)}><span>{complete ? <CheckCircle2 size={18} /> : <Dumbbell size={18} />}<strong>{quest.title}</strong><small>{quest.repeat}</small></span><em>+{quest.points}</em></button>
                <RemoveButton label={`Remove quest ${quest.title}`} onConfirm={() => onUpdateState(removeMomentumQuest(state, quest.id))} />
              </div>
            );
          })}
        </div>
        <details className="training-inner-disclosure">
          <summary><span>Add quest</span><small>One-off or recurring</small></summary>
          <form className="momentum-form" onSubmit={(event) => { event.preventDefault(); if (!questTitle.trim()) return; onAddQuest({ title: questTitle, category: "home", repeat: questRepeat, size: questSize }); setQuestTitle(""); }}>
            <label><small>Quest</small><input value={questTitle} onChange={(event) => setQuestTitle(event.target.value)} placeholder="Do the dishes" maxLength={80} /></label>
            <label><small>Repeat</small><select value={questRepeat} onChange={(event) => setQuestRepeat(event.target.value as MomentumQuestRepeat)}><option value="once">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
            <label><small>Size</small><select value={questSize} onChange={(event) => setQuestSize(event.target.value as MomentumQuestSize)}>{Object.entries(momentumPointPresets).map(([size, points]) => <option key={size} value={size}>{size} · {points} pts</option>)}</select></label>
            <button type="submit" className="training-primary-button"><Plus size={17} /> Add quest</button>
          </form>
        </details>
      </section>

      <section className="training-panel momentum-history">
        <div className="training-section-heading"><div><span className="training-label">Recent wins</span><h2>{localDateKey(now)}</h2></div></div>
        {recent.map((completion) => <p key={completion.id}><CheckCircle2 size={16} /><span>{completion.bonus ? "Comeback bonus" : questById.get(completion.questId)?.title ?? "Completed quest"}</span><strong>+{completion.pointsAwarded}</strong></p>)}
      </section>

      <section className="training-panel momentum-settings" aria-label="Momentum settings" data-testid="momentum-settings">
        <span className="training-label">Settings</span>
        <label className="training-device-toggle training-switch-row">
          <span>Show Momentum on Today<small>Points, habits and a small celebration when you earn something</small></span>
          <input type="checkbox" role="switch" checked={!state.preferences.momentumOff} onChange={(event) => onUpdateState({ ...state, preferences: { ...state.preferences, momentumOff: !event.target.checked } })} />
        </label>
        <label className="training-device-toggle training-switch-row">
          <span>Celebration sound<small>A short chime when points land</small></span>
          <input type="checkbox" role="switch" checked={state.preferences.celebrationSound} onChange={(event) => onUpdateState({ ...state, preferences: { ...state.preferences, celebrationSound: event.target.checked } })} />
        </label>
      </section>
    </section>
  );
}

/** Habit checklist from the catalog: none ticked for a new account (user decision 2026-11-19). */
export function HabitPicker({ state, now, onChange }: { state: GamificationState; now: Date; onChange: (state: GamificationState) => void }) {
  return (
    <div className="momentum-habit-list">
      {HABIT_CATALOG.map((habit) => {
        const on = state.quests.some((quest) => (quest.systemKey === habit.systemKey || quest.id === habit.id) && quest.enabled);
        const Icon = habitIcon(habit);
        return (
          <label key={habit.systemKey} className={on ? "is-on" : ""}>
            <input type="checkbox" checked={on} onChange={(event) => onChange(setHabitEnabled(state, habit.systemKey, event.target.checked, now))} />
            <Icon size={18} aria-hidden="true" />
            <span><strong>{habit.title}</strong><small>{habit.detail}</small></span>
            <em>+{habit.points}</em>
          </label>
        );
      })}
    </div>
  );
}

/** A small remove button that asks once before removing. */
function RemoveButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <span className="momentum-remove-confirm">
        <button type="button" className="training-ghost-button" onClick={() => setAsking(false)}>Keep</button>
        <button type="button" className="training-danger-button" onClick={() => { setAsking(false); onConfirm(); }}>Remove</button>
      </span>
    );
  }
  return <button type="button" className="momentum-remove" aria-label={label} onClick={() => setAsking(true)}><Trash2 size={16} /></button>;
}

export function MomentumCelebration({ points, title, milestone, onDismiss }: { points: number; title: string; milestone?: string; onDismiss: () => void }) {
  return (
    <button type="button" className={`momentum-celebration ${milestone ? "is-milestone" : ""}`} onClick={onDismiss} aria-label="Dismiss celebration">
      <span className="momentum-burst" aria-hidden="true">{Array.from({ length: 16 }, (_, index) => <i key={index} style={{ "--particle": index } as React.CSSProperties} />)}</span>
      <Sparkles size={milestone ? 44 : 30} />
      <strong>{milestone ?? `+${points} points`}</strong>
      <small>{title}</small>
    </button>
  );
}
