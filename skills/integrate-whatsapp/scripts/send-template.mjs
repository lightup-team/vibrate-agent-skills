#!/usr/bin/env node
// Send one approved template to one person. Starts a conversation or reaches someone outside the 24-hour window.
import { listArg, request, requireArg, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node send-template.mjs --number <whatsappNumberId> --template <templateId> --to <phone>
                       [--var <body value>]... [--header-var <value>]... [--button-var <value>]... [--media-url <https link>]
  Sends a REAL message and cannot be undone: confirm the text and recipient with the user first.
  --var is repeated once per {{n}} in the template body, in order.
`;

run(async (args) =>
  unwrap(
    await request("POST", "/v1/whatsapp/template/send", {
      body: {
        whatsappNumberId: requireArg(args, "number", "from numbers.mjs"),
        templateId: requireArg(args, "template", "from templates.mjs"),
        recipient: requireArg(args, "to", "phone number"),
        bodyVariables: listArg(args, "var"),
        headerVariables: listArg(args, "headerVar"),
        buttonVariables: listArg(args, "buttonVar"),
        headerMediaUrl: typeof args.mediaUrl === "string" ? args.mediaUrl : undefined,
      },
    }),
  ), USAGE);
