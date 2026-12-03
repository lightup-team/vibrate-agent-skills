#!/usr/bin/env node
// REST hooks: subscribe your HTTPS endpoint to incoming WhatsApp messages / closed conversations.
import { request, requireArg, run, unwrap, VibrateError } from "./lib/vibrate.mjs";

const USAGE = `
node webhooks.mjs list
node webhooks.mjs create --event message.received|conversation.closed --url https://your.server/vibrate [--source my-agent]
node webhooks.mjs delete --id <subscriptionId>
node webhooks.mjs sample --event message.received
  create prints the subscription's signing "secret" ONCE. Do not echo it into chat or logs:
  pass --secret-file <path> to write it to an owner-only file instead, then load it as VIBRATE_WEBHOOK_SECRET.
`;

const EVENTS = new Set(["message.received", "conversation.closed"]);

run(async (args) => {
  const [command] = args._;
  if (command === "list") return unwrap(await request("GET", "/v1/webhooks/subscriptions"));
  if (command === "sample") {
    return unwrap(await request("GET", "/v1/webhooks/sample", { query: { event: requireArg(args, "event") } }));
  }
  if (command === "delete") {
    return unwrap(await request("DELETE", `/v1/webhooks/subscriptions/${encodeURIComponent(requireArg(args, "id"))}`));
  }
  if (command === "create") {
    const event = requireArg(args, "event");
    if (!EVENTS.has(event)) throw new VibrateError(`--event must be one of ${[...EVENTS].join(", ")}`, { code: "USAGE" });
    const created = unwrap(
      await request("POST", "/v1/webhooks/subscriptions", {
        body: { event, targetUrl: requireArg(args, "url"), ...(typeof args.source === "string" ? { source: args.source } : {}) },
      }),
    );
    if (typeof args.secretFile === "string" && created?.secret) {
      const { writeFile, chmod } = await import("node:fs/promises");
      await writeFile(args.secretFile, `${created.secret}\n`, { mode: 0o600 });
      await chmod(args.secretFile, 0o600).catch(() => {});
      return { ...created, secret: `written to ${args.secretFile}` };
    }
    return created;
  }
  throw new VibrateError("Pick a command: list, create, delete or sample", { code: "USAGE" });
}, USAGE, { positionals: 1 });
