// Firebase Admin SDK - used only to verify Google ID tokens posted to
// POST /auth/google..
//
// All three of FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY
// must be set together. If any is missing we treat Google sign-in as disabled
// (the endpoint returns 503 OAUTH_DISABLED). This lets local dev run without
// Firebase credentials.
//
// The SDK is loaded lazily, on the first sign-in through this endpoint, not
// when the API starts. firebase-admin pulls in jwks-rsa, which require()s the
// ESM-only `jose`; some serverless runtimes (Vercel's function loader) refuse
// that, and a top-level import would take the whole API down at boot.

import { loadServerEnv } from "@fluxlearn/config/server";
import type * as FirebaseAppSdk from "firebase-admin/app";
import type * as FirebaseAuthSdk from "firebase-admin/auth";
import type { App } from "firebase-admin/app";
import type { Auth, DecodedIdToken } from "firebase-admin/auth";
import { AppError } from "../utils/envelope.js";

let cachedApp: App | null = null;
let cachedAuth: Auth | null = null;

export function isGoogleSignInEnabled(): boolean {
  const env = loadServerEnv();
  return Boolean(
    env.FIREBASE_PROJECT_ID &&
    env.FIREBASE_CLIENT_EMAIL &&
    env.FIREBASE_PRIVATE_KEY
  );
}

async function getFirebaseAuth(): Promise<Auth> {
  if (cachedAuth) return cachedAuth;
  const env = loadServerEnv();
  if (
    !env.FIREBASE_PROJECT_ID ||
    !env.FIREBASE_CLIENT_EMAIL ||
    !env.FIREBASE_PRIVATE_KEY
  ) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Google sign-in is not configured on this server.",
      503
    );
  }
  let sdk: [typeof FirebaseAppSdk, typeof FirebaseAuthSdk];
  try {
    sdk = await Promise.all([
      import("firebase-admin/app"),
      import("firebase-admin/auth"),
    ]);
  } catch {
    throw new AppError(
      "INTERNAL_ERROR",
      "Google sign-in is unavailable on this server.",
      503
    );
  }
  const [{ initializeApp, cert, getApps }, { getAuth }] = sdk;
  if (!cachedApp) {
    // getApps() guards against re-initialization in dev where tsx restarts
    // can re-execute module-level code.
    const existing = getApps();
    cachedApp =
      existing[0] ??
      initializeApp({
        credential: cert({
          projectId: env.FIREBASE_PROJECT_ID,
          clientEmail: env.FIREBASE_CLIENT_EMAIL,
          privateKey: env.FIREBASE_PRIVATE_KEY,
        }),
        projectId: env.FIREBASE_PROJECT_ID,
      });
  }
  cachedAuth = getAuth(cachedApp);
  return cachedAuth;
}

export interface VerifiedGoogleIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

export async function verifyGoogleIdToken(idToken: string): Promise<any> {
  // Configuration / SDK problems surface as 503, not as a bad token.
  const auth = await getFirebaseAuth();
  let decoded: DecodedIdToken;
  try {
    // checkRevoked=true makes verifyIdToken hit the Auth backend to confirm
    // the token hasn't been revoked. Adds one network call per sign-in but
    // catches stolen-token replay.
    decoded = await auth.verifyIdToken(idToken, true);
  } catch {
    throw new AppError(
      "UNAUTHENTICATED",
      "Google sign-in token is invalid or expired.",
      401
    );
  }

  if (decoded.firebase.sign_in_provider !== "google.com") {
    throw new AppError(
      "UNAUTHENTICATED",
      "Only Google sign-in is supported via this endpoint.",
      401
    );
  }
  if (!decoded.email) {
    throw new AppError(
      "UNAUTHENTICATED",
      "Google account has no email address.",
      401
    );
  }
  if (!decoded.email_verified) {
    throw new AppError(
      "UNAUTHENTICATED",
      "Google account email is not verified.",
      401
    );
  }

  return {
    uid: decoded.uid,
    email: decoded.email.toLowerCase(),
    emailVerified: Boolean(decoded.email_verified),
    name: typeof decoded.name === "string" ? decoded.name : null,
    picture: typeof decoded.picture === "string" ? decoded.picture : null,
  };
}
