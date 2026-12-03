// Integration tests for POST /auth/google. We mock verifyGoogleIdToken so the
// tests can run without real Firebase credentials; the rest of the path
// (find-or-create, role assignment, cookie issuance, audit) is exercised
// end-to-end.

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import type { Application } from "express";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { User, Role, UserRole } from "@fluxlearn/db";
import { hashPassword } from "../../../utils/argon.js";
import { ensureBaseSeed } from "../../../test/factories.js";
import { AppError } from "../../../utils/envelope.js";
import { signInWithOAuthProfile } from "../auth.service.js";

vi.mock("../../../services/firebase-admin.js", () => ({
  isGoogleSignInEnabled: () => true,
  verifyGoogleIdToken: vi.fn(),
}));

import { verifyGoogleIdToken } from "../../../services/firebase_admin.js";

bootIntegrationSuite();

async function app(): Promise<Application> {
  return (await startTestEnv()).app;
}

beforeEach(() => {
  vi.mocked(verifyGoogleIdToken).mockReset();
});

describe("POST /api/v1/auth/google", () => {
  it("creates a new user from a Google identity and sets session cookies", async () => {
    await ensureBaseSeed();
    vi.mocked(verifyGoogleIdToken).mockResolvedValue({
      uid: "google-uid-1",
      email: "newbie@example.test",
      emailVerified: true,
      name: "Sam Newbie",
      picture: "https://example/avatar.png",
    });

    const res = await request(await app())
      .post("/api/v1/auth/google")
      .send({ idToken: "fake-token" });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.isNewUser).toBe(true);
    expect(res.body.data.email).toBe("newbie@example.test");
    expect(res.body.data.role).toBe("user");
    expect(res.body.data.schoolId).toBeNull();

    const cookieHeader = res.headers["set-cookie"];
    const cookies = Array.isArray(cookieHeader)
      ? cookieHeader.join(";")
      : String(cookieHeader);
    expect(cookies).toMatch(/fluxlearn_access=/u);
    expect(cookies).toMatch(/fluxlearn_refresh=/u);
    expect(cookies).toMatch(/fluxlearn_csrf=/u);

    const created = await User.findOne({ email: "newbie@example.test" }).select(
      "+passwordHash"
    );
    expect(created).not.toBeNull();
    expect(created?.googleId).toBe("google-uid-1");
    expect(created?.authProviders).toContain("google");
    expect(created?.passwordHash).toBeNull();
    expect(created?.emailVerifiedAt).not.toBeNull();
  });

  it("links Google to an existing password account on email match", async () => {
    await ensureBaseSeed();
    // Pre-create a password account.
    const existing = await User.create({
      email: "linker@example.test",
      passwordHash: await hashPassword("Secret123!"),
      firstName: "Linker",
      lastName: "User",
      isActive: true,
      authProviders: ["password"],
      emailVerifiedAt: null,
    });
    const userRole = await Role.findOne({ key: "user", schoolId: null });
    await UserRole.create({
      userId: existing._id,
      roleId: userRole!._id,
      schoolId: null,
    });

    vi.mocked(verifyGoogleIdToken).mockResolvedValue({
      uid: "google-uid-link",
      email: "linker@example.test",
      emailVerified: true,
      name: "Linker User",
      picture: null,
    });

    const res = await request(await app())
      .post("/api/v1/auth/google")
      .send({ idToken: "fake-token" });

    expect(res.status).toBe(200);
    expect(res.body.data.isNewUser).toBe(false);

    const refreshed = await User.findById(existing._id).select("+passwordHash");
    expect(refreshed?.googleId).toBe("google-uid-link");
    expect(refreshed?.authProviders).toEqual(
      expect.arrayContaining(["password", "google"])
    );
    expect(refreshed?.passwordHash).not.toBeNull(); // never overwritten
    expect(refreshed?.emailVerifiedAt).not.toBeNull(); // backfilled
  });

  it("rejects unverified Google emails", async () => {
    await ensureBaseSeed();
    vi.mocked(verifyGoogleIdToken).mockRejectedValue(
      new AppError(
        "UNAUTHENTICATED",
        "Google account email is not verified.",
        401
      )
    );

    const res = await request(await app())
      .post("/api/v1/auth/google")
      .send({ idToken: "fake-token" });
    expect(res.status).toBe(401);
  });

  it("rejects requests when the idToken is missing", async () => {
    const res = await request(await app())
      .post("/api/v1/auth/google")
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("never re-activates an existing inactive account", async () => {
    await ensureBaseSeed();
    const closed = await User.create({
      email: "closed@example.test",
      passwordHash: await hashPassword("Secret123!"),
      firstName: "Closed",
      lastName: "Account",
      isActive: false,
      isPlatformUser: false,
      emailVerifiedAt: null,
    });
    vi.mocked(verifyGoogleIdToken).mockResolvedValue({
      uid: "google-uid-closed",
      email: "closed@example.test",
      emailVerified: true,
      name: "Closed Account",
      picture: null,
    });

    const res = await request(await app())
      .post("/api/v1/auth/google")
      .send({ idToken: "fake-token" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("INACTIVE_ACCOUNT");
    expect(res.headers["set-cookie"] ?? []).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/fluxlearn_access=[^;]/u)])
    );

    const after = await User.findById(closed._id);
    expect(after?.isActive).toBe(false);
    expect(after?.googleId ?? null).toBeNull(); // not linked either
  });
});

describe("OAuth redirect sign-in (Google / Facebook)", () => {
  const meta = { ip: null, userAgent: null, requestId: "test" };

  it("creates new accounts active", async () => {
    await ensureBaseSeed();
    const result = await signInWithOAuthProfile(
      {
        provider: "facebook",
        providerAccountId: "fb-new",
        email: "fresh@example.test",
        firstName: "Fresh",
        lastName: "User",
        avatarUrl: null,
      },
      meta
    );
    expect(result.user.isNewUser).toBe(true);
    expect(
      (await User.findOne({ email: "fresh@example.test" }))?.isActive
    ).toBe(true);
  });

  it("refuses an existing inactive account and leaves it inactive", async () => {
    await ensureBaseSeed();
    const closed = await User.create({
      email: "closed@example.test",
      passwordHash: null,
      authProviders: ["facebook"],
      facebookId: "fb-closed",
      firstName: "Closed",
      lastName: "Account",
      isActive: false,
      isPlatformUser: false,
      emailVerifiedAt: new Date(),
    });
    await expect(
      signInWithOAuthProfile(
        {
          provider: "facebook",
          providerAccountId: "fb-closed",
          email: "closed@example.test",
          firstName: "Closed",
          lastName: "Account",
          avatarUrl: null,
        },
        meta
      )
    ).rejects.toMatchObject({ code: "INACTIVE_ACCOUNT" });
    expect((await User.findById(closed._id))?.isActive).toBe(false);
  });
});
