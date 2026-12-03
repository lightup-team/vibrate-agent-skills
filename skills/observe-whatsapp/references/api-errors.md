<!-- Generated from https://www.vibrate.co.il/vibrate-api-skill.md (version 2026-12-03), topic "errors". Do not edit by hand: run scripts/export-agent-skill-references.ts in vibrate-next. -->
## 6. Error code reference

| HTTP | code | meaning / fix |
|---|---|---|
| 400 | VALIDATION_ERROR | body failed schema; read `errors[]` |
| 400 | MISSING_REQUIRED_FIELDS | a required field or query param is missing/invalid |
| 400 | INVALID_DATA_FORMAT | e.g. malformed Idempotency-Key |
| 400 | SMS_NO_RECIPIENTS | `recipients` empty |
| 400 | SMS_INVALID_SENDER | `sender` missing, not an active sender on this account, or assigned to a different (sub-)account than the key |
| 400 | SMS_INSUFFICIENT_CREDITS | top up credits; nothing was sent or charged |
| 400 | SMS_DAILY_LIMIT_EXCEEDED | 24 h cap reached; `hints` tells when it resets |
| 400 | CAMPAIGN_NO_ACTIVE_CONTACTS | list is empty or all contacts inactive/unsubscribed |
| 400 | WHATSAPP_INVALID_PHONE / WHATSAPP_NUMBER_NOT_FOUND / WHATSAPP_TEMPLATE_NOT_FOUND / WHATSAPP_TEMPLATE_NOT_APPROVED / WHATSAPP_INVALID_VARIABLES | fix the WhatsApp send input (section 4.4) |
| 400 | WHATSAPP_SEND_FAILED / WHATSAPP_BULK_SEND_FAILED / WHATSAPP_TOO_MANY_RECIPIENTS | Meta rejected the message (reason in `hints`) / every sendMany row was rejected / more than 2,000 recipients |
| 403 | ACCESS_TOKEN_MISSING / ACCESS_TOKEN_INVALID / ACCESS_TOKEN_INACTIVE | fix the Authorization header / create a new key (403, never 401) |
| 403 | USER_INACTIVE / USER_DELETED | account problem; contact Vibrate support |
| 403 | EMAIL_NOT_VERIFIED | the account's signup email was never verified; enter the code mailed at signup in the Vibrate app |
| 403 | SUB_ACCOUNT_FORBIDDEN | a sub-account key called an endpoint it may not use (campaigns, chatbots); use a main-account key |
| 403 | FORBIDDEN | a sub-account key used a WhatsApp number not assigned to its sub-account (assign it under General → Sub-accounts), or the account has no active WhatsApp subscription |
| 403 | SUB_ACCOUNT_INACTIVE | the key's sub-account was deleted; create a new key |
| 400 | CHATBOT_INVALID_FLOW / CHATBOT_NOTHING_TO_PUBLISH / CHATBOT_NUMBER_NOT_READY / CHATBOT_LIMIT_REACHED | the flow canvas broke a rule (every problem is in `errors[]`) / no flow saved yet / the number is not connected to Meta / 50 chatbots on one number (section 4.5) |
| 404 | CAMPAIGN_NOT_FOUND / CHATBOT_NOT_FOUND / RESOURCE_NOT_FOUND | wrong ID or belongs to another account |
| 409 | CONFLICT | same Idempotency-Key still in flight; retry shortly |
| 400 | WHATSAPP_WINDOW_CLOSED | the customer has not written in the last 24 hours (or never): send an approved template instead (section 4.6) |
| 400 | WHATSAPP_NUMBER_NOT_READY | the WhatsApp number is not connected to Meta yet; finish connecting it in the web app |
| 404 | GROUP_NOT_FOUND | unknown rep group, or another account's (list them with `GET /v1/whatsapp/groups`) |
| 404 | CONVERSATION_NOT_FOUND / WHATSAPP_MESSAGE_NOT_FOUND | unknown id, or a conversation / incoming message of a number the key may not use (section 4.6) |
| 409 | CHATBOT_CHANGED | the chatbot was saved by someone else after you read it; read it again and reapply the change |
| 413 | PAYLOAD_TOO_LARGE | split the batch |
| 502 | CHATBOT_PUBLISH_FAILED | the flow was published but hooking the number up to incoming messages at Meta failed; publish again in a minute |
| 502 / 504 | WHATSAPP_GATEWAY_ERROR | transient failure reaching Meta (502) or no answer in time (504); retry with backoff, but for `sendMany` first check `GET /v1/whatsapp/template/batch/{batchId}` / your webhook events - a 504 may have started the batch and sendMany has no Idempotency-Key |
| 5xx | SERVER_ERROR / SMS_GATEWAY_ERROR / SMS_GATEWAY_TIMEOUT | transient; retry with backoff and (for bulk SMS) the same Idempotency-Key |
