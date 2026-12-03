#!/usr/bin/env node
// Health check of every WhatsApp number this key can use, with the problems spelled out.
import { request, run, unwrap } from "./lib/vibrate.mjs";

const USAGE = `
node health.mjs
  For each number: status, token, Meta quality rating and messaging tier, plus "issues" in plain words.
  Exit code stays 0; read "healthy" per number.
`;

/** Meta's 24-hour unique-recipient tiers, for a readable limit. */
const TIER_LIMIT = { TIER_50: 50, TIER_250: 250, TIER_1K: 1000, TIER_10K: 10000, TIER_100K: 100000, TIER_UNLIMITED: Infinity };

export function assessNumber(n) {
  const issues = [];
  if (n.status !== "active") {
    issues.push(
      n.status === "pending" || n.status === "pendingAdmin"
        ? "not live yet: connection or approval still pending in the Vibrate app"
        : `number is ${n.status}: it cannot send; reconnect it in the Vibrate app (WhatsApp > Numbers)`,
    );
  }
  if (n.tokenStatus && n.tokenStatus !== "valid") {
    issues.push(`Meta access token is ${n.tokenStatus}: sends will fail until the number is reconnected in the app`);
  }
  if (n.qualityRating === "RED") issues.push("quality rating RED: customers block or report these messages; Meta may lower the tier or restrict the number");
  else if (n.qualityRating === "YELLOW") issues.push("quality rating YELLOW: watch template content and who receives it");
  const limit = TIER_LIMIT[n.messagingLimitTier];
  return {
    id: n.id,
    phoneNumber: n.phoneNumber,
    displayName: n.displayName ?? null,
    status: n.status,
    tokenStatus: n.tokenStatus ?? null,
    qualityRating: n.qualityRating ?? null,
    messagingLimitTier: n.messagingLimitTier ?? null,
    dailyBusinessInitiatedLimit: limit === undefined ? null : limit === Infinity ? "unlimited" : limit,
    isShared: Boolean(n.isShared),
    healthy: issues.length === 0,
    issues,
  };
}

if (process.argv[1]?.endsWith("health.mjs")) {
  run(async () => {
    const { numbers } = unwrap(await request("GET", "/v1/whatsapp/numbers"));
    const assessed = numbers.map(assessNumber);
    return {
      checkedAt: new Date().toISOString(),
      numbers: assessed,
      summary: assessed.length === 0 ? "No WhatsApp numbers on this key" : `${assessed.filter((n) => n.healthy).length} of ${assessed.length} healthy`,
    };
  }, USAGE);
}
