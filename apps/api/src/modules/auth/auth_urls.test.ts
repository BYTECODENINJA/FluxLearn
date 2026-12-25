import { describe, expect, it } from "vitest";
import {
  buildAuthorizeUrl,
  createPkceVerifier,
  oauthRedirectUri,
  resolveOAuthOrigin,
} from "./oauth_urls.js";

describe("oauth urls", () => {
  it("builds a Google authorize URL with PKCE", () => {
    const { verifier, challenge } = createPkceVerifier();
    expect(verifier.length).toBeGreaterThan(20);
    expect(challenge).not.toBe(verifier);
    const url = new URL(
      buildAuthorizeUrl({
        provider: "google",
        clientId: "client",
        redirectUri: oauthRedirectUri("http://localhost:3000", "google"),
        state: "state",
        challenge,
      })
    );
    expect(url.origin).toBe("https://google.com");
    expect(url.searchParams.get("code_challenge")).toBe(challenge);
    expect(url.searchParams.get("redirect_uri")).toBe(
      "http://localhost:3000/api/v1/auth/oauth/google/callback"
    );
  });

  it("builds a Facebook authorize URL", () => {
    const url = new URL(
      buildAuthorizeUrl({
        provider: "facebook",
        clientId: "fb",
        redirectUri: oauthRedirectUri("https://fluxlearn.com", "facebook"),
        state: "abc",
        challenge: "unused",
      })
    );
    expect(url.hostname).toBe("facebook.com");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://fluxlearn.com/api/v1/auth/oauth/facebook/callback"
    );
    expect(url.searchParams.get("scope")).toBe("email,public_profile");
  });

  it("keeps localhost and the production host, and drops any other origin", () => {
    expect(
      resolveOAuthOrigin("http://localhost:3000", "https://fluxlearn.com")
    ).toBe("http://localhost:3000");
    expect(
      resolveOAuthOrigin("https://fluxlearn.com/login", "http://localhost:3000")
    ).toBe("https://fluxlearn.com");
    expect(
      resolveOAuthOrigin("https://evil.example", "http://localhost:3000")
    ).toBe("http://localhost:3000");
    expect(resolveOAuthOrigin(undefined, "https://fluxlearn.com")).toBe(
      "https://fluxlearn.com"
    );
  });
});
