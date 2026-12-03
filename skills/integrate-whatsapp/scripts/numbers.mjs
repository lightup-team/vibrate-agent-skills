#!/usr/bin/env node
// List the WhatsApp numbers this key can use. `id` is the whatsappNumberId every other call takes.
import { request, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node numbers.mjs
  Lists the WhatsApp numbers the key can use: id (= whatsappNumberId), phoneNumber,
  displayName, qualityRating, messagingLimitTier, status, tokenStatus, isShared.
`;

run(async () => unwrap(await request("GET", "/v1/whatsapp/numbers")), USAGE);
