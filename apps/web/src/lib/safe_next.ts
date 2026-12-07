// `?next=` handling for the sign-in round trip. Only same-origin relative
// paths are honoured (prevents open redirects via `?next=https://evil/…` or
// protocol-relative `//evil`); the query string and hash are kept, so links
// that carry a token (e.g. /admin-transfer?token=…) survive sign-in.

const PROBE_ORIGIN = "https://next.invalid";

export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  // Browsers treat "\" like "/" in URLs, so "/\evil.example" is "//evil.example".
  // Control characters are stripped by URL parsers and can hide the same trick.
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (ch === "\\" || code < 0x20 || code === 0x7f) return null;
  }
  let url: URL;
  try {
    url = new URL(raw, PROBE_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PROBE_ORIGIN) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The current location as a `?next=` value: path + query + hash. */
export function currentNextPath(location: {
  pathname: string;
  search: string;
  hash: string;
}) {
  return `${location.pathname}${location.search}${location.hash}`;
}

/** `/login?next=…` for the given location (falls back to plain /login). */
export function loginHref(next: string | null | undefined): string {
  const safe = safeNextPath(next);
  return safe ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}
