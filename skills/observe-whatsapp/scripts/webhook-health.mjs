#!/usr/bin/env node
// Are your REST-hook subscriptions alive? Flags disabled ones and recent failures.
import { request, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node webhook-health.mjs
  Lists REST-hook subscriptions (message.received, conversation.closed) with a verdict each.
  The account delivery webhook (sms.status / whatsapp.status) is configured in the app and has no API.
`;

export function assessSubscription(s, now = Date.now()) {
  const issues = [];
  if (s.status === "disabled") issues.push(`disabled (${s.disabledReason ?? "no reason"}): create it again once the endpoint answers 2xx`);
  const lastOk = s.lastDeliveredAt ? Date.parse(s.lastDeliveredAt) : null;
  const lastFail = s.lastFailureAt ? Date.parse(s.lastFailureAt) : null;
  if (lastFail && (!lastOk || lastFail > lastOk)) issues.push(`last delivery failed (${s.lastFailureAt}): check the endpoint answers 2xx within 10 s and the signature check uses this subscription's secret`);
  if (!lastOk && !lastFail && now - Date.parse(s.createdAt) > 24 * 3600 * 1000) issues.push("no delivery yet in over a day: are messages arriving on the number?");
  return { id: s.id, event: s.event, targetUrl: s.targetUrl, status: s.status, lastDeliveredAt: s.lastDeliveredAt, lastFailureAt: s.lastFailureAt, healthy: issues.length === 0, issues };
}

if (process.argv[1]?.endsWith("webhook-health.mjs")) {
  run(async () => {
    const { subscriptions } = unwrap(await request("GET", "/v1/webhooks/subscriptions"));
    return { subscriptions: subscriptions.map((s) => assessSubscription(s)) };
  }, USAGE);
}
