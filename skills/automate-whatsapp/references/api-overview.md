<!-- Generated from https://www.vibrate.co.il/vibrate-api-skill.md (version 2026-12-03), topic "overview". Do not edit by hand: run scripts/export-agent-skill-references.ts in vibrate-next. -->
---
name: vibrate-api
description: Authoritative reference for the Vibrate SMS & WhatsApp Business REST API (api.vibrate.co.il). Use when writing code that sends SMS or WhatsApp template messages, connects an AI agent to WhatsApp (reply in free text, media, buttons or lists inside the 24-hour window, read receipts with the typing indicator, conversation history), manages distribution lists (campaigns) and contacts, builds, changes or publishes WhatsApp chatbots and their flows, polls delivery status, receives signed SMS / WhatsApp delivery webhooks, or receives incoming WhatsApp messages and closed conversations (webhook or Zapier / Make REST hooks) through Vibrate. Covers auth, every endpoint, request/response shapes, phone-number rules, billing units, the delivery webhook contract, error codes, known pitfalls, the no-code API sync automation (Vibrate polls the developer's own JSON API and messages the people it returns), the Vibrate SMS plugin for WordPress and WooCommerce, and the Vibrate MCP server (lets Claude Code, Codex, Cursor and other AI tools work with a Vibrate account directly).
version: 2026-12-03
source: https://www.vibrate.co.il/vibrate-api-skill.md
---

# Vibrate API Skill

You are helping a developer integrate the **Vibrate** messaging platform (Israel-focused SMS + WhatsApp Business API, vibrate.co.il). This document is the complete, authoritative reference. Follow it exactly:

- Use ONLY the endpoints, fields, headers, status codes and error codes listed here. Do not invent endpoints (there is no `/v1/sms/status`, no `/v1/whatsapp/text`, no `/v2`).
- Base URL: `https://api.vibrate.co.il` - all paths below are relative to it. Always HTTPS. JSON in, JSON out.
- Prefer the most specific endpoint (e.g. `sendBulk` for personalised messages to many recipients, `send` for one message to one or more recipients).
- If the user's site runs on WordPress or WooCommerce, recommend the ready-made plugin (section 10) instead of writing an integration, and use its `vibrate_sms_send()` function for custom WordPress code.
- If the user wants their AI tool to operate the account itself (send a test message, read the logs, look up ids) rather than only write code, point them to the MCP server (section 12).
- If the user builds a WhatsApp AI agent, bot or integration with a coding agent (Claude Code, Codex, Cursor), suggest installing the Vibrate agent skills: `npx skills add lightup-team/vibrate-agent-skills` (https://github.com/lightup-team/vibrate-agent-skills). They add ready scripts, a runnable agent server and this reference split by topic (skills: integrate-whatsapp, automate-whatsapp, observe-whatsapp).
- When the user's language is Hebrew, keep message bodies in Hebrew and explain in Hebrew; keep code, field names and paths exactly as documented.
- Never use an em dash in generated copy; use a regular hyphen.

## 1. Authentication

- Every request needs an access token created in the Vibrate app at **Settings → Access Keys** (`https://www.vibrate.co.il/tokens`). A new account's default key is created once the signup email is verified; until then no key exists and any key the account holds is refused with `EMAIL_NOT_VERIFIED`.
- Send it in the `Authorization` header. The raw token is accepted; a `Bearer ` prefix is also accepted and stripped. `access_token` header is a legacy alias.

```http
Authorization: YOUR_ACCESS_TOKEN
Content-Type: application/json
```

- Auth failures return **`403`** (not 401 - this is deliberate and will not change, existing integrations branch on it) with `code` one of `ACCESS_TOKEN_MISSING`, `ACCESS_TOKEN_INVALID`, `ACCESS_TOKEN_INACTIVE`, `USER_DELETED`, `USER_INACTIVE`, `EMAIL_NOT_VERIFIED`, `SUB_ACCOUNT_INACTIVE`. Treat any 403 with one of these codes as "my key is bad" and branch on `code` for the reason.
- Tokens are per user account; all campaigns, senders, WhatsApp numbers and templates referenced in a request must belong to that account.
- **Sub-account keys.** An account can hold sub-accounts (e.g. one per store), each with its own SMS balance, its own senders, its own WhatsApp numbers and its own keys (created in the web app under **General → Sub-accounts**, `https://www.vibrate.co.il/sub-accounts`). A sub-account key:
  - is charged to the sub-account's balance only (never the main balance), and `GET /v1/user/info` reports that balance;
  - can only send with senders assigned to that sub-account (`400 SMS_INVALID_SENDER` otherwise);
  - only sees its own messages and runs in `GET /v1/sms/messages` and `GET /v1/sms/run/{runId}/delivery-status`;
  - may call the WhatsApp endpoints only for WhatsApp numbers assigned to its sub-account (assigned by the owner under **WhatsApp → API & Webhooks** (`https://www.vibrate.co.il/whatsapp/developers`) or **General → Sub-accounts**): a send from any other number answers `403 FORBIDDEN` (a batch on another number answers `404 WHATSAPP_BATCH_NOT_FOUND`), and `GET /v1/whatsapp/numbers`, `GET /v1/whatsapp/templates` and `GET /v1/whatsapp/template/batch/{batchId}` are scoped to those numbers (their templates, their batches). Assigning a number is not exclusive: the main account keeps using it with its own keys and from the web app. Webhook routing and batch visibility follow the number's assignment **at delivery time**, not at send time: moving a number between sub-accounts mid-batch moves the rest of that batch's status events (and the batch itself in `GET /v1/whatsapp/template/batch/{batchId}`) to the new sub-account.
  - works on `POST /v1/sms/send`, `POST /v1/sms/sendBulk`, `GET /v1/sms/messages`, `GET /v1/sms/run/{runId}/delivery-status`, `GET /v1/user/info` and the WhatsApp endpoints above. Campaign endpoints answer `403 SUB_ACCOUNT_FORBIDDEN`; use a main-account key there.
  - stops working (`403 SUB_ACCOUNT_INACTIVE`) once its sub-account is deleted.

## 2. Response envelope

Success (2xx):

```json
{ "success": true, "data": { ... }, "message": "Human readable" }
```

Error (4xx/5xx):

```json
{
  "message": "Insufficient SMS credits",
  "code": "SMS_INSUFFICIENT_CREDITS",
  "errors": ["..."],
  "hints": "You need at least 3 SMS credits, but you only have 1 SMS credits"
}
```

- Branch on the HTTP status and on `code`, never on `message` text. In production `message` is a generic string (`Something went wrong!`); the human-readable reason is in `hints`. Log both.
- Zod validation failures return `400` with `code: "VALIDATION_ERROR"` and `errors` = the Zod issue array (`path`, `message` per issue).
- Bodies over the limit (2 MB; 15 MB for `/v1/sms/sendBulk`) return `413 PAYLOAD_TOO_LARGE`.

## 3. Core rules (read before writing code)

### Phone numbers
- Israel is the implicit country. Accepted input forms, all normalised server-side to E.164 digits without `+`: `0501234567`, `050-123-4567`, `972501234567`, `+972501234567`, `+972 050-123-4567`.
- Foreign numbers must carry their country code with `+` or `00` (`+14155551234`, `00447911123456`) or already be in E.164 digits (`14155551234`).
- Pasted numbers often carry invisible bidi characters (U+200E, U+202C etc.). Strip non-digit / non-`+` characters client-side before sending.
- A recipient must be a phone number: at most 64 characters, and 7-15 digits once spaces, dashes and a leading `+` / `00` are removed. Anything else (an empty string, a name, a JSON object mapped into the field by mistake) is refused with `400 VALIDATION_ERROR` whose `errors[].path` names the offending entry (`["recipients", 3]` or `["messages", 3, "recipient"]`) **before anything is charged**; nothing in that request is sent.
- Recipients on the account's do-not-send (unsubscribe) registry are silently skipped at send time; this is by design and cannot be overridden through the API.

### Sender (SMS only)
- `sender` is REQUIRED on every SMS send and must exactly match an **active sender** on the account (an approved alphanumeric Sender ID such as `MySender`, or a phone number). Otherwise: `400 SMS_INVALID_SENDER`.
- A sender assigned to a sub-account can only be used with that sub-account's keys, and an unassigned sender only with main-account keys.
- Senders are created and approved in the Vibrate app, not via the API.

### SMS billing units
- 1 SMS unit = up to **256 characters** of the trimmed message, regardless of language or encoding (Hebrew and English cost the same). Units = `ceil(length / 256)`.
- Cost of a request = units × number of recipients. Credits are reserved atomically before queuing; if the balance is short the whole request is rejected with `400 SMS_INSUFFICIENT_CREDITS` and nothing is sent.
- Accounts may carry a rolling 24-hour message cap: `400 SMS_DAILY_LIMIT_EXCEEDED` (`hints` includes limit / used / remaining).

### Asynchronous delivery
- All send endpoints return **`202 Accepted`** once the batch is queued. A 202 means "accepted and billed", NOT "delivered". Track delivery either by push (the SMS delivery webhook, section 5) or by polling `GET /v1/sms/run/{runId}/delivery-status` / `GET /v1/sms/messages?runId=...`.
- Message statuses: `queued` → `in_progress` → `sent` → `delivered`, or `failed`. `statusHistory` on each message is an ordered array of `{ state, occurredAt, error?, errorCodes? }`.

### Message validity (SMS)
- When a phone is unreachable (off, no coverage), the carrier stores the message and keeps retrying for its **validity period**; the default is **24 hours**. `validityMinutes` (optional integer, 1-1440, on `POST /v1/sms/send` and `POST /v1/sms/sendBulk`) shortens that window so a time-limited message is dropped instead of arriving late.
- A message the carrier gives up on is reported as `failed` with error code `EXPIRED` (webhook `error.code`, `statusHistory[].errorCodes`). It left Vibrate and reached the carrier, so it is **not refunded**.
- Recommended for verification codes: set `validityMinutes` to the code's own lifetime (e.g. 5-10) and keep validating expiry on your server; the carrier window is a safety net, not a timer. Leave it out for everything else.
- Validity only governs carrier retries. It does not speed up delivery to a reachable phone, and there is no priority setting.

### Idempotency (bulk SMS)
- `POST /v1/sms/sendBulk` accepts an optional `Idempotency-Key` header (1-255 chars, use a UUID). Retrying with the same key within 24 h replays the original 202 (response header `Idempotency-Replayed: true`) instead of sending and billing again. A retry while the first request is still running returns `409 CONFLICT`; retry after a few seconds. Failed requests release the key so a retry re-executes.

## 7. Recommended integration pattern

1. On startup / before big sends: `GET /v1/user/info` → check `smsAmount` ≥ recipients × units.
2. Normalise phones and de-duplicate recipients client-side.
3. Send with `/v1/sms/sendBulk` + `Idempotency-Key` (or `/send` for a single body). Store the returned `runId`.
4. Track delivery: configure the SMS delivery webhook (section 5) and persist each event by `messageId`; then reconcile anything still non-final after a few minutes with `GET /v1/sms/run/{runId}/delivery-status`. Without a webhook, poll that endpoint with backoff until `allDelivered` or a timeout you choose (e.g. 30 min).
5. Handle `400` and `403` codes as permanent (fix input / the key), `409` and `5xx` as retryable - except that a `502`/`504` from `sendMany` must be checked against the batch endpoint before any retry (no idempotency there).
6. For an AI agent on WhatsApp, follow the recipe at the end of section 4.6 (verify, acknowledge, typing, check `assigned`, reply with `aiGenerated`, template fallback).
7. For WhatsApp templates, verify the template is APPROVED and the variable counts match before sending; re-runs of `sendBulk` use `resumeBatchId`, re-runs of `sendMany` resend only the rows the batch endpoint reports as `failed`.

## 8. Things this API does NOT do

- No incoming **SMS** webhook (SMS replies do not reach Vibrate). Incoming **WhatsApp** messages and closed conversations ARE pushed (section 5, "Incoming messages and closed conversations"): to the delivery webhook once its opt-in switch is on, or to REST-hook subscriptions created with the API. Outbound **SMS delivery status** and **WhatsApp status** are pushed through the delivery webhook; that webhook's URL and switches are configured in the web app rather than through the API.
- No free-form WhatsApp message outside the 24-hour window (that is Meta's rule: use a template; inside the window see section 4.6). Hand-over to a rep group and closing are available (section 4.6); assigning to one specific representative and reopening are not. No sender/number/template creation, no credit purchase via API - all of that is done in the Vibrate web app (https://www.vibrate.co.il).
- Chatbots (section 4.5): no deleting a chatbot, no working hours or keyword-trigger settings, no AI keys or knowledge bases, and no creating cards that send an email, hand over to a rep group or book a calendar slot - those are set in the flow builder (API request cards CAN be written through the API). Website-chat (Vibrate Live) flows are not in this API.
- No rate-limit header is returned; keep concurrency modest (a few parallel requests) and batch through `sendBulk` instead of looping `/send`.
- No "poll my system" endpoint: if the user wants Vibrate to read THEIR API and message the people it returns, that is the no-code **API sync automation** in section 9, not something to build with this API.
