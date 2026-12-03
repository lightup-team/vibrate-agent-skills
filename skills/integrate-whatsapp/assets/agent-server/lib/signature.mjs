// Verify a Vibrate webhook / REST-hook delivery. Zero dependencies.
//
// SOURCE OF TRUTH: vibrate-agent-skills/lib/signature.mjs (copied into skills
// by sync-lib.mjs; the tests fail when a copy drifts).
//
// Scheme (Vibrate API reference, section 5):
//   X-Vibrate-Timestamp: unix seconds when the request was signed
//   X-Vibrate-Signature: "sha256=" + hex(HMAC-SHA256(secret, timestamp + "." + rawBody))
// The HMAC covers the RAW request bytes: parse JSON only after verifying.

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * @param {{ rawBody: Buffer | string, timestamp: string | null | undefined, signature: string | null | undefined,
 *           secret: string, maxAgeSeconds?: number, nowSeconds?: number }} input
 *   maxAgeSeconds: reject older (or future) timestamps; 0 disables the check. Default 300.
 * @returns {{ valid: boolean, reason?: "missing_headers" | "stale_timestamp" | "bad_signature" }}
 */
export function verifyVibrateSignature({ rawBody, timestamp, signature, secret, maxAgeSeconds = 300, nowSeconds }) {
  if (!timestamp || !signature || !secret) return { valid: false, reason: "missing_headers" };
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return { valid: false, reason: "missing_headers" };
  const now = nowSeconds ?? Math.floor(Date.now() / 1000);
  if (maxAgeSeconds > 0 && Math.abs(now - ts) > maxAgeSeconds) return { valid: false, reason: "stale_timestamp" };

  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8");
  const expected = `sha256=${createHmac("sha256", secret)
    .update(Buffer.concat([Buffer.from(`${timestamp}.`, "utf8"), body]))
    .digest("hex")}`;
  const given = Buffer.from(String(signature), "utf8");
  const wanted = Buffer.from(expected, "utf8");
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return { valid: false, reason: "bad_signature" };
  return { valid: true };
}

/** Sign a body the way Vibrate does (for tests and local simulations). */
export function signVibrateBody(rawBody, secret, timestamp = Math.floor(Date.now() / 1000)) {
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8");
  const signature = `sha256=${createHmac("sha256", secret)
    .update(Buffer.concat([Buffer.from(`${timestamp}.`, "utf8"), body]))
    .digest("hex")}`;
  return { timestamp: String(timestamp), signature };
}
