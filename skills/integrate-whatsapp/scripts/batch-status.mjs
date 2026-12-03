#!/usr/bin/env node
// Per-recipient status of a sendMany / sendBulk batch.
import { request, requireArg, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node batch-status.mjs --batch <batchId> [--status pending|sent|delivered|read|failed] [--limit 100] [--page 1]
`;

run(async (args) =>
  unwrap(
    await request("GET", `/v1/whatsapp/template/batch/${encodeURIComponent(requireArg(args, "batch"))}`, {
      query: { status: args.status, limit: args.limit, page: args.page },
    }),
  ), USAGE);
