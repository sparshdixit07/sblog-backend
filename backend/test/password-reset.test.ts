import assert from "node:assert/strict";
import { test } from "node:test";

import { isUsablePasswordResetToken } from "../src/auth/password-reset.js";

const now = new Date("2026-12-02T10:00:00.000Z");

test("password reset token must be unused, unexpired, and belong to an active Writer", () => {
  assert.equal(
    isUsablePasswordResetToken(
      {
        role: "writer",
        is_active: true,
        used_at: null,
        expires_at: new Date("2026-12-02T10:30:00.000Z"),
      },
      now,
    ),
    true,
  );
  assert.equal(isUsablePasswordResetToken(null, now), false);
  assert.equal(
    isUsablePasswordResetToken(
      {
        role: "writer",
        is_active: true,
        used_at: null,
        expires_at: now,
      },
      now,
    ),
    false,
  );
  assert.equal(
    isUsablePasswordResetToken(
      {
        role: "writer",
        is_active: true,
        used_at: new Date("2026-12-02T09:00:00.000Z"),
        expires_at: new Date("2026-12-02T10:30:00.000Z"),
      },
      now,
    ),
    false,
  );
  for (const role of ["admin", "reader"]) {
    assert.equal(
      isUsablePasswordResetToken(
        {
          role,
          is_active: true,
          used_at: null,
          expires_at: new Date("2026-12-02T10:30:00.000Z"),
        },
        now,
      ),
      false,
    );
  }
  assert.equal(
    isUsablePasswordResetToken(
      {
        role: "writer",
        is_active: false,
        used_at: null,
        expires_at: new Date("2026-12-02T10:30:00.000Z"),
      },
      now,
    ),
    false,
  );
});
