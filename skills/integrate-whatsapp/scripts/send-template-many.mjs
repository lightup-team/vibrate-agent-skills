#!/usr/bin/env node
// Send one approved template to up to 2,000 people, each with their own variables.
import { readJsonArg, request, requireArg, run, unwrap, VibrateError } from "./lib/vibrate.mjs";

const USAGE = `
node send-template-many.mjs --number <whatsappNumberId> --template <templateId> --file recipients.json [--media-url <https link>]
  recipients.json: [{ "recipient": "0501234567", "name": "Dana", "bodyVariables": ["Dana", "ORD-1"] }, ...]  (max 2,000)
  Sends REAL messages: confirm with the user first. Always read "rejected" in the answer.
  No retry protection: after a timeout, check batch-status.mjs before sending anything again.
`;

run(async (args) => {
  const recipients = await readJsonArg(args);
  if (!Array.isArray(recipients) || recipients.length === 0) {
    throw new VibrateError("--file (or --json) must hold a non-empty JSON array of recipients", { code: "USAGE" });
  }
  return unwrap(
    await request("POST", "/v1/whatsapp/template/sendMany", {
      body: {
        whatsappNumberId: requireArg(args, "number"),
        templateId: requireArg(args, "template"),
        recipients,
        headerMediaUrl: typeof args.mediaUrl === "string" ? args.mediaUrl : undefined,
      },
      timeoutMs: 120_000,
    }),
  );
}, USAGE);
