// Access-token JWTs via jose (HS256). Refresh tokens are opaque random strings
// stored hashed in `refresh_tokens` - see services/auth/refresh.service.ts.

import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { randomBytes, createHash } from "node:crypto";
import { loadServerEnv } from "@fluxlearn/config/server";
import { AppError } from "./envelope.js";

const TEXT_ENCODER = new TextEncoder();

function accessSecret(): Uint8Array {
  const env = loadServerEnv();
  const s = env.JWT_ACCESS_SECRET;
  if (!s)
    throw new AppError("INTERNAL_ERROR", "JWT_ACCESS_SECRET is not set", 500);
  return TEXT_ENCODER.encode(s);
}

export interface AccessTokenClaims extends JWTPayload {
  sub: string; // userId
  sid: string | null; // active schoolId (or null for super_admin sessions)
  rol: string; // primary role
  jti: string;
}

export async function signAccessToken(
  claims: Omit<AccessTokenClaims, "iat" | "exp" | "jti">
): Promise<string> {
  const env = loadServerEnv();
  const jti = randomBytes(16).toString("hex");
  return new SignJWT({ ...claims, jti })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setIssuer("fluxlearn")
    .setAudience("fluxlearn.web")
    .setExpirationTime(env.JWT_ACCESS_TTL)
    .sign(accessSecret());
}

export async function verifyAccessToken(
  token: string
): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, accessSecret(), {
    issuer: "fluxlearn",
    audience: "fluxlearn.web",
  });
  return payload as AccessTokenClaims;
}

// Opaque refresh token - base64url of 64 random bytes. Stored hashed.
export function generateRefreshToken(): { token: string; hash: string } {
  const token = randomBytes(64).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateSingleUseToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export function hashSingleUseToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Converts a TTL string (e.g. "15m", "7d", "1h", "30s", "1000ms") or number into milliseconds.
 */
export function ttlToMs(ttl: string | number): number {
  if (typeof ttl === "number") {
    return ttl;
  }
  const match = ttl
    .trim()
    .match(
      /^(\d+(?:\.\d+)?)\s*(ms|s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|week|weeks|y|year|years)?$/i
    );
  if (!match || !match[1]) {
    throw new Error(`Invalid TTL format: "${ttl}"`);
  }
  const value = parseFloat(match[1]);
  const unit = match[2]?.toLowerCase();
  switch (unit) {
    case "ms":
      return Math.round(value);
    case "s":
    case "sec":
    case "secs":
    case "second":
    case "seconds":
      return Math.round(value * 1_000);
    case "m":
    case "min":
    case "mins":
    case "minute":
    case "minutes":
      return Math.round(value * 60 * 1_000);
    case "h":
    case "hr":
    case "hrs":
    case "hour":
    case "hours":
      return Math.round(value * 60 * 60 * 1_000);
    case "d":
    case "day":
    case "days":
      return Math.round(value * 24 * 60 * 60 * 1_000);
    case "w":
    case "week":
    case "weeks":
      return Math.round(value * 7 * 24 * 60 * 60 * 1_000);
    case "y":
    case "year":
    case "years":
      return Math.round(value * 365 * 24 * 60 * 60 * 1_000);
    default:
      return Math.round(value);
  }
}
