import { createHash, randomUUID } from "node:crypto";
import type { Adapter, AdapterAccount, AdapterUser, VerificationToken } from "next-auth/adapters";
import { deleteAccountValue, readAccountValue, writeAccountValue } from "./accountStore";

/**
 * Auth.js adapter on the account key-value store. Sessions are JWTs (no session table); the adapter keeps users,
 * linked provider accounts (Google) and single-use email sign-in tokens (stored hashed).
 */
type StoredUser = Omit<AdapterUser, "emailVerified"> & { emailVerified: string | null };

const userKey = (id: string) => `user:${id}`;
const emailKey = (email: string) => `user-email:${email.trim().toLowerCase()}`;
const accountKey = (provider: string, providerAccountId: string) => `account:${provider}:${providerAccountId}`;
const tokenKey = (identifier: string, token: string) => `email-token:${createHash("sha256").update(`${identifier.trim().toLowerCase()}:${token}`).digest("hex")}`;

const toAdapterUser = (stored: StoredUser | null): AdapterUser | null => stored ? { ...stored, emailVerified: stored.emailVerified ? new Date(stored.emailVerified) : null } : null;
const toStored = (user: AdapterUser): StoredUser => ({ ...user, emailVerified: user.emailVerified ? user.emailVerified.toISOString() : null });

export function sparkAuthAdapter(): Adapter {
  return {
    async createUser(user) {
      const created: AdapterUser = { ...user, id: randomUUID(), email: user.email.trim().toLowerCase() };
      await writeAccountValue(userKey(created.id), toStored(created));
      await writeAccountValue(emailKey(created.email), created.id);
      return created;
    },
    async getUser(id) {
      return toAdapterUser(await readAccountValue<StoredUser>(userKey(id)));
    },
    async getUserByEmail(email) {
      const id = await readAccountValue<string>(emailKey(email));
      return id ? toAdapterUser(await readAccountValue<StoredUser>(userKey(id))) : null;
    },
    async getUserByAccount({ provider, providerAccountId }) {
      const id = await readAccountValue<string>(accountKey(provider, providerAccountId));
      return id ? toAdapterUser(await readAccountValue<StoredUser>(userKey(id))) : null;
    },
    async updateUser(patch) {
      const current = toAdapterUser(await readAccountValue<StoredUser>(userKey(patch.id)));
      if (!current) throw new Error("User not found");
      const next: AdapterUser = { ...current, ...patch, email: (patch.email ?? current.email).trim().toLowerCase() };
      await writeAccountValue(userKey(next.id), toStored(next));
      if (next.email !== current.email) {
        await deleteAccountValue(emailKey(current.email));
        await writeAccountValue(emailKey(next.email), next.id);
      }
      return next;
    },
    async linkAccount(account: AdapterAccount) {
      // Only the link itself is kept: Spark never calls Google APIs on the user's behalf, so no tokens are stored.
      await writeAccountValue(accountKey(account.provider, account.providerAccountId), account.userId);
    },
    async unlinkAccount({ provider, providerAccountId }) {
      await deleteAccountValue(accountKey(provider, providerAccountId));
    },
    async createVerificationToken(token: VerificationToken) {
      await writeAccountValue(tokenKey(token.identifier, token.token), { identifier: token.identifier, expires: token.expires.toISOString() });
      return token;
    },
    async useVerificationToken({ identifier, token }) {
      const key = tokenKey(identifier, token);
      const stored = await readAccountValue<{ identifier: string; expires: string }>(key);
      if (!stored) return null;
      await deleteAccountValue(key);
      return { identifier: stored.identifier, token, expires: new Date(stored.expires) };
    }
  };
}
