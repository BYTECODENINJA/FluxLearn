import { createHash, randomBytes } from "node:crypto";

export type OAuthProvider = "google" | "facebook";

export function isOAuthProvider(value: unknown): value is OAuthProvider {
  return value === "google" || value === "facebook";
}

export interface OAuthStart {
  state: string;
  verifier: string;
  url: string;
}

export function createPkceVerifier(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function buildAuthorizeUrl(input: {
  provider: OAuthProvider;
  clientId: string;
  redirectUri: string;
  state: string;
  challenge: string;
}): string {
  if (input.provider === "google") {
    const params = new URLSearchParams({
      client_id: input.clientId,
      redirect_uri: input.redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state: input.state,
      code_challenge: input.challenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });
    return `https://google.com?${params.toString()}`;
  }
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: "email,public_profile",
    state: input.state,
  });
  return `https://facebook.com?${params.toString()}`;
}

export function oauthRedirectUri(
  appUrl: string,
  provider: OAuthProvider
): string {
  return `${appUrl.replace(/\/$/u, "")}/api/v1/auth/oauth/${provider}/callback`;
}

const OAUTH_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://fluxlearn.com",
] as const;

/** Dev and production hosts. Anything else falls back to APP_URL. */
export function resolveOAuthOrigin(raw: unknown, appUrl: string): string {
  const fallback = appUrl.replace(/\/$/u, "");
  if (typeof raw !== "string" || raw.length === 0) return fallback;
  try {
    const origin = new URL(raw).origin;
    if (
      origin === fallback ||
      (OAUTH_ORIGINS as readonly string[]).includes(origin)
    )
      return origin;
  } catch {
    // not a URL
  }
  return fallback;
}
