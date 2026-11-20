import { createHash } from "node:crypto";
import { deleteAccountValue, listAccountKeys, readAccountValue, writeAccountValue } from "./accountStore";

/**
 * Errors from the app and the server, for the owner's admin console (2026-11-20: "report errors so I can keep an eye
 * on them"). One record per distinct error (`error:<fingerprint>`): how often, first and last time, which accounts,
 * and the latest details. Kept in the accounts store, so production and test write to the same place.
 */
export const ERROR_KINDS = ["crash", "promise", "ai", "sync", "api", "server"] as const;
export type ErrorKind = (typeof ERROR_KINDS)[number];
export type ErrorSource = "app" | "server";

export interface ErrorReport {
  kind: ErrorKind;
  source: ErrorSource;
  message: string;
  detail?: string;
  route?: string;
  userId?: string | null;
  userAgent?: string | null;
  appVersion?: string | null;
}

export interface ErrorRecord {
  fingerprint: string;
  kind: ErrorKind;
  source: ErrorSource;
  message: string;
  detail?: string;
  route?: string;
  count: number;
  firstAt: string;
  lastAt: string;
  /** Account ids that hit it, most recent last (at most 10). */
  userIds: string[];
  userAgent?: string;
  appVersion?: string;
  resolvedAt?: string;
  /** Came back after being marked resolved. */
  reopened?: boolean;
}

const MAX_RECORDS = 400;
const key = (fingerprint: string) => `error:${fingerprint}`;
const clip = (value: string | null | undefined, length: number) => (value ? value.replace(/\s+$/g, "").slice(0, length) : undefined);

/** Same error, same record: numbers, ids and URLs in the message don't make a new one. */
export function errorFingerprint(report: Pick<ErrorReport, "kind" | "source" | "message" | "route">) {
  const message = report.message.toLowerCase().replace(/https?:\/\/\S+/g, "<url>").replace(/[0-9a-f]{8,}/g, "<id>").replace(/\d+(\.\d+)?/g, "<n>");
  return createHash("sha1").update(`${report.source}|${report.kind}|${message}|${report.route ?? ""}`).digest("hex").slice(0, 16);
}

export async function recordError(report: ErrorReport, now = new Date()) {
  if (!report.message?.trim()) return;
  const clean: ErrorReport = {
    ...report,
    message: clip(report.message, 300)!,
    detail: clip(report.detail, 2000),
    route: clip(report.route, 160),
    userAgent: clip(report.userAgent, 200),
    appVersion: clip(report.appVersion, 40)
  };
  const fingerprint = errorFingerprint(clean);
  const existing = await readAccountValue<ErrorRecord>(key(fingerprint));
  if (!existing && (await listAccountKeys("error:")).length >= MAX_RECORDS) return;
  const at = now.toISOString();
  const userIds = [...(existing?.userIds ?? []).filter((id) => id !== clean.userId), ...(clean.userId ? [clean.userId] : [])].slice(-10);
  const record: ErrorRecord = {
    fingerprint,
    kind: clean.kind,
    source: clean.source,
    message: clean.message,
    detail: clean.detail ?? existing?.detail,
    route: clean.route,
    count: (existing?.count ?? 0) + 1,
    firstAt: existing?.firstAt ?? at,
    lastAt: at,
    userIds,
    userAgent: clean.userAgent ?? existing?.userAgent,
    appVersion: clean.appVersion ?? existing?.appVersion,
    // A resolved error that happens again is open again.
    reopened: existing?.resolvedAt ? true : existing?.reopened,
    resolvedAt: undefined
  };
  await writeAccountValue(key(fingerprint), record);
}

/** Never lets logging break the request that hit the error. */
export async function recordErrorSafely(report: ErrorReport) {
  try { await recordError(report); } catch { /* the log is best-effort */ }
}

export async function listErrors(): Promise<ErrorRecord[]> {
  const keys = await listAccountKeys("error:");
  const records = await Promise.all(keys.map((item) => readAccountValue<ErrorRecord>(item)));
  return records.filter((record): record is ErrorRecord => Boolean(record?.fingerprint)).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

export async function setErrorResolved(fingerprint: string, resolved: boolean, now = new Date()) {
  const record = await readAccountValue<ErrorRecord>(key(fingerprint));
  if (!record) return false;
  await writeAccountValue(key(fingerprint), { ...record, resolvedAt: resolved ? now.toISOString() : undefined, reopened: resolved ? false : record.reopened });
  return true;
}

export async function deleteResolvedErrors() {
  const records = await listErrors();
  const resolved = records.filter((record) => record.resolvedAt);
  await Promise.all(resolved.map((record) => deleteAccountValue(key(record.fingerprint))));
  return resolved.length;
}

/**
 * A server route's error, written after the response is sent (Next's `after`), so logging never slows or breaks the
 * request. `event` is the route's own event name (e.g. "openai_non_ok"); details go into the record as JSON.
 */
export async function reportServerError(route: string, event: string, details: Record<string, unknown>) {
  const { after } = await import("next/server");
  const detail = JSON.stringify(details, null, 1);
  const message = typeof details.error === "object" && details.error && "message" in details.error ? `${event}: ${String((details.error as { message: unknown }).message)}` : event;
  try {
    after(() => recordErrorSafely({ kind: "server", source: "server", message, detail, route: `/api/training/${route}` }));
  } catch {
    // Outside a request (tests, scripts): write right away.
    await recordErrorSafely({ kind: "server", source: "server", message, detail, route: `/api/training/${route}` });
  }
}
