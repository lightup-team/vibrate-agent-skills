#!/usr/bin/env node
// Check a captured webhook delivery offline: is X-Vibrate-Signature valid for this raw body and secret?
import { readFile } from "node:fs/promises";
import { verifyVibrateSignature } from "./lib/signature.mjs";
import { requireArg, run } from "./lib/vibrate.mjs";

const USAGE = `
node verify-signature.mjs --body raw-body.json --timestamp <X-Vibrate-Timestamp> --signature <X-Vibrate-Signature> [--max-age 300]
  The secret is read from VIBRATE_WEBHOOK_SECRET. --body must be the RAW bytes as received.
  --max-age 0 skips the freshness check (for an old capture).
`;

run(async (args) => {
  const secret = process.env.VIBRATE_WEBHOOK_SECRET;
  if (!secret) throw new Error("Set VIBRATE_WEBHOOK_SECRET to the webhook or subscription secret");
  const raw = await readFile(requireArg(args, "body"));
  const maxAge = args.maxAge === undefined ? 300 : Number(args.maxAge);
  return verifyVibrateSignature({
    rawBody: raw,
    timestamp: requireArg(args, "timestamp"),
    signature: requireArg(args, "signature"),
    secret,
    maxAgeSeconds: maxAge,
  });
}, USAGE);
