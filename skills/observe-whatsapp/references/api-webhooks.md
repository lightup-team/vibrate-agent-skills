<!-- Generated from https://www.vibrate.co.il/vibrate-api-skill.md (version 2026-12-03), topic "webhooks". Do not edit by hand: run scripts/export-agent-skill-references.ts in vibrate-next. -->
## 5. SMS delivery webhook (push delivery reports)

Optional, per account. When configured, Vibrate POSTs a signed JSON event to your HTTPS endpoint each time a message's status changes, so you do not have to poll. SMS events flow as soon as a URL is saved; WhatsApp status events use the same URL, secret, headers and signature but are a separate opt-in switch (see "WhatsApp status events" at the end of this section).

**Setup (web app, not API):** **SMS → Logs → Webhook** (`https://www.vibrate.co.il/sms/logs`) or **WhatsApp → API & Webhooks** (`https://www.vibrate.co.il/whatsapp/developers`); both edit the same URL and secret. A sub-account can have its own URL and secret (**General → Sub-accounts → Webhook**); its messages go there, or to the account's webhook when it has none. Enter an HTTPS URL; the app generates a signing secret (copy it when shown; it can be regenerated, which invalidates the old one). Use **Send test event** to receive a sample event (its `messageId` starts with `test_`). Plain `http://`, localhost, private/link-local IPs and `.local`/`.internal` hosts are rejected. Clearing the URL turns the feature off. There is no API to read or change this config.

**Which events are pushed:** every status transition driven by a carrier delivery receipt or a dispatch failure - in practice `sent`, `delivered` and `failed`. `queued` / `in_progress` are visible through the API only. Code defensively: `status` is always one of the five canonical values from section 3. Events cover messages from every send path on the account (`/send`, `/sendBulk`, campaign runs and sends made in the web app). WhatsApp has its own opt-in event, documented below.

**Request:** `POST <your URL>`, `Content-Type: application/json`, body =

```json
{
  "apiVersion": "v1",
  "event": "sms.status",
  "messageId": "665f1c2e9a1b2c3d4e5f6a7b",
  "runId": "3b9d2f9c-6f0e-4c1a-9e1d-0d8f7a6b5c4e",
  "campaignId": null,
  "subAccountId": null,
  "recipient": "972501231234",
  "sender": "MySender",
  "status": "delivered",
  "final": true,
  "error": null,
  "sentAt": "2025-06-16T21:25:19.903Z",
  "occurredAt": "2025-06-16T21:26:02.000Z"
}
```

| Field | Notes |
|---|---|
| `messageId` | same `id` as in `GET /v1/sms/messages`; `test_...` for test events |
| `runId` / `campaignId` | as returned by the send / campaign run; `null` when not applicable |
| `subAccountId` | the sub-account whose key sent the message; `null` for main-account sends |
| `status` | one of `queued`, `in_progress`, `sent`, `delivered`, `failed` |
| `final` | `true` only for `delivered` and `failed` - no further events for this message after a final one |
| `error` | `null` unless `status` is `failed`; then `{ "message": string, "code": string or null }` where `code` is the carrier stat (e.g. `UNDELIV`, `EXPIRED`, `REJECTD`), a carrier submit rejection (`SMPP_THROTTLED`, `SMPP_INVALID_DESTINATION`, `SMPP_QUEUE_FULL`, `SMPP_REJECTED`, ...), `SMPP_NO_RESPONSE` (the carrier never answered the submit; the message did not go out) or an internal code (e.g. `SMS_GATEWAY_ERROR`). Credits come back only when the message never left Vibrate (a submit rejection or an internal code); a failure the carrier reports (`UNDELIV`, `EXPIRED`, `REJECTD`) is not refunded |
| `sentAt` | ISO-8601 time the message was accepted; may be `null` |
| `occurredAt` | ISO-8601 time of this transition; identical to the matching `statusHistory` entry |

Headers on every request:

| Header | Value |
|---|---|
| `X-Vibrate-Event` | `sms.status` |
| `X-Vibrate-Message-Id` | same as body `messageId` |
| `X-Vibrate-Timestamp` | Unix seconds (string) when the request was signed |
| `X-Vibrate-Signature` | `sha256=<hex>` where hex = HMAC-SHA256(secret, timestamp + "." + rawBody) |

**Verifying the signature:** compute the HMAC over the **raw request bytes** (not a re-serialised object - key order and whitespace matter), prefix `sha256=`, compare in constant time, and reject timestamps older than a few minutes to block replays.

```ts
import crypto from "node:crypto";
import express from "express";

const app = express();
app.post("/vibrate/sms-status", express.raw({ type: "application/json" }), (req, res) => {
  const ts = String(req.header("X-Vibrate-Timestamp") ?? "");
  const sig = String(req.header("X-Vibrate-Signature") ?? "");
  const raw = (req.body as Buffer).toString("utf8");
  const expected = "sha256=" + crypto.createHmac("sha256", process.env.VIBRATE_WEBHOOK_SECRET!).update(ts + "." + raw).digest("hex");
  const fresh = Math.abs(Date.now() / 1000 - Number(ts)) < 300;
  if (!fresh || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return res.status(401).end();
  }
  const event = JSON.parse(raw) as { messageId: string; status: string; final: boolean; error: { message: string; code: string | null } | null };
  // TODO: upsert by (messageId, status) - events may arrive more than once or out of order
  res.status(200).end();
});
```

**Delivery semantics (design for these):**
- Respond with any **2xx within 10 seconds**. Do your processing after acknowledging. Non-2xx, timeouts and redirects (redirects are **not** followed) all count as failures.
- A failed delivery is retried **twice**, about 5 s and then 30 s after the previous attempt, then dropped.
- **At-least-once, unordered:** the same event can arrive more than once (e.g. duplicate carrier receipts) and a later status can arrive before an earlier one. De-duplicate on `messageId` + `status` and never let a non-final event overwrite a final one.
- **Best effort, not a ledger:** after 20 consecutive failures to reach your endpoint, forwarding for the account pauses for 60 s and events in that window are dropped; a platform-wide in-flight cap can also shed events during very large bursts. The API (`GET /v1/sms/run/{runId}/delivery-status`, `GET /v1/sms/messages`) is always the source of truth - reconcile any message still non-final after a few minutes against it.
- One URL per account, plus an optional one per sub-account. Use the test event to verify the endpoint before relying on it.

### WhatsApp status events (opt-in, same endpoint)

Turn on **Also send WhatsApp status events** on **WhatsApp → API & Webhooks** (`https://www.vibrate.co.il/whatsapp/developers`), where the URL, secret, test event and sub-account number assignments live together (the SMS webhook dialog edits the same settings). Until the switch is on, nothing WhatsApp-related is sent, so existing SMS integrations are unaffected. **Send WhatsApp test** posts a sample (`messageId` starts with `test_`). Headers, signing and the verification code are identical to SMS; dispatch on `X-Vibrate-Event` / `event`. Sub-account routing: events for a number assigned to a sub-account go to that sub-account's own webhook URL (signed with its secret) when it has one, otherwise to the account's webhook, and carry the sub-account's `subAccountId` either way; the account-level switch is the only opt-in - there is no per-sub-account switch - and a sub-account's dialog has its own **Send WhatsApp test**.

Pushed for every WhatsApp message sent from the account (`POST /v1/whatsapp/template/send`, `sendMany`, `sendBulk`, campaigns, API sync, inbox and RSVP sends), one event per status transition that Vibrate actually applied: `sent`, `delivered`, `read`, `failed`. Out-of-order Meta receipts that change nothing (a `delivered` after `read`) are not pushed. **Do not wait for a `sent` event:** it is pushed only when Meta's accepted-receipt reaches Vibrate before the send itself is recorded, which in practice happens for inbox / free-text messages. For API template sends the `200` / `202` response (and the batch row's `sent` status) IS the "sent" signal, and the first pushed event is usually `delivered`. Messages sent through a number an admin shared with the account (`isShared: true` in `GET /v1/whatsapp/numbers`) report to the **number owner's** webhook, not to the account that sent them.

```json
{
  "apiVersion": "v1",
  "event": "whatsapp.status",
  "messageId": "wamid.HBgLOTcyNTAxMjM0NTY3FQIAERgSMUE2QjNDNEQ1RTZGN0E4QjkA",
  "whatsappNumberId": "c1f7c0e4-2b6e-4f3a-9d2a-5e8b1a2c3d4e",
  "templateId": "8a4f2d1e-6c3b-4a5d-9e8f-1b2c3d4e5f6a",
  "batchId": null,
  "campaignId": null,
  "subAccountId": null,
  "recipient": "972501234567",
  "status": "failed",
  "final": true,
  "error": { "message": "Message undeliverable", "code": "131026" },
  "sentAt": "2026-07-31T10:12:00.000Z",
  "occurredAt": "2026-07-31T10:12:07.000Z"
}
```

| Field | Notes |
|---|---|
| `messageId` | the Meta wamid, the same `messageId` returned by `POST /v1/whatsapp/template/send`; `test_...` for test events |
| `whatsappNumberId` | the sending number, the same id you pass to the send endpoints |
| `templateId` / `batchId` / `campaignId` | the template, send batch (the `batchId` from `/sendBulk`) and campaign behind the message; `null` when not applicable (free-text inbox messages have all three `null`) |
| `subAccountId` | the sub-account the sending number is assigned to (same field as on the SMS event); `null` for unassigned numbers. Present whether the event reached the sub-account's own webhook or the account's |
| `recipient` | digits only, international form |
| `status` | `sent`, `delivered`, `read`, `failed` |
| `final` | `true` for `read` and `failed`. `read` is terminal. `failed` is NOT always the last word: Meta revises some "undeliverable" messages to `delivered` / `read` later, and Vibrate pushes that revision. Let a later `delivered` / `read` overwrite `failed`; never let anything overwrite `read` |
| `error` | `null` unless `status` is `failed`; then `{ "message": string, "code": string or null }` where `code` is Meta's numeric error code as a string (e.g. `"131026"` undeliverable, `"131049"` marketing limit, `"131047"` re-engagement window) |
| `sentAt` | ISO-8601 time the send was recorded; may be `null` |
| `occurredAt` | ISO-8601 time of this transition as reported by Meta |

Headers: `X-Vibrate-Event: whatsapp.status`, `X-Vibrate-Message-Id` (= body `messageId`), `X-Vibrate-Timestamp`, `X-Vibrate-Signature` (same HMAC scheme as SMS). Delivery semantics, same as SMS unless stated: 2xx within 10 s, redirects not followed, two retries (~5 s, ~30 s) for 5xx / 3xx / 408 / 425 / 429 / timeouts / network errors - **any other 4xx (401, 403, 404, 400 ...) is final for that event and is not retried**, so a rotated secret or a wrong path drops events until fixed; at-least-once and unordered; best effort. The circuit breaker differs from SMS: WhatsApp events normally go out through a long-lived gateway with a breaker **per webhook URL** (a dead endpoint pauses only its own events, and events shed while it is open are dropped); when that gateway is unavailable or saturated, Vibrate delivers directly with no breaker at all (every event gets the full retry schedule). Reconcile: for `sendMany` / `sendBulk` rows the source of truth is `GET /v1/whatsapp/template/batch/{batchId}` (section 4.4); a single `send` has no status endpoint, so treat it as unknown when still non-final after a few minutes and check the web app's sent-messages report (`https://www.vibrate.co.il/whatsapp/templates`) when it matters.

### Incoming messages and closed conversations (opt-in, same endpoint, or REST hooks)

Two more event types, WhatsApp only: `message.received` for every incoming WhatsApp message stored in the inbox, and `conversation.closed` when an inbox conversation moves to closed. Incoming **SMS** replies are not available (they do not reach Vibrate). Two independent ways to receive them:

1. **The delivery webhook** above: turn on **Also send incoming messages and closed conversations** on **WhatsApp → API & Webhooks** (`https://www.vibrate.co.il/whatsapp/developers`) or in the SMS webhook dialog. Off by default; clearing the URL turns it off. Same URL, secret, headers, signature, sub-account routing (by number assignment, exactly like `whatsapp.status`) and delivery semantics as WhatsApp status events (10 s, two retries for 5xx / 3xx / 408 / 425 / 429 / timeouts only). **Send message test** posts a `test_` sample.
2. **REST hooks** (what Zapier and Make call instant triggers), no switch needed - subscribing is the opt-in. Same base URL as the rest of the API, paths under **`/v1/webhooks`**, with the access key in `Authorization` (`Bearer <key>` or the bare key). Unlike the other endpoints these answer in the REST-hook shape, **without** the `{ success, data }` envelope, because Zapier and Make read the subscription's top-level `id` and the sample array directly:
   - `POST /v1/webhooks/subscriptions` body `{"event": "message.received" | "conversation.closed", "targetUrl": "https://..."}` (`target_url` is accepted too; optional `source` label) → `201` `{ id, event, targetUrl, status, subAccountId, source, createdAt, lastDeliveredAt, lastFailureAt, disabledAt, disabledReason, secret }`. `secret` signs this subscription's deliveries (same HMAC scheme as above). Subscribing the same event + URL again returns the existing row with `200`.
   - `DELETE /v1/webhooks/subscriptions/{id}` → `200 { id, deleted: true }`, `404 RESOURCE_NOT_FOUND` for an unknown id or one outside the key's scope.
   - `GET /v1/webhooks/subscriptions` → `{ subscriptions: [...] }` (no secrets).
   - `GET /v1/webhooks/sample?event=message.received` → a JSON **array** with the most recent real event of that type for the key (media `url` is null in samples), or one `test_` sample when there is none. For the trigger setup screen.
   - Errors: `400 VALIDATION_ERROR`, `400 INVALID_EVENT`, `400 INVALID_TARGET_URL` (not https, credentials in the URL, a host that is or resolves to a private / loopback / reserved address, or does not resolve), `409 SUBSCRIPTION_LIMIT_REACHED` (25 active per account), `401 UNAUTHORIZED` (blocked account), body `{ "code": string, "message": string }`. A missing / invalid / inactive key answers `403 ACCESS_TOKEN_*` and a failing service `502` / `504 WEBHOOK_GATEWAY_ERROR`, in the standard error body (`code`, `hints`) like every other endpoint.
   - A main-account key's subscriptions receive every event of the account; a sub-account key's only events of numbers assigned to its sub-account. Deliveries use the same headers, timeout and retries; a subscription that answers **410 Gone** three times in a row is disabled (`status: "disabled"`, `disabledReason: "gone"`), any 2xx resets the count. The target host is re-checked before each delivery.

```json
{
  "apiVersion": "v1",
  "event": "message.received",
  "channel": "whatsapp",
  "messageId": "wamid.HBgMOTcyNTAxMjM0NTY3FQIAEhggQTFCMkMzRDRFNUY2",
  "whatsappNumberId": "c1f7c0e4-2b6e-4f3a-9d2a-5e8b1a2c3d4e",
  "subAccountId": null,
  "conversationId": "5b2e8f1a-3c4d-4e5f-8a9b-0c1d2e3f4a5b",
  "from": "972501234567",
  "contactName": "Dana Levi",
  "type": "image",
  "text": "Here is the receipt",
  "media": { "id": "1234567890123456", "type": "image", "url": "https://vibrate.co.il/media/whatsapp/inbound/1098765432/3f2a9c1e.jpg", "fileName": null, "caption": "Here is the receipt" },
  "reply": null,
  "location": null,
  "replyToMessageId": null,
  "receivedAt": "2026-07-31T10:15:42.000Z"
}
```

| Field (`message.received`) | Notes |
|---|---|
| `messageId` | the incoming message's Meta wamid; `X-Vibrate-Message-Id` carries the same value; de-duplicate on it |
| `from` / `contactName` | sender digits (international form) / WhatsApp profile name or `null` |
| `type` | Meta's type: `text`, `image`, `video`, `audio`, `document`, `sticker`, `location`, `button` (template quick reply), `interactive` (button / list reply), others possible |
| `text` | text body, media caption, or the tapped button / row title; `null` when none |
| `media` | `null` unless a media type; `url` is a public, unguessable copy on Vibrate's CDN (download it if you need to keep it), `null` when it could not be fetched (over 25 MB, expired). Plain Meta media ids are useless without the business token |
| `reply` | `{ id, title }` of the tapped button / list row (`id` = the payload you defined), else `null` |
| `location` | `{ latitude, longitude }` for location messages, else `null` |
| `replyToMessageId` | wamid the customer quoted, else `null` |

`conversation.closed` body: `{ apiVersion, event, channel, eventId, conversationId, whatsappNumberId, subAccountId, contact, contactName, closedBy, previousStatus, closedAt }`. `closedBy` is `user` (dashboard), `representative`, `chatbot`, `auto_close` or `api` (`POST /v1/whatsapp/conversations/{id}/close`); `eventId` (also in `X-Vibrate-Message-Id`) is stable across retries of the same close. Messages arriving on a number whose inbox is turned off, reactions and duplicate Meta deliveries produce no event. Blocked accounts receive nothing.
