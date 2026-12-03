import test from "node:test";
import assert from "node:assert/strict";
import { signVibrateBody, verifyVibrateSignature } from "../lib/signature.mjs";

const SECRET = "whsec_test";
const BODY = '{"event":"message.received","text":"שלום"}';

test("a body signed with the secret verifies; the documented scheme is HMAC(secret, ts + '.' + raw)", async () => {
  const { createHmac } = await import("node:crypto");
  const ts = "1764756000";
  const expected = "sha256=" + createHmac("sha256", SECRET).update(`${ts}.${BODY}`).digest("hex");
  assert.equal(signVibrateBody(BODY, SECRET, ts).signature, expected);
  assert.deepEqual(verifyVibrateSignature({ rawBody: Buffer.from(BODY), timestamp: ts, signature: expected, secret: SECRET, nowSeconds: 1764756010 }), { valid: true });
});

test("a re-serialised body, a wrong secret, a stale or missing timestamp all fail", () => {
  const now = 1764756000;
  const { timestamp, signature } = signVibrateBody(BODY, SECRET, now);
  const reserialised = JSON.stringify(JSON.parse(BODY), null, 1);
  assert.equal(verifyVibrateSignature({ rawBody: reserialised, timestamp, signature, secret: SECRET, nowSeconds: now }).reason, "bad_signature");
  assert.equal(verifyVibrateSignature({ rawBody: BODY, timestamp, signature, secret: "other", nowSeconds: now }).reason, "bad_signature");
  assert.equal(verifyVibrateSignature({ rawBody: BODY, timestamp, signature, secret: SECRET, nowSeconds: now + 301 }).reason, "stale_timestamp");
  assert.equal(verifyVibrateSignature({ rawBody: BODY, timestamp, signature, secret: SECRET, nowSeconds: now + 9999, maxAgeSeconds: 0 }).valid, true);
  assert.equal(verifyVibrateSignature({ rawBody: BODY, timestamp: null, signature, secret: SECRET }).reason, "missing_headers");
  assert.equal(verifyVibrateSignature({ rawBody: BODY, timestamp, signature: "sha256=short", secret: SECRET, nowSeconds: now }).reason, "bad_signature");
});
