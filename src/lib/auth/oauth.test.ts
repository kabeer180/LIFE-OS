import { describe, expect, it } from "vitest";
import { googleEnabledIn, nameFromMetadata, oauthCallbackUrl, safeNext } from "./oauth";

describe("oauth helpers", () => {
  it("keeps same-site paths and rejects everything else", () => {
    expect(safeNext("/tasks?view=today")).toBe("/tasks?view=today");
    expect(safeNext("//evil.example")).toBe("/home");
    expect(safeNext("/\\evil.example")).toBe("/home");
    expect(safeNext("https://evil.example")).toBe("/home");
    expect(safeNext(null)).toBe("/home");
  });

  it("rejects paths a browser would turn into another site", () => {
    // Browsers drop tabs and newlines and read "\\" as "/", so these all mean //evil.example.
    expect(safeNext("/\t/evil.example")).toBe("/home");
    expect(safeNext("/\n/evil.example")).toBe("/home");
    expect(safeNext("\\/evil.example")).toBe("/home");
    expect(safeNext(`/${"a".repeat(2001)}`)).toBe("/home");
    expect(safeNext("/plan?date=2026-12-12#top")).toBe("/plan?date=2026-12-12#top");
  });

  it("builds a callback URL on the current origin", () => {
    const url = new URL(oauthCallbackUrl("https://lifeos.example", "/notes"));
    expect(url.origin).toBe("https://lifeos.example");
    expect(url.pathname).toBe("/auth/callback");
    expect(url.searchParams.get("next")).toBe("/notes");
    expect(url.searchParams.get("via")).toBe("google");
  });

  it("never lets next point off-site", () => {
    const url = new URL(oauthCallbackUrl("https://lifeos.example", "//evil.example"));
    expect(url.searchParams.get("next")).toBe("/home");
  });

  it("reads the Google flag from auth settings", () => {
    expect(googleEnabledIn({ external: { google: true, email: true } })).toBe(true);
    expect(googleEnabledIn({ external: { google: false } })).toBe(false);
    expect(googleEnabledIn({ external: {} })).toBe(false);
    expect(googleEnabledIn(null)).toBe(false);
    expect(googleEnabledIn("oops")).toBe(false);
  });

  it("takes the name Google shared, trimmed", () => {
    expect(nameFromMetadata({ full_name: "  Ada Lovelace " })).toBe("Ada Lovelace");
    expect(nameFromMetadata({ name: "Ada" })).toBe("Ada");
    expect(nameFromMetadata({ display_name: "Kai", full_name: "Kai Other" })).toBe("Kai");
    expect(nameFromMetadata({ full_name: "   " })).toBeNull();
    expect(nameFromMetadata(undefined)).toBeNull();
  });
});
