import { localDateKey } from "./readinessFreshness";
import type { GamificationState, MomentumCompletion, MomentumQuest, MomentumQuestSize, MomentumReward } from "./types";

export const momentumPointPresets: Record<MomentumQuestSize, number> = {
  tiny: 5,
  standard: 10,
  big: 20,
  challenge: 30
};

export const momentumLevels = [
  { name: "Spark", xp: 0 },
  { name: "Drive", xp: 250 },
  { name: "Momentum", xp: 600 },
  { name: "Peak", xp: 1200 },
  { name: "Mastery", xp: 2000 }
] as const;

function stableId(prefix: string, value: string) {
  return `${prefix}-${value.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

export function createDefaultGamificationState(now = new Date()): GamificationState {
  const createdAt = now.toISOString();
  const quests: MomentumQuest[] = [
    { id: "momentum-check-in", title: "Daily check-in", category: "training", repeat: "daily", points: 5, enabled: true, systemKey: "checkIn", createdAt },
    { id: "momentum-workout", title: "Complete today's workout", category: "training", repeat: "daily", points: 40, enabled: true, systemKey: "workout", createdAt },
    { id: "momentum-workout-log", title: "Log the full session honestly", category: "training", repeat: "daily", points: 10, enabled: true, systemKey: "workoutLog", createdAt },
    { id: "momentum-cardio", title: "Cardio or morning walk", category: "cardio", repeat: "daily", points: 15, enabled: true, systemKey: "cardio", createdAt },
    { id: "momentum-recovery", title: "Recovery or mobility", category: "recovery", repeat: "daily", points: 10, enabled: true, systemKey: "recovery", createdAt },
    { id: "momentum-low-mobile", title: "Low mobile use", category: "habit", repeat: "daily", points: 15, enabled: true, systemKey: "lowMobile", targetMinutes: 120, createdAt },
    { id: "momentum-no-candy", title: "No candy", category: "habit", repeat: "daily", points: 10, enabled: true, systemKey: "noCandy", createdAt },
    { id: "momentum-no-porn", title: "No porn", category: "habit", repeat: "daily", points: 15, enabled: true, systemKey: "noPorn", createdAt }
  ];
  const rewards: MomentumReward[] = [
    { id: "reward-gaming-night", title: "Gaming night, guilt-free", cost: 150, repeatable: true, enabled: true, createdAt },
    { id: "reward-luxury-meal", title: "Luxury meal", cost: 300, repeatable: true, enabled: true, createdAt },
    { id: "reward-wanted-item", title: "Buy something I've wanted", cost: 600, repeatable: false, enabled: true, createdAt }
  ];

  return {
    id: "gamification",
    activatedAt: createdAt,
    quests,
    completions: [],
    rewards,
    redemptions: [],
    preferences: { celebrationSound: false }
  };
}

export function normalizeGamificationState(value: Partial<GamificationState> | undefined, now = new Date()): GamificationState {
  const defaults = createDefaultGamificationState(now);
  if (!value) {
    return defaults;
  }

  const questById = new Map(defaults.quests.map((quest) => [quest.id, quest]));
  for (const quest of Array.isArray(value.quests) ? value.quests : []) {
    if (quest && typeof quest.id === "string" && typeof quest.title === "string" && typeof quest.points === "number") {
      questById.set(quest.id, { ...quest, points: Math.max(0, Math.round(quest.points)) });
    }
  }

  const rewardById = new Map(defaults.rewards.map((reward) => [reward.id, reward]));
  for (const reward of Array.isArray(value.rewards) ? value.rewards : []) {
    if (reward && typeof reward.id === "string" && typeof reward.title === "string" && typeof reward.cost === "number") {
      rewardById.set(reward.id, { ...reward, cost: Math.max(1, Math.round(reward.cost)) });
    }
  }

  return {
    id: "gamification",
    activatedAt: typeof value.activatedAt === "string" ? value.activatedAt : defaults.activatedAt,
    quests: Array.from(questById.values()),
    completions: Array.isArray(value.completions) ? value.completions.filter((item) => item && typeof item.id === "string" && typeof item.pointsAwarded === "number") : [],
    rewards: Array.from(rewardById.values()),
    redemptions: Array.isArray(value.redemptions) ? value.redemptions.filter((item) => item && typeof item.id === "string" && typeof item.cost === "number") : [],
    preferences: {
      celebrationSound: value.preferences?.celebrationSound === true
    }
  };
}

function startOfWeekKey(date: Date) {
  const value = new Date(date);
  const day = value.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  value.setDate(value.getDate() + offset);
  return localDateKey(value);
}

function questPeriodKey(quest: MomentumQuest, date: Date) {
  if (quest.repeat === "once") return "once";
  if (quest.repeat === "weekly") return startOfWeekKey(date);
  return localDateKey(date);
}

export function completionIdForQuest(quest: MomentumQuest, date: Date) {
  return stableId("completion", `${quest.id}-${questPeriodKey(quest, date)}`);
}

function daysBetween(a: string, b: string) {
  const start = new Date(`${a}T12:00:00`).getTime();
  const end = new Date(`${b}T12:00:00`).getTime();
  return Math.round((end - start) / 86400000);
}

function addComebackBonus(state: GamificationState, date: Date) {
  const today = localDateKey(date);
  const completionDates = Array.from(new Set(state.completions.filter((item) => !item.bonus).map((item) => item.localDate))).sort();
  const latest = completionDates.at(-1);
  if (!latest || daysBetween(latest, today) < 2) return state;

  const recentComeback = state.completions
    .filter((item) => item.bonus === "comeback")
    .some((item) => Math.abs(daysBetween(item.localDate, today)) < 7);
  if (recentComeback) return state;

  const completion: MomentumCompletion = {
    id: stableId("completion", `comeback-${today}`),
    questId: "momentum-comeback",
    localDate: today,
    completedAt: date.toISOString(),
    pointsAwarded: 5,
    bonus: "comeback"
  };
  return { ...state, completions: [...state.completions, completion] };
}

export function completeMomentumQuest(state: GamificationState, questId: string, date = new Date(), sourceEntityId?: string) {
  const quest = state.quests.find((item) => item.id === questId && item.enabled);
  const activationDate = new Date(state.activatedAt);
  const isBeforeActivationDay = !Number.isNaN(activationDate.getTime()) && localDateKey(date) < localDateKey(activationDate);
  if (!quest || isBeforeActivationDay) {
    return { state, completion: undefined as MomentumCompletion | undefined, awarded: 0 };
  }

  const id = completionIdForQuest(quest, date);
  if (state.completions.some((item) => item.id === id || (sourceEntityId && item.sourceEntityId === sourceEntityId && item.questId === questId))) {
    return { state, completion: undefined as MomentumCompletion | undefined, awarded: 0 };
  }

  const withComeback = addComebackBonus(state, date);
  const completion: MomentumCompletion = {
    id,
    questId,
    localDate: localDateKey(date),
    completedAt: date.toISOString(),
    pointsAwarded: quest.points,
    sourceEntityId
  };
  return {
    state: { ...withComeback, completions: [...withComeback.completions, completion] },
    completion,
    awarded: quest.points + (withComeback.completions.length > state.completions.length ? 5 : 0)
  };
}

export function undoMomentumQuest(state: GamificationState, questId: string, date = new Date()) {
  const quest = state.quests.find((item) => item.id === questId);
  if (!quest) return state;
  const id = completionIdForQuest(quest, date);
  return { ...state, completions: state.completions.filter((item) => item.id !== id) };
}

export function addMomentumQuest(state: GamificationState, input: { title: string; category: MomentumQuest["category"]; repeat: MomentumQuest["repeat"]; size: MomentumQuestSize }, now = new Date()) {
  const id = stableId("quest", `${now.getTime()}-${input.title.toLowerCase()}`);
  const quest: MomentumQuest = {
    id,
    title: input.title.trim().slice(0, 80),
    category: input.category,
    repeat: input.repeat,
    points: momentumPointPresets[input.size],
    enabled: true,
    createdAt: now.toISOString()
  };
  return { ...state, quests: [...state.quests, quest] };
}

export function addMomentumReward(state: GamificationState, input: { title: string; cost: number; repeatable: boolean }, now = new Date()) {
  const id = stableId("reward", `${now.getTime()}-${input.title.toLowerCase()}`);
  const reward: MomentumReward = {
    id,
    title: input.title.trim().slice(0, 80),
    cost: Math.max(1, Math.round(input.cost)),
    repeatable: input.repeatable,
    enabled: true,
    createdAt: now.toISOString()
  };
  return { ...state, rewards: [...state.rewards, reward] };
}

export function getMomentumTotals(state: GamificationState) {
  const lifetimeXp = state.completions.reduce((total, item) => total + Math.max(0, item.pointsAwarded), 0);
  const spent = state.redemptions.reduce((total, item) => total + Math.max(0, item.cost), 0);
  const points = Math.max(0, lifetimeXp - spent);
  let levelIndex = 0;
  for (let index = 0; index < momentumLevels.length; index += 1) {
    if (lifetimeXp >= momentumLevels[index].xp) levelIndex = index;
  }
  const level = momentumLevels[Math.max(0, levelIndex)];
  const nextLevel = momentumLevels[levelIndex + 1];
  const nextReward = state.rewards.filter((reward) => reward.enabled).sort((a, b) => a.cost - b.cost).find((reward) => reward.cost > points)
    ?? state.rewards.filter((reward) => reward.enabled).sort((a, b) => a.cost - b.cost)[0];
  return { lifetimeXp, points, level, nextLevel, nextReward };
}

export function redeemMomentumReward(state: GamificationState, rewardId: string, now = new Date()) {
  const reward = state.rewards.find((item) => item.id === rewardId && item.enabled);
  const totals = getMomentumTotals(state);
  if (!reward || totals.points < reward.cost) return { state, redeemed: false };
  const redemption = {
    id: stableId("redemption", `${reward.id}-${now.getTime()}`),
    rewardId: reward.id,
    rewardTitle: reward.title,
    cost: reward.cost,
    redeemedAt: now.toISOString()
  };
  return {
    state: {
      ...state,
      rewards: reward.repeatable ? state.rewards : state.rewards.map((item) => item.id === reward.id ? { ...item, enabled: false } : item),
      redemptions: [...state.redemptions, redemption]
    },
    redeemed: true
  };
}

function dateOffset(now: Date, days: number) {
  const value = new Date(now);
  value.setDate(value.getDate() - days);
  return localDateKey(value);
}

export function getMomentumStreak(state: GamificationState, now = new Date()) {
  const questById = new Map(state.quests.map((quest) => [quest.id, quest]));
  const completionsByDate = new Map<string, MomentumCompletion[]>();
  for (const completion of state.completions.filter((item) => !item.bonus)) {
    const list = completionsByDate.get(completion.localDate) ?? [];
    list.push(completion);
    completionsByDate.set(completion.localDate, list);
  }
  const isMomentumDay = (key: string) => {
    const completions = completionsByDate.get(key) ?? [];
    const quests = completions.map((item) => questById.get(item.questId)).filter(Boolean) as MomentumQuest[];
    if (quests.some((quest) => quest.category === "training" || quest.category === "cardio")) return true;
    return quests.filter((quest) => quest.category === "habit" || quest.category === "home" || quest.category === "focus").length >= 2;
  };

  let streak = 0;
  let graceUsed = false;
  for (let offset = 0; offset < 366; offset += 1) {
    const key = dateOffset(now, offset);
    if (isMomentumDay(key)) {
      streak += 1;
      continue;
    }
    if (!graceUsed && streak > 0 && streak % 7 !== 0) {
      graceUsed = true;
      continue;
    }
    if (offset === 0) continue;
    break;
  }
  return { streak, graceUsed };
}
