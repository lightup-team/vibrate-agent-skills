#!/usr/bin/env node
// List the WhatsApp numbers this key can use. `id` is the whatsappNumberId a chatbot is created on.
import { request, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node numbers.mjs
  Lists the WhatsApp numbers the key can use: id (= whatsappNumberId), phoneNumber, displayName, status.
`;

run(async () => unwrap(await request("GET", "/v1/whatsapp/numbers")), USAGE);
