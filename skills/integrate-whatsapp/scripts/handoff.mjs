#!/usr/bin/env node
// Hand a conversation to the team (optionally a rep group), or close it, or list the rep groups.
import { request, requireArg, run, unwrap, VibrateError } from "./lib/vibrate.mjs";

const USAGE = `
node handoff.mjs groups
node handoff.mjs to-team --conversation <conversationId> [--group <groupId>] [--reason "Wants a refund"]
node handoff.mjs close --conversation <conversationId> [--closing-message "Thanks, have a good day"]
  to-team: assigned to the rep group (a published chatbot stays out), or back to the account's inbox
           without --group. Tell the customer a person will continue FIRST, then stop replying.
  close:   like closing in the Vibrate inbox (conversation.closed webhook with closedBy "api",
           satisfaction survey when on). A new customer message reopens it.
`;

run(async (args) => {
  const [command] = args._;
  if (command === "groups") return unwrap(await request("GET", "/v1/whatsapp/groups"));
  const id = encodeURIComponent(requireArg(args, "conversation", "from conversations.mjs"));
  if (command === "to-team") {
    return unwrap(
      await request("POST", `/v1/whatsapp/conversations/${id}/handoff`, {
        body: {
          ...(typeof args.group === "string" ? { groupId: args.group } : {}),
          ...(typeof args.reason === "string" ? { reason: args.reason } : {}),
        },
      }),
    );
  }
  if (command === "close") {
    return unwrap(
      await request("POST", `/v1/whatsapp/conversations/${id}/close`, {
        body: typeof args.closingMessage === "string" ? { closingMessage: args.closingMessage } : {},
      }),
    );
  }
  throw new VibrateError("Pick a command: groups, to-team or close", { code: "USAGE" });
}, USAGE, { positionals: 1 });
