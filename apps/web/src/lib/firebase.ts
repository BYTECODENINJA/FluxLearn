// Firebase Web SDK singleton - used only for Google sign-in.
//
// All Firebase imports happen lazily inside startGoogleSignIn so the SDK is
// excluded from the marketing-route bundle. The function returns the ID token
// to hand off to POST /auth/google; nothing else about Firebase persists.

import { env, isFirebaseConfigured } from "./env";

export class GoogleSignInUnavailableError extends Error {
  constructor() {
    super("Google sign-in is not configured on this site.");
    this.name = "GoogleSignInUnavailableError";
  }
}

export class GoogleSignInCancelledError extends Error {
  constructor() {
    super("Google sign-in was cancelled.");
    this.name = "GoogleSignInCancelledError";
  }
}

interface FirebaseAppLike {
  options: { projectId?: string };
}

let cachedApp: FirebaseAppLike | null = null;

async function getFirebaseApp(): Promise<FirebaseAppLike> {
  if (cachedApp) return cachedApp;
  if (!isFirebaseConfigured()) throw new GoogleSignInUnavailableError();
  const { initializeApp, getApps, getApp } = await import("firebase/app");
  const existing = getApps();
  cachedApp =
    existing.length > 0
      ? (getApp() as FirebaseAppLike)
      : (initializeApp({
          apiKey: env.FIREBASE_API_KEY,
          authDomain: env.FIREBASE_AUTH_DOMAIN,
          projectId: env.FIREBASE_PROJECT_ID,
          appId: env.FIREBASE_APP_ID,
        }) as FirebaseAppLike);
  return cachedApp;
}

export async function startGoogleSignIn(): Promise<{ idToken: string }> {
  await getFirebaseApp();
  const { getAuth, GoogleAuthProvider, signInWithPopup } =
    await import("firebase/auth");
  const provider = new GoogleAuthProvider();
  // We only need the ID token; suppress account-chooser caching so users on
  // shared machines can pick a different account on re-sign-in.
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const result = await signInWithPopup(getAuth(), provider);
    const idToken = await result.user.getIdToken();
    return { idToken };
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    if (
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request" ||
      code === "auth/user-cancelled"
    ) {
      throw new GoogleSignInCancelledError();
    }
    throw err;
  }
}

// After a successful API exchange we don't need the Firebase client session.
// Sign out so the next click goes through the account picker cleanly.
export async function signOutFromFirebase(): Promise<void> {
  if (!cachedApp) return;
  const { getAuth, signOut } = await import("firebase/auth");
  try {
    await signOut(getAuth());
  } catch {
    /* best-effort */
  }
}
