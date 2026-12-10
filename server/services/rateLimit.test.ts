import { beforeEach, describe, expect, it } from "vitest";
import { check, resetRateLimits } from "./rateLimit";

// Fixed-window semantics, tested directly so the cost of a regression — a
// public endpoint that can be hammered without bound — is caught in CI, not in
// prod logs. The tRPC middleware is a thin wrapper over these two decisions.
describe("rateLimit.check (fixed window)", () => {
  beforeEach(() => resetRateLimits());

  it("allows up to the limit within a window", () => {
    for (let i = 0; i < 3; i++) {
      const d = check("k", 3, 60_000, 1_000);
      expect(d.ok).toBe(true);
      expect(d.remaining).toBe(2 - i);
    }
    const blocked = check("k", 3, 60_000, 2_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBe(60_000 - 1_000);
  });

  it("resets once the window has elapsed", () => {
    check("k", 1, 60_000, 1_000);
    // 61s later the old bucket is expired and a new one starts.
    const after = check("k", 1, 60_000, 1_000 + 61_000);
    expect(after.ok).toBe(true);
    expect(after.remaining).toBe(0);
  });

  it("keeps counters independent per key", () => {
    expect(check("a", 1, 60_000, 1_000).ok).toBe(true);
    expect(check("b", 1, 60_000, 1_000).ok).toBe(true);
    expect(check("a", 1, 60_000, 2_000).ok).toBe(false);
    expect(check("b", 1, 60_000, 2_000).ok).toBe(false);
  });

  it("returns 0 remaining when blocked", () => {
    check("k", 1, 60_000, 1_000);
    const blocked = check("k", 1, 60_000, 2_000);
    expect(blocked.remaining).toBe(0);
  });
});