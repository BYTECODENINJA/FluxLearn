// Browser-safe env reader. NEXT_PUBLIC_* values are inlined by Next.js at build.
//
// `??` only falls back on null/undefined. The committed .env keeps optional
// secrets as blank strings, which `??` would happily pass through. `pick()`
// normalizes "" to undefined so the defaults below actually kick in.

function pick(value: string | undefined, fallback: string): string {
  return value && value.length > 0 ? value : fallback;
}

function adsenseClient(value: string | undefined): string {
  const v = value?.trim() ?? "";
  return /^ca-pub-\d+$/.test(v) ? v : "";
}

export const env = {
  APP_NAME: pick(process.env.NEXT_PUBLIC_APP_NAME, "fluxlearn"),
  APP_URL: pick(process.env.NEXT_PUBLIC_APP_URL, "https://fluxlearn.com"),
  // Relative path - next.config.ts rewrites /api/* to the API server. Keeps
  // cookies first-party. To talk to a remote API set NEXT_PUBLIC_API_BASE_URL
  // to the full URL (and update CORS).
  API_BASE_URL: pick(process.env.NEXT_PUBLIC_API_BASE_URL, "/api/v1"),
  FIREBASE_API_KEY: pick(process.env.NEXT_PUBLIC_FIREBASE_API_KEY, ""),
  FIREBASE_AUTH_DOMAIN: pick(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, ""),
  FIREBASE_PROJECT_ID: pick(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, ""),
  FIREBASE_APP_ID: pick(process.env.NEXT_PUBLIC_FIREBASE_APP_ID, ""),
  // Google AdSense publisher ID. Set in apps/web/.env.production so only
  // production builds load ads; blank (dev) turns them off. A malformed value
  // is ignored rather than shipping a broken script tag.
  ADSENSE_CLIENT: adsenseClient(process.env.NEXT_PUBLIC_ADSENSE_CLIENT),
} as const;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    env.FIREBASE_API_KEY &&
    env.FIREBASE_AUTH_DOMAIN &&
    env.FIREBASE_PROJECT_ID &&
    env.FIREBASE_APP_ID
  );
}
