#!/usr/bin/env node
// Why did a template batch fail? Reads every failed row and groups them by Meta error code, with what to do.
import { request, requireArg, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node triage-batch.mjs --batch <batchId> [--max-pages 20]
  Groups failed recipients by Meta error code (from the row's "(#code)" text) and explains each group.
  See references/meta-error-codes.md for the full list.
`;

const EXPLAIN = {
  "131026": "Undeliverable: not on WhatsApp, an old app version, or blocked the business. Do not retry; use SMS.",
  "131047": "Outside the 24-hour window: only a template can be sent.",
  "131049": "Meta's per-user marketing limit: this person got too many marketing messages lately. Retry in a day or two; not a fault of yours.",
  "131056": "Too many messages to the same person too fast. Slow down for this recipient.",
  "130429": "Throughput limit of the number. Spread the send out.",
  "131048": "Spam rate limit: quality problems. Review the template and the audience.",
  "131042": "Meta billing problem on the WhatsApp Business account: fix the payment method in Meta Business Manager.",
  "131031": "The WhatsApp Business account is locked by Meta.",
  "132000": "Variable count does not match the template.",
  "132001": "Template missing for this language, or deleted.",
  "132015": "Template paused by Meta for low quality.",
  "132016": "Template disabled by Meta.",
  "131052": "WhatsApp could not download the header media: make the link public and the format allowed.",
  "190": "The number's Meta token expired: reconnect the number in the Vibrate app.",
};

export function metaCodeOf(error) {
  const match = String(error ?? "").match(/\(#(\d{1,6})\)/) ?? String(error ?? "").match(/\b(1[0-9]{5}|190|10|200)\b/);
  return match ? match[1] : "unknown";
}

export function groupFailures(items) {
  const groups = new Map();
  for (const item of items) {
    const code = metaCodeOf(item.error);
    const group = groups.get(code) ?? { code, count: 0, explanation: EXPLAIN[code] ?? null, sampleError: item.error ?? null, recipients: [] };
    group.count += 1;
    if (group.recipients.length < 20) group.recipients.push(item.recipient);
    groups.set(code, group);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

if (process.argv[1]?.endsWith("triage-batch.mjs")) {
  run(async (args) => {
    const batchId = encodeURIComponent(requireArg(args, "batch"));
    const maxPages = Number(args.maxPages ?? 20);
    const failed = [];
    let header = null;
    for (let page = 1; page <= maxPages; page++) {
      const data = unwrap(await request("GET", `/v1/whatsapp/template/batch/${batchId}`, { query: { status: "failed", limit: 500, page } }));
      header ??= data;
      failed.push(...data.items);
      if (data.items.length < 500) break;
    }
    return {
      batchId: header.batchId,
      status: header.status,
      totalCount: header.totalCount,
      sentCount: header.sentCount,
      deliveredCount: header.deliveredCount,
      readCount: header.readCount,
      failedCount: header.failedCount,
      failuresByCode: groupFailures(failed),
    };
  }, USAGE);
}
