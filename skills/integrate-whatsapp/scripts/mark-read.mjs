#!/usr/bin/env node
// Blue ticks on an incoming message, optionally with "typing..." while your agent writes.
import { request, requireArg, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node mark-read.mjs --message <wamid of an INCOMING message> [--typing]
  --typing shows "typing..." to the customer for up to ~25 s or until your next message.
`;

run(async (args) =>
  unwrap(
    await request("POST", `/v1/whatsapp/messages/${encodeURIComponent(requireArg(args, "message"))}/read`, {
      body: { typing: args.typing === true },
    }),
  ), USAGE);
