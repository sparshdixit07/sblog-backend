import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import {
  createAccessToken,
  createOpaqueRefreshToken,
  hashRefreshToken,
  verifyAccessToken,
} from "../src/auth/mobile-tokens.js";

const originalSecret = process.env.MOBILE_ACCESS_TOKEN_SECRET;

beforeEach(() => {
  process.env.MOBILE_ACCESS_TOKEN_SECRET = "test-mobile-access-token-secret-32-bytes-minimum";
});

afterEach(() => {
  if (originalSecret === undefined) {
    delete process.env.MOBILE_ACCESS_TOKEN_SECRET;
  } else {
    process.env.MOBILE_ACCESS_TOKEN_SECRET = originalSecret;
  }
});

test("access token round-trips the user and session identifiers", async () => {
  const token = await createAccessToken(42, "a-session-id");

  assert.deepEqual(await verifyAccessToken(token), {
    userId: 42,
    sessionId: "a-session-id",
  });
});

test("access token rejects tampering and signing-key changes", async () => {
  const token = await createAccessToken(42, "a-session-id");
  const parts = token.split(".");
  const signature = parts[2];
  assert.ok(signature);
  parts[2] = `${signature[0] === "a" ? "b" : "a"}${signature.slice(1)}`;

  assert.equal(await verifyAccessToken(parts.join(".")), null);
  process.env.MOBILE_ACCESS_TOKEN_SECRET = "a-different-mobile-token-secret-of-32-bytes";
  assert.equal(await verifyAccessToken(token), null);
});

test("opaque refresh tokens are random and stored as one-way hashes", () => {
  const first = createOpaqueRefreshToken();
  const second = createOpaqueRefreshToken();

  assert.match(first, /^[A-Za-z0-9_-]{64}$/);
  assert.notEqual(first, second);
  assert.equal(hashRefreshToken(first).length, 64);
  assert.notEqual(hashRefreshToken(first), first);
});
