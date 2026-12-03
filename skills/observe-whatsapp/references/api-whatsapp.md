<!-- Generated from https://www.vibrate.co.il/vibrate-api-skill.md (version 2026-12-03), topic "whatsapp". Do not edit by hand: run scripts/export-agent-skill-references.ts in vibrate-next. -->
### 4.4 WhatsApp

WhatsApp sends go through Meta's Cloud API. This section is **approved templates**, the only messages that may start a conversation or reach someone outside the 24-hour window. Free-form replies (text, media, buttons, lists) to a customer who wrote in the last 24 hours are section 4.6.

- `whatsappNumberId`: ID of a WhatsApp number connected to the account - copy it from **WhatsApp → Numbers** (`https://www.vibrate.co.il/whatsapp/numbers`).
- `templateId`: ID of an approved template - copy it from **WhatsApp → Templates** (`https://www.vibrate.co.il/whatsapp/templates`). Both are Vibrate IDs, not Meta IDs.
- Variables are positional: a template body "שלום {{1}}, ההזמנה {{2}} נשלחה" needs `bodyVariables: ["דוד", "ORD-12345"]`. Counts must match the template exactly.
- Header types: TEXT (may use `headerVariables`), IMAGE / VIDEO / DOCUMENT (require a publicly reachable `headerMediaUrl`; Meta fetches it).
- Check order on every send endpoint: the number is authorised first (`403` / `404 WHATSAPP_NUMBER_NOT_FOUND`), then the template is looked up within that number's WhatsApp Business Account. A template id that does not exist or belongs to another business account answers `404`/`WHATSAPP_TEMPLATE_NOT_FOUND` (no "wrong business account" error any more); only a template on the right account can be "not approved".
- A removed (disconnected) number answers `WHATSAPP_NUMBER_NOT_FOUND` everywhere, matching `GET /v1/whatsapp/numbers` which hides it.
- `recipient` is normalised like SMS (local 05x, +/00 international, invisible bidi marks stripped); an undialable value answers `400 WHATSAPP_INVALID_PHONE`.
- `headerVariables` / `bodyVariables` / `buttonVariables` must be arrays of strings; blank values, missing values and extra values for a component with no placeholders are all `400 WHATSAPP_INVALID_VARIABLES`. Each value is capped at 1,024 characters (Meta's limit for a text parameter).

#### Discovering ids: GET /v1/whatsapp/numbers and GET /v1/whatsapp/templates
Both ids can also be listed programmatically, with the same access token as every other call. A sub-account key only lists the numbers assigned to its sub-account and their templates.

```bash
curl https://api.vibrate.co.il/v1/whatsapp/numbers -H "Authorization: YOUR_ACCESS_TOKEN"
curl "https://api.vibrate.co.il/v1/whatsapp/templates?whatsappNumberId=your-whatsapp-number-id&status=APPROVED" -H "Authorization: YOUR_ACCESS_TOKEN"
```

`GET /v1/whatsapp/numbers` -> `200 { success, statusCode, data: { "numbers": [ { "id", "phoneNumber", "displayName", "qualityRating", "messagingLimitTier", "status", "tokenStatus", "isShared" } ] }, message }`. `messagingLimitTier` is Meta's current 24-hour unique-recipient tier for that number; `isShared` marks numbers an admin attached to the account rather than ones it owns.

`GET /v1/whatsapp/templates?whatsappNumberId=...` (required, else `400 MISSING_REQUIRED_FIELDS`) with optional `status` (`APPROVED | PENDING | REJECTED | PAUSED | DISABLED | IN_APPEAL | ARCHIVED`) and `headerType` (`TEXT | IMAGE | VIDEO | DOCUMENT | NONE`) -> `200 { success, statusCode, data: { "templates": [ { "id", "name", "language", "category", "status", "headerType", "headerText", "bodyText", "footerText" } ] }, message }`. Templates belong to the number's WhatsApp Business Account, so two numbers on the same WABA list the same templates. `category` is `UTILITY | MARKETING | AUTHENTICATION`. AUTHENTICATION (one-time-code) templates ARE sendable through `send` and `sendMany`: pass exactly one `bodyVariables` entry (the code) and no `buttonVariables` - Meta fills the copy-code button from that same value, and any other variable shape is rejected with `WHATSAPP_INVALID_VARIABLES`. Errors: `403 ACCESS_TOKEN_*` bad key, `403 FORBIDDEN` number not assigned to the sub-account key, `404 WHATSAPP_NUMBER_NOT_FOUND` unknown number or not on your account, `400 VALIDATION_ERROR` an unknown `status` / `headerType` value or a number not connected to a business account yet.

#### POST /v1/whatsapp/template/send
Body:
| field | type | required | notes |
|---|---|---|---|
| `whatsappNumberId` | string | yes | |
| `templateId` | string | yes | |
| `recipient` | string | yes | phone, any accepted form |
| `bodyVariables` | string[] | no | one per `{{n}}` in the body, in order |
| `headerVariables` | string[] | no | for TEXT headers with variables |
| `headerMediaUrl` | string | no | public URL for IMAGE/VIDEO/DOCUMENT headers |
| `buttonVariables` | string[] | no | one per dynamic-URL button (`https://x.com/{{1}}`), replaces the placeholder only |

```bash
curl -X POST https://api.vibrate.co.il/v1/whatsapp/template/send \
  -H "Authorization: YOUR_ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"whatsappNumberId":"your-whatsapp-number-id","templateId":"your-template-id","recipient":"0501234567","bodyVariables":["דוד","ORD-12345"]}'
```

Response `200`:
```json
{ "success": true, "statusCode": 200, "message": "WhatsApp template sent successfully",
  "data": { "messageId": "wamid.HBgLOTcyNTA...", "recipient": "972501234567" } }
```
Errors (`400` unless noted): `MISSING_REQUIRED_FIELDS` (`whatsappNumberId`, `templateId` or `recipient` missing), `WHATSAPP_INVALID_PHONE` (`recipient` is not a phone number in an accepted form), `WHATSAPP_NUMBER_NOT_FOUND` (not on this account, or not assigned to the key's sub-account), `WHATSAPP_TEMPLATE_NOT_FOUND`, `WHATSAPP_TEMPLATE_NOT_APPROVED`, `WHATSAPP_INVALID_VARIABLES` (count does not match the template, an empty value, or a wrong shape for an AUTHENTICATION template), `WHATSAPP_SEND_FAILED` (Meta rejected the message; Meta's reason is in `hints`), `502` / `504 WHATSAPP_GATEWAY_ERROR` (transient failure reaching Meta / no answer in time - on a 504 the outcome is unknown, so check the web app's sent-messages report before resending to the same person). `403` for auth and sub-account scope (section 6). The media URL is not validated up front: an unreachable `headerMediaUrl` surfaces as `WHATSAPP_SEND_FAILED` with Meta's reason.

#### POST /v1/whatsapp/template/sendBulk
Send a template to every contact in a campaign (distribution list), mapping variables from contact fields. Runs in the background.

Body:
| field | type | required | notes |
|---|---|---|---|
| `whatsappNumberId` | string | yes | |
| `templateId` | string | yes | |
| `campaignId` | string | yes | the distribution list |
| `bodyMappings` | { type: "field" \| "custom", value: string }[] | no | positional; `field` reads `name` or `additionalFields.<key>` from each contact, `custom` is a fixed string |
| `headerMappings` | same shape | no | for TEXT header variables |
| `headerMediaUrl` | string | no | |
| `resumeBatchId` | string | no | re-run a previous batch of the SAME number and campaign, skipping contacts already sent/delivered/read; any other batch id answers `404` |

```json
{ "whatsappNumberId": "your-whatsapp-number-id", "templateId": "your-template-id", "campaignId": "your-campaign-id",
  "bodyMappings": [ { "type": "field", "value": "name" }, { "type": "custom", "value": "20% הנחה" } ] }
```

Response `202`:
```json
{ "success": true, "statusCode": 202, "message": "Bulk WhatsApp send started in background", "data": { "batchId": "batch_abc123", "totalCount": 2 } }
```
Keep `batchId`; pass it as `resumeBatchId` to safely retry a partially failed batch without double-sending. `resumeBatchId` exists only on `sendBulk`; `sendMany` has neither a resume nor an `Idempotency-Key` (see its errors).

#### POST /v1/whatsapp/template/sendMany
Send one approved template to an explicit list of recipients, each with its own variables, in one call - no campaign needed. Up to **2,000 recipients per call** (more answers `400 WHATSAPP_TOO_MANY_RECIPIENTS`; split the list). Validation is per recipient: a bad row is reported in `rejected` and the rest are still sent. Runs in the background; read progress with `GET /v1/whatsapp/template/batch/{batchId}`.

Body:
| field | type | required | notes |
|---|---|---|---|
| `whatsappNumberId` | string | yes | |
| `templateId` | string | yes | |
| `recipients` | object[] | yes | 1-2000 entries, see below |
| `headerMediaUrl` | string | no | default media URL for IMAGE/VIDEO/DOCUMENT headers; a recipient's own `headerMediaUrl` overrides it |
| `headerMediaFilename` | string | no | DOCUMENT headers only - file name the recipient sees |

Each `recipients[]` entry:
| field | type | required | notes |
|---|---|---|---|
| `recipient` | string | yes | phone, any accepted form |
| `name` | string | no | stored on the send log, returned by the batch endpoint |
| `bodyVariables` | string[] | no | one per `{{n}}` in the body, in order; count must match exactly, no empty strings |
| `headerVariables` | string[] | no | for TEXT headers with variables |
| `buttonVariables` | string[] | no | one per dynamic-URL button |
| `headerMediaUrl` | string | no | per-recipient media URL |

```bash
curl -X POST https://api.vibrate.co.il/v1/whatsapp/template/sendMany   -H "Authorization: YOUR_ACCESS_TOKEN" -H "Content-Type: application/json"   -d '{"whatsappNumberId":"your-whatsapp-number-id","templateId":"your-template-id",
       "recipients":[{"recipient":"0501234567","name":"דנה","bodyVariables":["דנה","ORD-1001"]},
                     {"recipient":"0529876543","bodyVariables":["יוסי","ORD-1002"]}]}'
```

Response `202`:
```json
{ "success": true, "statusCode": 202, "message": "WhatsApp send started in background",
  "data": { "batchId": "batch_abc123", "totalCount": 2, "acceptedCount": 2, "rejected": [] } }
```
`rejected` lists every entry that was NOT accepted: `{ index, recipient, reason, message }` where `index` is the position in your `recipients` array, `recipient` is the value you sent and `reason` is one of `invalid_phone` | `duplicate` (same phone appeared earlier in the call; the first one is kept) | `invalid_variables` (wrong count or empty value) | `missing_media`. `totalCount` equals `acceptedCount`. Always check `rejected` - a 202 does not mean every row was accepted.

Errors: `400 MISSING_REQUIRED_FIELDS | WHATSAPP_TOO_MANY_RECIPIENTS | WHATSAPP_TEMPLATE_NOT_FOUND | WHATSAPP_TEMPLATE_NOT_APPROVED | WHATSAPP_NUMBER_NOT_FOUND`, `400 WHATSAPP_BULK_SEND_FAILED` when every recipient was rejected (the rejections are in `errors`), `403` (auth; sub-account key used with a number not assigned to its sub-account; no active WhatsApp subscription), `502` / `504 WHATSAPP_GATEWAY_ERROR` (transient). **Retrying sendMany is not safe blindly:** it has no `Idempotency-Key` (unlike `/v1/sms/sendBulk`) and no `resumeBatchId` (unlike `sendBulk`), and a `504` may have been returned AFTER the batch was created and started. Before retrying after a 502/504, check whether the batch exists and what it did: poll `GET /v1/whatsapp/template/batch/{batchId}` when you have the id, otherwise look for the recipients in your webhook events or the web app's sent messages, then resend only the recipients that are missing or `failed`.

#### GET /v1/whatsapp/template/batch/{batchId}
Per-recipient status of a batch started by `sendMany` or `sendBulk`. The five counters are computed from the recipient rows at read time, so `deliveredCount` / `readCount` keep rising after the batch is `completed` as Meta's callbacks arrive. Poll it (every 10-30 s is plenty) until `data.status` is `completed` or `failed`, then keep polling occasionally for `delivered` / `read`, which arrive from Meta later.

Query: `page` (1-based, default 1), `limit` (default 100, max 500), `status` (optional filter: `pending | sent | delivered | read | failed`).

```bash
curl "https://api.vibrate.co.il/v1/whatsapp/template/batch/batch_abc123?status=failed&limit=200" -H "Authorization: YOUR_ACCESS_TOKEN"
```

Response `200`:
```json
{ "success": true, "statusCode": 200, "message": "WhatsApp batch retrieved successfully",
  "data": { "batchId": "batch_abc123", "status": "completed", "totalCount": 2, "sentCount": 2, "failedCount": 0,
            "deliveredCount": 1, "readCount": 0, "startedAt": "2026-10-13T10:00:00.000Z", "completedAt": "2026-10-13T10:00:05.000Z",
            "page": 1, "limit": 100, "total": 2,
            "items": [ { "id": "...", "recipient": "972501234567", "name": "דנה", "status": "delivered", "messageId": "wamid.HBg...",
                         "error": null, "sentAt": "2026-10-13T10:00:01.000Z", "deliveredAt": "2026-10-13T10:00:03.000Z", "readAt": null } ] } }
```
Row `status`: `pending` (queued, not yet sent) -> `sent` (accepted by Meta) -> `delivered` -> `read`; `failed` carries the Meta reason in `error`. Batch `status` is `pending | in_progress | dispatched | completed | failed`. `sentAt` is only set once the row actually left; proof of delivery is `deliveredAt`, not `sentAt`.

Errors: `404 WHATSAPP_BATCH_NOT_FOUND` (unknown id, not on your account, or - with a sub-account key - sent from a number not assigned to that sub-account), `400 VALIDATION_ERROR` (bad page/limit/status).

**Pull vs push.** Polling this endpoint and the WhatsApp status webhook (section 5) see the same rows; use whichever fits, and reconcile with this endpoint when in doubt. A batch can stay `pending` / `in_progress` after its dispatcher died mid-run: a reaper marks rows that never left as `failed` after about 5 minutes and then closes the batch. So poll for a terminal batch `status` (`completed` / `failed`), but also stop after a bound you choose (e.g. 15 minutes) once every row is terminal (`sent` / `delivered` / `read` / `failed`) even if the batch status has not caught up, and treat rows still `pending` at that point as not sent.
