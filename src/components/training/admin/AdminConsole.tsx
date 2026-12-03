"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, ArrowLeft, BarChart3, CheckCircle2, Copy, Crown, Download, Gauge, Gift, ListChecks, RefreshCw, Search, Server, Shield, Sparkles, Upload, Users, X } from "lucide-react";
import { ACCOUNT_TIERS, TIER_MODEL_LABELS, TIER_ORDER, type AccountTier, type TierModelMode } from "@/features/training/accountTiers";
import type { AdminOverview, AdminUserRow, AiCostFigure } from "@/features/training/adminConsole";
import { USD_TO_SEK } from "@/features/training/aiCosts";
import { AdminBarChart, type ChartSeries } from "./AdminChart";
import { AiCostSettings } from "../AiCostSettings";
import { AiQualityStats } from "./AiQualitySection";
import { CoachLearningSection } from "./CoachLearningSection";
import { COACH_MODELS } from "@/features/training/coachModels";
import type { CoachProviderMode } from "@/features/training/types";
import "../palette.css";
import "./admin-console.css";

type Section = "overview" | "users" | "ai" | "quality" | "learning" | "waitlist" | "errors" | "system";
/** An entry of the error log (src/features/training/errorLog.ts) with account emails added by the API. */
type ErrorRow = { fingerprint: string; kind: string; source: "app" | "server"; message: string; detail?: string; route?: string; count: number; firstAt: string; lastAt: string; accounts: string[]; userAgent?: string; appVersion?: string; resolvedAt?: string; reopened?: boolean };
const ERROR_KIND_LABELS: Record<string, string> = { crash: "Crash", promise: "Unhandled", ai: "AI", sync: "Sync", api: "Request", server: "Server" };
type Filter = "all" | "free" | "premium" | "pro" | "admins" | "waitlist" | "inactive";
type SortKey = "lastSeen" | "joined" | "workouts" | "ai" | "coach" | "name";

/** Validated categorical slots (dataviz palette, dark steps) for the three models: Luna, Sol, Astra. */
const MODEL_SERIES: ChartSeries[] = [
  { key: "aiAssistCheap", label: TIER_MODEL_LABELS.aiAssistCheap, color: "#3987e5" },
  { key: "aiAssistSol", label: TIER_MODEL_LABELS.aiAssistSol, color: "#d95926" },
  { key: "aiAssistQuality", label: TIER_MODEL_LABELS.aiAssistQuality, color: "#199e70" }
];
const ROUTE_LABELS: Record<string, string> = { coach: "Workout plans", "coach-chat": "Coach chat", "next-set": "Next-set suggestions", "library-exercise": "Exercise drafts" };

const usd = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: value < 1 ? 3 : 2 }).format(value);
const kr = (value: number) => `${(value * USD_TO_SEK).toLocaleString("sv-SE", { maximumFractionDigits: value * USD_TO_SEK < 10 ? 2 : 0 })} kr`;
/** "12 kr" when everything is measured, "12–15 kr" when part of it is estimated (2026-11-26). */
const costText = (figure: AiCostFigure) => (figure.estimatedRequests && figure.high - figure.low > 0.0005 ? `${kr(figure.low)}–${kr(figure.high)}` : kr(figure.high));
const costDetail = (figure: AiCostFigure) => `${kr(figure.measured)} measured (${usd(figure.measured)})${figure.estimatedRequests ? ` + ${Math.round(figure.estimatedRequests)} requests estimated` : ""}`;
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const dateTime = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function ago(iso: string | null | undefined, now: number) {
  if (!iso) return "Never";
  const minutes = Math.round((now - Date.parse(iso)) / 60000);
  if (minutes < 2) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

function planLabel(user: AdminUserRow) {
  if (user.owner) return "Owner";
  if (user.admin) return "Admin";
  return ACCOUNT_TIERS[user.baseTier].label;
}

/**
 * Spark admin console (user request 2026-11-19): only the owner gets here (the page and its API return 404 for
 * everyone else). Desktop first: a sidebar, KPI tiles, daily charts, a sortable account table with a detail panel
 * for plan and access changes, the paid-plan waitlist, and system status.
 */
export function AdminConsole() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [section, setSection] = useState<Section>("overview");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [errors, setErrors] = useState<ErrorRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [response, errorResponse] = await Promise.all([fetch("/api/training/admin", { cache: "no-store" }), fetch("/api/training/admin/errors", { cache: "no-store" })]);
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.message ?? "Couldn't load the console.");
      const errorBody = await errorResponse.json().catch(() => null);
      if (errorBody?.ok) setErrors(errorBody.errors);
      setOverview(body.overview);
      setNow(Date.now());
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Couldn't load the console.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the overview once when the console opens
    void load();
  }, [load]);

  const act = useCallback(async (payload: Record<string, unknown>) => {
    const response = await fetch("/api/training/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.ok) throw new Error(body?.message ?? "Couldn't save.");
    setOverview(body.overview);
    setNow(Date.now());
  }, []);

  const selected = overview?.users.find((user) => user.id === selectedId) ?? null;
  const nav: Array<{ id: Section; label: string; icon: typeof Users; badge?: number }> = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "users", label: "Accounts", icon: Users, badge: overview?.totals.accounts },
    { id: "ai", label: "AI usage", icon: Sparkles },
    { id: "quality", label: "AI quality", icon: Activity },
    { id: "learning", label: "Coach learning", icon: Gauge, badge: overview?.users.filter((user) => user.coachLearning?.flag || user.coachLearning?.lifts.length).length || undefined },
    { id: "waitlist", label: "Waitlist", icon: ListChecks, badge: overview?.totals.waitlist || undefined },
    { id: "errors", label: "Errors", icon: AlertTriangle, badge: errors.filter((item) => !item.resolvedAt).length || undefined },
    { id: "system", label: "System", icon: Server, badge: overview?.system.filter((item) => !item.ok).length || undefined }
  ];

  return (
    <div className="admin-console" data-testid="admin-console">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static brand mark */}
          <img src="/brand/spark/spark-app-icon-ember-192.png" alt="" width={32} height={32} />
          <div><strong>Spark</strong><small>Admin console</small></div>
        </div>
        <nav aria-label="Console sections">
          {nav.map((item) => (
            <button key={item.id} type="button" aria-current={section === item.id ? "page" : undefined} onClick={() => setSection(item.id)}>
              <item.icon size={17} aria-hidden="true" />
              <span>{item.label}</span>
              {item.badge ? <em>{item.badge}</em> : null}
            </button>
          ))}
        </nav>
        <a className="admin-sidebar__back" href="/training"><ArrowLeft size={16} aria-hidden="true" />Back to Spark</a>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <h1>{nav.find((item) => item.id === section)?.label}</h1>
            <p>{overview ? `Updated ${dateTime(overview.generatedAt)}` : loading ? "Loading..." : ""}</p>
          </div>
          <button type="button" className="admin-button" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} className={loading ? "is-spinning" : ""} aria-hidden="true" />{loading ? "Refreshing" : "Refresh"}
          </button>
        </header>

        {error ? <p className="admin-error" role="alert"><AlertTriangle size={16} aria-hidden="true" />{error}</p> : null}
        {!overview ? (!error ? <p className="admin-muted">Loading the console...</p> : null) : (
          <>
            {section === "overview" ? <OverviewSection overview={overview} now={now} onOpenUser={(id) => { setSelectedId(id); setSection("users"); }} /> : null}
            {section === "users" ? <UsersSection overview={overview} now={now} selectedId={selectedId} onSelect={setSelectedId} /> : null}
            {section === "ai" ? <AiSection overview={overview} /> : null}
            {section === "quality" ? <AiQualityStats /> : null}
            {section === "learning" ? <CoachLearningSection overview={overview} onOpenUser={(id) => { setSelectedId(id); setSection("users"); }} /> : null}
            {section === "waitlist" ? <WaitlistSection overview={overview} now={now} onOpenUser={(id) => { setSelectedId(id); setSection("users"); }} /> : null}
            {section === "errors" ? <ErrorsSection errors={errors} now={now} onChange={(next) => { setErrors(next); setNow(Date.now()); }} /> : null}
            {section === "system" ? <SystemSection overview={overview} /> : null}
          </>
        )}
      </main>

      {selected && section === "users" ? <UserPanel key={selected.id} user={selected} now={now} onClose={() => setSelectedId(null)} onAction={act} /> : null}
    </div>
  );
}

function Kpi({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Users }) {
  return (
    <section className="admin-kpi">
      <span><Icon size={16} aria-hidden="true" />{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </section>
  );
}

function OverviewSection({ overview, now, onOpenUser }: { overview: AdminOverview; now: number; onOpenUser: (id: string) => void }) {
  const { totals, daily } = overview;
  const points = (pick: (entry: AdminOverview["daily"][number]) => Record<string, number>) => daily.map((entry) => ({ label: shortDay(entry.day), detail: longDay(entry.day), values: pick(entry) }));
  const recent = [...overview.users].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")).slice(0, 5);
  const active = [...overview.users].filter((user) => user.lastSeenAt).sort((a, b) => (b.lastSeenAt ?? "").localeCompare(a.lastSeenAt ?? "")).slice(0, 5);
  return (
    <div className="admin-stack">
      <div className="admin-kpis">
        <Kpi icon={Users} label="Accounts" value={String(totals.accounts)} detail={`${totals.newAccounts7d} new this week`} />
        <Kpi icon={Activity} label="Active" value={`${totals.activeToday} today`} detail={`${totals.active7d} in the last 7 days`} />
        <Kpi icon={CheckCircle2} label="Workouts" value={String(totals.workouts7d)} detail="Completed in the last 7 days" />
        <Kpi icon={Sparkles} label="AI requests" value={String(totals.ai7d)} detail={`${totals.aiToday} today · last 7 days`} />
        <Kpi icon={BarChart3} label="AI cost, 30 days" value={costText(totals.aiCost30d)} detail={`${costText(totals.aiCost7d)} this week · ${kr(totals.aiCost30d.measured)} measured`} />
        <Kpi icon={Crown} label="Plans" value={`${totals.paidPlans} paid`} detail={`${totals.waitlist} on the waitlist`} />
      </div>
      <div className="admin-grid-2">
        <AdminBarChart title="Active accounts" subtitle="Accounts that opened Spark, per day, last 30 days" points={points((entry) => ({ active: entry.active }))} series={[{ key: "active", label: "Active accounts", color: "#3987e5" }]} emptyText="No visits recorded yet. Visits are counted from now on." />
        <AdminBarChart title="AI requests by model" subtitle="Per day, last 30 days" points={points((entry) => entry.ai)} series={MODEL_SERIES} emptyText="No AI requests recorded yet. They are counted from now on." />
        <AdminBarChart title="Workouts completed" subtitle="All accounts, per day, last 30 days" points={points((entry) => ({ workouts: entry.workouts }))} series={[{ key: "workouts", label: "Workouts", color: "#3987e5" }]} emptyText="No synced workouts in the last 30 days." />
        <AdminBarChart title="New accounts" subtitle="Sign-ups per day, last 30 days" points={points((entry) => ({ signups: entry.signups }))} series={[{ key: "signups", label: "New accounts", color: "#3987e5" }]} emptyText="No sign-ups in the last 30 days." />
      </div>
      <div className="admin-grid-2">
        <section className="admin-card">
          <h3>Newest accounts</h3>
          <ul className="admin-list">{recent.map((user) => <li key={user.id}><button type="button" onClick={() => onOpenUser(user.id)}><strong>{user.name || user.email}</strong><span>{user.createdAt ? `Joined ${ago(user.createdAt, now)}` : "Join date unknown"}</span></button></li>)}</ul>
        </section>
        <section className="admin-card">
          <h3>Recently active</h3>
          {active.length ? <ul className="admin-list">{active.map((user) => <li key={user.id}><button type="button" onClick={() => onOpenUser(user.id)}><strong>{user.name || user.email}</strong><span>{ago(user.lastSeenAt, now)}</span></button></li>)}</ul> : <p className="admin-muted">Visits are recorded from now on.</p>}
        </section>
      </div>
    </div>
  );
}

function UsersSection({ overview, now, selectedId, onSelect }: { overview: AdminOverview; now: number; selectedId: string | null; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "lastSeen", desc: true });
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const week = now - 7 * 86_400_000;
    const filtered = overview.users.filter((user) => {
      if (q && !`${user.email} ${user.name ?? ""}`.toLowerCase().includes(q)) return false;
      switch (filter) {
        case "free": case "premium": case "pro": return !user.admin && user.baseTier === filter;
        case "admins": return user.admin;
        case "waitlist": return Boolean(user.interest) && user.baseTier === "free";
        case "inactive": return !user.lastSeenAt || Date.parse(user.lastSeenAt) < week;
        default: return true;
      }
    });
    const value = (user: AdminUserRow): string | number => {
      switch (sort.key) {
        case "lastSeen": return user.lastSeenAt ?? "";
        case "joined": return user.createdAt ?? "";
        case "workouts": return user.workouts7d * 1000 + user.workoutsCompleted;
        case "ai": return user.ai7d;
        case "coach": return user.calibrationPercent ?? -1;
        default: return (user.name || user.email).toLowerCase();
      }
    };
    return filtered.sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      const order = x < y ? -1 : x > y ? 1 : 0;
      return sort.desc ? -order : order;
    });
  }, [filter, now, overview.users, query, sort]);

  const header = (key: SortKey, label: string, className = "") => (
    <th className={className} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button type="button" onClick={() => setSort((current) => ({ key, desc: current.key === key ? !current.desc : key !== "name" }))}>{label}{sort.key === key ? (sort.desc ? " ↓" : " ↑") : ""}</button>
    </th>
  );
  const filters: Array<[Filter, string]> = [["all", "All"], ["free", "Free"], ["premium", "Premium"], ["pro", "Pro"], ["admins", "Admins"], ["waitlist", "Waitlist"], ["inactive", "Inactive 7+ days"]];

  return (
    <section className="admin-card admin-users">
      <div className="admin-toolbar">
        <label className="admin-search"><Search size={16} aria-hidden="true" /><input type="search" placeholder="Search name or email" aria-label="Search accounts" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="admin-chips" role="group" aria-label="Filter accounts">
          {filters.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table" data-testid="admin-users-table">
          <thead>
            <tr>
              {header("name", "Account")}
              <th>Plan</th>
              {header("lastSeen", "Last seen")}
              {header("workouts", "Workouts 7d / all", "is-num")}
              {header("coach", "Coach learned", "is-num")}
              <th className="is-num">AI today</th>
              {header("ai", "AI 7d", "is-num")}
              {header("joined", "Joined")}
            </tr>
          </thead>
          <tbody>
            {rows.map((user) => (
              <tr key={user.id} aria-selected={user.id === selectedId} onClick={() => onSelect(user.id)} data-testid="admin-user-row">
                <td>
                  <button type="button" className="admin-table__account" onClick={(event) => { event.stopPropagation(); onSelect(user.id); }}>
                    <strong>{user.name || user.email}</strong>
                    {user.name ? <small>{user.email}</small> : null}
                  </button>
                </td>
                <td>
                  <span className={`admin-pill admin-pill--${user.owner ? "owner" : user.admin ? "admin" : user.baseTier}`}>{planLabel(user)}</span>
                  {user.rewardUntil ? <span className="admin-pill admin-pill--reward" title={`Until ${dateTime(user.rewardUntil)}`}><Gift size={12} aria-hidden="true" />Week</span> : null}
                  {user.interest && user.baseTier === "free" && !user.admin ? <span className="admin-pill admin-pill--interest">Wants {user.interest.tier}</span> : null}
                </td>
                <td>{ago(user.lastSeenAt, now)}<small>{user.activeDays30} active {user.activeDays30 === 1 ? "day" : "days"} in 30</small></td>
                <td className="is-num">{user.workouts7d} / {user.workoutsCompleted}</td>
                <td className="is-num">{user.calibrationPercent === null ? "No data" : `${user.calibrationPercent}%`}</td>
                <td className="is-num">{user.admin ? "No limit" : `${user.usedToday} / ${user.limit}`}</td>
                <td className="is-num">{user.ai7d}{user.aiCostMeasured7d ? <small>{kr(user.aiCostMeasured7d)}</small> : null}</td>
                <td>{user.createdAt ? shortDay(user.createdAt.slice(0, 10)) : "Unknown"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="admin-muted admin-empty">No accounts match.</p> : null}
      </div>
    </section>
  );
}

function UserPanel({ user, now, onClose, onAction }: { user: AdminUserRow; now: number; onClose: () => void; onAction: (payload: Record<string, unknown>) => Promise<void> }) {
  const [tier, setTier] = useState<AccountTier>(user.baseTier);
  const [until, setUntil] = useState(user.tierUntil?.slice(0, 10) ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const run = async (label: string, payload: Record<string, unknown>, done: string) => {
    setBusy(label);
    setMessage("");
    try { await onAction({ userId: user.id, ...payload }); setMessage(done); }
    catch (actionError) { setMessage(actionError instanceof Error ? actionError.message : "Couldn't save."); }
    finally { setBusy(""); }
  };
  const self = user.owner;
  return (
    <aside className="admin-panel" aria-label={`Account ${user.email}`} data-testid="admin-user-panel">
      <header>
        <div><h2>{user.name || user.email}</h2>{user.name ? <p>{user.email}</p> : null}</div>
        <button type="button" className="admin-icon-button" aria-label="Close account details" onClick={onClose}><X size={18} /></button>
      </header>
      <dl className="admin-facts">
        <div><dt>Plan</dt><dd>{planLabel(user)}{user.tierUntil ? ` until ${dateTime(user.tierUntil)}` : ""}</dd></div>
        <div><dt>Reward week</dt><dd>{user.rewardUntil ? `Until ${dateTime(user.rewardUntil)}` : user.rewardEarned ? "Used" : "Not earned yet"}</dd></div>
        <div><dt>Joined</dt><dd>{user.createdAt ? dateTime(user.createdAt) : "Unknown"}</dd></div>
        <div><dt>Last seen</dt><dd>{ago(user.lastSeenAt, now)}</dd></div>
        <div><dt>Setup</dt><dd>{user.setupDone ? "Done" : "Not finished"}</dd></div>
        <div><dt>Coach learned</dt><dd>{user.calibrationPercent === null ? "No synced data" : `${user.calibrationPercent}%`}</dd></div>
        <div><dt>Workouts</dt><dd>{user.workoutsCompleted} total · {user.workouts7d} this week · last {user.lastWorkoutAt ? ago(user.lastWorkoutAt, now) : "never"}</dd></div>
        <div><dt>Check-ins</dt><dd>{user.checkIns7d} this week</dd></div>
        <div><dt>AI today</dt><dd>{user.admin ? "No limit" : (Object.keys(user.limits) as TierModelMode[]).filter((mode) => user.limits[mode] > 0).map((mode) => `${TIER_MODEL_LABELS[mode]} ${user.used[mode]}/${user.limits[mode]}`).join(" · ")}</dd></div>
        {user.interest ? <div><dt>Waitlist</dt><dd>Wants {user.interest.tier} (asked {ago(user.interest.at, now)})</dd></div> : null}
      </dl>

      {self ? <p className="admin-muted">This is your account. Your own access can&apos;t be changed here.</p> : (
        <div className="admin-actions">
          <h3>Plan</h3>
          <div className="admin-form-row">
            <label>Plan
              <select value={tier} onChange={(event) => setTier(event.target.value as AccountTier)} aria-label="Plan">
                {TIER_ORDER.map((id) => <option key={id} value={id}>{ACCOUNT_TIERS[id].label}</option>)}
              </select>
            </label>
            <label>Ends (optional)
              <input type="date" value={until} onChange={(event) => setUntil(event.target.value)} aria-label="Plan end date" />
            </label>
          </div>
          <label className="admin-note-field">Message to them (optional)
            <textarea value={note} maxLength={280} rows={2} placeholder="Shown in their upgrade welcome, e.g. Enjoy, and thanks for testing!" onChange={(event) => setNote(event.target.value)} aria-label="Message to them" />
          </label>
          <button type="button" className="admin-button admin-button--primary" disabled={Boolean(busy)} onClick={() => void run("tier", { action: "setTier", tier, until, message: note }, `Plan set to ${ACCOUNT_TIERS[tier].label}.`)}>{busy === "tier" ? "Saving..." : "Save plan"}</button>

          <h3>Extras</h3>
          <div className="admin-button-row">
            <button type="button" className="admin-button" disabled={Boolean(busy)} onClick={() => void run("reward", { action: "giveRewardWeek", message: note }, "Premium week started.")}><Gift size={16} aria-hidden="true" />Give a Premium week</button>
            {user.interest ? <button type="button" className="admin-button" disabled={Boolean(busy)} onClick={() => void run("interest", { action: "clearInterest" }, "Removed from the waitlist.")}>Remove from waitlist</button> : null}
          </div>
          <h3>Access</h3>
          <button type="button" className={`admin-button${user.admin ? " admin-button--danger" : ""}`} disabled={Boolean(busy)} onClick={() => void run("admin", { action: "setAdmin", admin: !user.admin }, user.admin ? "Admin removed." : "Now an admin.")}>
            <Shield size={16} aria-hidden="true" />{user.admin ? "Remove admin" : "Make admin"}
          </button>
          <p className="admin-muted">Admins have no AI limit and set their own. Only you can open this console.</p>
        </div>
      )}
      <h4 className="admin-panel__heading">AI quality</h4>
      <AiQualityStats userId={user.id} compact />
      <BackupActions user={user} />
      {message ? <p className="admin-message" role="status">{message}</p> : null}
    </aside>
  );
}

function AiSection({ overview }: { overview: AdminOverview }) {
  const routes = Object.entries(overview.aiByRoute30d).sort((a, b) => b[1] - a[1]);
  const routeMax = Math.max(1, ...routes.map(([, count]) => count));
  const top = [...overview.users].filter((user) => user.ai7d > 0).sort((a, b) => b.ai7d - a.ai7d).slice(0, 10);
  const points = overview.daily.map((entry) => ({ label: shortDay(entry.day), detail: longDay(entry.day), values: entry.ai }));
  return (
    <div className="admin-stack">
      <div className="admin-kpis admin-kpis--3">
        <Kpi icon={Sparkles} label="Today" value={String(overview.totals.aiToday)} detail="AI requests, all accounts" />
        <Kpi icon={BarChart3} label="Cost last 7 days" value={costText(overview.totals.aiCost7d)} detail={costDetail(overview.totals.aiCost7d)} />
        <Kpi icon={BarChart3} label="Cost last 30 days" value={costText(overview.totals.aiCost30d)} detail={costDetail(overview.totals.aiCost30d)} />
      </div>
      <AdminBarChart title="AI requests by model" subtitle="Per day, last 30 days" points={points} series={MODEL_SERIES} height={240} emptyText="No AI requests recorded yet. They are counted from now on." />
      <div className="admin-grid-2">
        <section className="admin-card">
          <h3>What the AI is used for</h3>
          <p className="admin-muted">Last 30 days</p>
          <ul className="admin-bars">
            {routes.map(([route, count]) => (
              <li key={route}><span>{ROUTE_LABELS[route] ?? route}</span><i><b style={{ width: `${(count / routeMax) * 100}%` }} /></i><strong>{count}</strong></li>
            ))}
          </ul>
        </section>
        <section className="admin-card">
          <h3>Most AI requests</h3>
          <p className="admin-muted">Last 7 days</p>
          {top.length ? <table className="admin-table admin-table--compact"><tbody>{top.map((user) => <tr key={user.id}><td>{user.name || user.email}</td><td>{planLabel(user)}</td><td className="is-num">{user.ai7d}</td><td className="is-num" data-testid="admin-user-ai-cost">{user.aiCostMeasured7d ? kr(user.aiCostMeasured7d) : "–"}</td></tr>)}</tbody></table> : <p className="admin-muted">No AI requests this week.</p>}
        </section>
      </div>
      <CostCalculator />
    </div>
  );
}

/** Price per request and per session for each model (moved here from the app's settings, 2026-11-19). */
function CostCalculator() {
  const [mode, setMode] = useState<CoachProviderMode>("aiAssistCheap");
  return (
    <section className="admin-card admin-costs" data-testid="admin-ai-costs">
      <h3>What a request costs</h3>
      <div className="admin-segments" role="radiogroup" aria-label="Model for the cost estimate">
        {COACH_MODELS.map((model) => (
          <button key={model.id} type="button" role="radio" aria-checked={mode === model.mode} className="admin-button" onClick={() => setMode(model.mode as CoachProviderMode)}>{model.label}</button>
        ))}
      </div>
      <AiCostSettings mode={mode} />
    </section>
  );
}

/** Download or restore an account's synced training data (moved here from the app's settings, 2026-11-19). */
function BackupActions({ user }: { user: AdminUserRow }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const restore = async (file: File) => {
    setStatus("");
    let backup: unknown;
    try { backup = JSON.parse(await file.text()); } catch { setStatus("That file isn't JSON."); return; }
    if (!window.confirm(`Replace the synced training data for ${user.email} with ${file.name}? Download a backup first if you might want the current data back.`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/training/admin/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: user.id, backup }) });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; workouts?: number };
      setStatus(response.ok && body.ok ? `Restored: ${body.workouts ?? 0} workouts. On a device with other data, choose Use server copy in Settings → Sign-in and sync.` : body.message ?? "Couldn't restore the backup.");
    } finally { setBusy(false); }
  };
  return (
    <div className="admin-actions" data-testid="admin-backup">
      <h3>Backup</h3>
      <p className="admin-muted">The account&apos;s synced training data as a JSON file: workouts, check-ins, profile, Momentum and settings.</p>
      <div className="admin-button-row">
        <a className="admin-button" href={`/api/training/admin/backup?userId=${encodeURIComponent(user.id)}`} download data-testid="admin-backup-download"><Download size={16} aria-hidden="true" />Download backup</a>
        <label className="admin-button admin-file-button">
          <Upload size={16} aria-hidden="true" />{busy ? "Restoring..." : "Restore from file"}
          <input type="file" accept="application/json,.json" disabled={busy} data-testid="admin-backup-file" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void restore(file); }} />
        </label>
      </div>
      {status ? <p className="admin-message" role="status">{status}</p> : null}
    </div>
  );
}

function WaitlistSection({ overview, now, onOpenUser }: { overview: AdminOverview; now: number; onOpenUser: (id: string) => void }) {
  const waiting = overview.users.filter((user) => user.interest).sort((a, b) => (b.interest?.at ?? "").localeCompare(a.interest?.at ?? ""));
  const count = (tier: string) => waiting.filter((user) => user.interest?.tier === tier && user.baseTier === "free").length;
  return (
    <div className="admin-stack">
      <div className="admin-kpis admin-kpis--3">
        <Kpi icon={Crown} label="Want Premium" value={String(count("premium"))} detail="Free accounts that asked" />
        <Kpi icon={Crown} label="Want Pro" value={String(count("pro"))} detail="Free accounts that asked" />
        <Kpi icon={Users} label="Already on a paid plan" value={String(overview.totals.paidPlans)} detail="Given by you" />
      </div>
      <section className="admin-card">
        <h3>Asked for a paid plan</h3>
        {waiting.length ? (
          <table className="admin-table">
            <thead><tr><th>Account</th><th>Wants</th><th>Asked</th><th>Plan now</th><th /></tr></thead>
            <tbody>{waiting.map((user) => (
              <tr key={user.id}>
                <td><strong>{user.name || user.email}</strong>{user.name ? <small>{user.email}</small> : null}</td>
                <td>{user.interest?.tier === "pro" ? "Pro" : "Premium"}</td>
                <td>{ago(user.interest?.at, now)}</td>
                <td>{planLabel(user)}</td>
                <td><button type="button" className="admin-button" onClick={() => onOpenUser(user.id)}>Open</button></td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="admin-muted">Nobody has asked yet. &ldquo;I&apos;m interested&rdquo; on the plans page adds people here.</p>}
      </section>
    </div>
  );
}

/**
 * Errors from the app and the server (2026-11-20). One row per distinct error, newest first; open ones by default.
 * "Copy for Claude" puts a plain-text summary of the open errors on the clipboard, to paste into a chat.
 */
function ErrorsSection({ errors, now, onChange }: { errors: ErrorRow[]; now: number; onChange: (errors: ErrorRow[]) => void }) {
  const [show, setShow] = useState<"open" | "resolved" | "all">("open");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const open = errors.filter((item) => !item.resolvedAt);
  const visible = errors.filter((item) => (show === "all" ? true : show === "open" ? !item.resolvedAt : Boolean(item.resolvedAt)));
  const dayAgo = now - 24 * 3600000;
  const act = async (payload: Record<string, unknown>) => {
    const response = await fetch("/api/training/admin/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const body = await response.json().catch(() => null);
    if (response.ok && body?.ok) onChange(body.errors);
    else setMessage(body?.message ?? "Couldn't save.");
  };
  const copyForClaude = async () => {
    const text = [
      `Spark errors, open (${open.length}), copied ${new Date(now).toISOString()}`,
      ...open.map((item) => [
        `\n## [${ERROR_KIND_LABELS[item.kind] ?? item.kind} · ${item.source}] ${item.message}`,
        `count ${item.count} · first ${item.firstAt} · last ${item.lastAt}${item.reopened ? " · came back after resolved" : ""}`,
        item.route ? `route ${item.route}` : "",
        item.appVersion ? `version ${item.appVersion}` : "",
        item.accounts.length ? `accounts ${item.accounts.length}` : "",
        item.userAgent ? `device ${item.userAgent}` : "",
        item.detail ? `details:\n${item.detail}` : ""
      ].filter(Boolean).join("\n"))
    ].join("\n");
    try { await navigator.clipboard.writeText(text); setMessage("Copied. Paste it into a chat with Claude."); } catch { setMessage("Couldn't copy here; select the rows instead."); }
  };
  return (
    <div className="admin-stack" data-testid="admin-errors">
      <div className="admin-kpis admin-kpis--3">
        <Kpi icon={AlertTriangle} label="Open" value={String(open.length)} detail={`${open.filter((item) => item.reopened).length} came back after being resolved`} />
        <Kpi icon={Activity} label="Last 24 hours" value={String(errors.filter((item) => Date.parse(item.lastAt) >= dayAgo).length)} detail="Distinct errors seen" />
        <Kpi icon={Users} label="Accounts affected" value={String(new Set(open.flatMap((item) => item.accounts)).size)} detail="By open errors" />
      </div>
      <section className="admin-card">
        <div className="admin-errors__bar">
          <div className="admin-segments" role="radiogroup" aria-label="Which errors">
            {(["open", "resolved", "all"] as const).map((id) => <button key={id} type="button" role="radio" aria-checked={show === id} className="admin-button" onClick={() => setShow(id)}>{id === "open" ? "Open" : id === "resolved" ? "Resolved" : "All"}</button>)}
          </div>
          <div className="admin-button-row">
            <button type="button" className="admin-button" onClick={() => void copyForClaude()} disabled={!open.length} data-testid="errors-copy"><Copy size={15} aria-hidden="true" />Copy for Claude</button>
            <button type="button" className="admin-button" onClick={() => void act({ action: "clearResolved" })} disabled={!errors.some((item) => item.resolvedAt)}>Delete resolved</button>
          </div>
        </div>
        {message ? <p className="admin-message" role="status">{message}</p> : null}
        {visible.length ? (
          <table className="admin-table admin-errors">
            <thead><tr><th>What</th><th>Where</th><th className="is-num">Times</th><th>Last seen</th><th>Accounts</th><th /></tr></thead>
            <tbody>{visible.map((item) => (
              <Fragment key={item.fingerprint}>
                <tr data-testid="admin-error-row" className={item.resolvedAt ? "is-resolved" : ""}>
                  <td>
                    <button type="button" className="admin-errors__toggle" aria-expanded={openRow === item.fingerprint} onClick={() => setOpenRow(openRow === item.fingerprint ? null : item.fingerprint)}>
                      <span className={`admin-errors__kind admin-errors__kind--${item.kind}`}>{ERROR_KIND_LABELS[item.kind] ?? item.kind}</span>
                      <strong>{item.message}</strong>
                      {item.reopened ? <em>Came back</em> : null}
                    </button>
                  </td>
                  <td><small>{item.source === "server" ? "Server" : "App"} · {item.route ?? "unknown"}</small></td>
                  <td className="is-num">{item.count}</td>
                  <td>{ago(item.lastAt, now)}</td>
                  <td><small>{item.accounts.length ? item.accounts.slice(-2).join(", ") + (item.accounts.length > 2 ? ` +${item.accounts.length - 2}` : "") : "Not signed in"}</small></td>
                  <td>{item.resolvedAt
                    ? <button type="button" className="admin-button" onClick={() => void act({ action: "reopen", fingerprint: item.fingerprint })}>Reopen</button>
                    : <button type="button" className="admin-button" onClick={() => void act({ action: "resolve", fingerprint: item.fingerprint })}><CheckCircle2 size={15} aria-hidden="true" />Mark resolved</button>}</td>
                </tr>
                {openRow === item.fingerprint ? (
                  <tr className="admin-errors__detail"><td colSpan={6}>
                    <dl className="admin-facts">
                      <div><dt>First seen</dt><dd>{dateTime(item.firstAt)}</dd></div>
                      <div><dt>Last seen</dt><dd>{dateTime(item.lastAt)}</dd></div>
                      {item.appVersion ? <div><dt>Version</dt><dd>{item.appVersion}</dd></div> : null}
                      {item.userAgent ? <div><dt>Device</dt><dd>{item.userAgent}</dd></div> : null}
                    </dl>
                    {item.detail ? <pre>{item.detail}</pre> : <p className="admin-muted">No more details were sent.</p>}
                  </td></tr>
                ) : null}
              </Fragment>
            ))}</tbody>
          </table>
        ) : <p className="admin-muted">{show === "open" ? "No open errors." : show === "resolved" ? "Nothing resolved yet." : "No errors recorded yet. They are collected from now on."}</p>}
      </section>
    </div>
  );
}

function SystemSection({ overview }: { overview: AdminOverview }) {
  return (
    <section className="admin-card">
      <h3>Configuration</h3>
      <ul className="admin-status">
        {overview.system.map((item) => (
          <li key={item.id} className={item.ok ? "is-ok" : "is-warn"}>
            {item.ok ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
            <div><strong>{item.label}</strong><small>{item.detail}</small></div>
            <span>{item.ok ? "OK" : "Needs attention"}</span>
          </li>
        ))}
      </ul>
      <p className="admin-muted">Only whether each setting exists is shown; secret values never leave the server.</p>
    </section>
  );
}
