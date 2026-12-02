import { and, eq } from "drizzle-orm";
import { getIdentityDb } from "./client.js";
import { emailVerifications, identityUsers, oauthAccounts } from "./schema.js";

export interface IdentitySnapshot {
  mongoUserId: string;
  email: string;
  emailVerifiedAt: Date | null;
  passwordHash: string | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  provider?: "google" | "facebook";
  providerAccountId?: string;
}

export async function syncIdentity(
  databaseUrl: string,
  snapshot: IdentitySnapshot
): Promise<void> {
  const db = getIdentityDb(databaseUrl);
  const existing = await db
    .select({ id: identityUsers.id })
    .from(identityUsers)
    .where(eq(identityUsers.mongoUserId, snapshot.mongoUserId))
    .limit(1);

  const now = new Date();
  let userId = existing[0]?.id;
  if (!userId) {
    const inserted = await db
      .insert(identityUsers)
      .values({
        mongoUserId: snapshot.mongoUserId,
        email: snapshot.email,
        emailVerifiedAt: snapshot.emailVerifiedAt,
        passwordHash: snapshot.passwordHash,
        firstName: snapshot.firstName,
        lastName: snapshot.lastName,
        avatarUrl: snapshot.avatarUrl,
        updatedAt: now,
      })
      .returning({ id: identityUsers.id });
    userId = inserted[0]?.id;
  } else {
    await db
      .update(identityUsers)
      .set({
        email: snapshot.email,
        emailVerifiedAt: snapshot.emailVerifiedAt,
        ...(snapshot.passwordHash
          ? { passwordHash: snapshot.passwordHash }
          : {}),
        firstName: snapshot.firstName,
        lastName: snapshot.lastName,
        avatarUrl: snapshot.avatarUrl,
        updatedAt: now,
      })
      .where(eq(identityUsers.id, userId));
  }

  if (userId && snapshot.provider && snapshot.providerAccountId) {
    const linked = await db
      .select({ id: oauthAccounts.id })
      .from(oauthAccounts)
      .where(
        and(
          eq(oauthAccounts.provider, snapshot.provider),
          eq(oauthAccounts.providerAccountId, snapshot.providerAccountId)
        )
      )
      .limit(1);
    if (!linked[0]) {
      await db.insert(oauthAccounts).values({
        userId,
        provider: snapshot.provider,
        providerAccountId: snapshot.providerAccountId,
      });
    }
  }
}

export async function recordIdentityVerification(
  databaseUrl: string,
  mongoUserId: string,
  tokenHash: string,
  codeHash: string,
  expiresAt: Date
): Promise<void> {
  const db = getIdentityDb(databaseUrl);
  const rows = await db
    .select({ id: identityUsers.id })
    .from(identityUsers)
    .where(eq(identityUsers.mongoUserId, mongoUserId))
    .limit(1);
  const userId = rows[0]?.id;
  if (!userId) return;
  await db
    .insert(emailVerifications)
    .values({ userId, tokenHash, codeHash, expiresAt });
}

export async function markIdentityVerified(
  databaseUrl: string,
  mongoUserId: string
): Promise<void> {
  const db = getIdentityDb(databaseUrl);
  await db
    .update(identityUsers)
    .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
    .where(eq(identityUsers.mongoUserId, mongoUserId));
}
