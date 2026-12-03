#!/usr/bin/env node
// List a number's WhatsApp templates (approved ones by default).
import { request, requireArg, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node templates.mjs --number <whatsappNumberId> [--status APPROVED|PENDING|REJECTED|PAUSED|DISABLED|all] [--header-type TEXT|IMAGE|VIDEO|DOCUMENT|NONE]
  Templates of the number's WhatsApp Business Account. Default --status APPROVED (the only sendable ones).
  Count the {{n}} placeholders in bodyText: send-template.mjs needs exactly that many --var values.
`;

run(async (args) => {
  const status = args.status === "all" ? undefined : (args.status || "APPROVED");
  return unwrap(
    await request("GET", "/v1/whatsapp/templates", {
      query: { whatsappNumberId: requireArg(args, "number", "from numbers.mjs"), status, headerType: args.headerType },
    }),
  );
}, USAGE);
