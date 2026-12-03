<!-- Generated from https://www.vibrate.co.il/vibrate-api-skill.md (version 2026-12-03), topic "conversations". Do not edit by hand: run scripts/export-agent-skill-references.ts in vibrate-next. -->
### 4.6 WhatsApp conversations (replies, history, AI agents)

These endpoints let your own code, typically an AI agent, hold a WhatsApp conversation: read what was said, reply in free text, with media, buttons or a list, and show the customer a read receipt and "typing...". Incoming messages reach you through the `message.received` event (section 5, "Incoming messages and closed conversations"): webhook or REST hook. Sub-account keys work, scoped to the numbers assigned to their sub-account.

**The 24-hour rule.** WhatsApp allows a free-form message only within 24 hours of the customer's last message to that number (Meta's customer-service window). Outside it, or to someone who never wrote, only an approved template can be sent (`POST /v1/whatsapp/template/send`, section 4.4); a template the customer answers opens a new window. `POST /v1/whatsapp/messages` checks the window before it calls WhatsApp and answers `400 WHATSAPP_WINDOW_CLOSED` when it is closed; `GET /v1/whatsapp/conversations/{id}` tells you in advance (`window.open`, `window.expiresAt`).

**What a reply does in Vibrate.** It behaves like a reply typed in the Vibrate inbox: it appears in the conversation for the team, and an `open` conversation becomes `handled` (`handled` and `closed` are left alone). A `handled` conversation is one a published chatbot no longer answers, so once your agent replies, the chatbot stays out of that conversation until it is closed. The chatbot still answers the FIRST message of a conversation before your agent can: pause the chatbot on that number (section 4.5) if your agent should answer everything. With `"aiGenerated": true` the inbox shows the reply with the AI badge; without it, as the account's own reply. Status events for the reply (`delivered`, `read`, `failed`) come through the `whatsapp.status` webhook (section 5) with `templateId: null`.

#### POST /v1/whatsapp/messages
Body:
| field | type | required | notes |
|---|---|---|---|
| `conversationId` | string | one of | the conversation (the `conversationId` of a `message.received` event) |
| `whatsappNumberId` + `recipient` | string | one of | instead of `conversationId`: the number and the customer's phone (any accepted form). Never both `conversationId` and `recipient` |
| `type` | string | yes | `text` \| `image` \| `video` \| `audio` \| `document` \| `buttons` \| `list` |
| `text` | string | depends | `text`: required, up to 4,096 chars. `image` / `video` / `document`: optional caption, up to 1,024. `audio`: not allowed. `buttons` / `list`: required, the message body, up to 1,024 |
| `mediaUrl` | string | media types | public `https` link WhatsApp downloads (image: jpeg/png up to 5 MB; video: mp4/3gp up to 16 MB; audio: aac/mp3/ogg/amr/m4a up to 16 MB; document up to 100 MB) |
| `fileName` | string | no | `document` only: the name the customer sees |
| `header` / `footer` | string | no | `buttons` / `list` only, up to 60 chars each |
| `buttons` | { id, title }[] | `buttons` | 1-3 reply buttons. `title` up to 20 chars, `id` up to 256 and unique; a tap comes back as `message.received` with `type: "interactive"` and `reply.id` = your id |
| `list` | { buttonText, sections } | `list` | `buttonText` up to 20 chars opens the list; `sections`: [{ `title`?, `rows`: [{ `id`, `title`, `description`? }] }]; at most 10 rows in all, row `title` up to 24 chars, `description` up to 72, ids unique, every section titled when there are several |
| `replyToMessageId` | string | no | the `messageId` (wamid) of a message in this conversation to quote |
| `aiGenerated` | boolean | no | show the reply with the AI badge in the Vibrate inbox |

Limits are WhatsApp's own and are refused with `400 VALIDATION_ERROR` (every problem listed in `errors[]`), never trimmed. Unknown fields are refused too.

```bash
curl -X POST https://api.vibrate.co.il/v1/whatsapp/messages \
  -H "Authorization: YOUR_ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"conversationId":"5b2e8f1a-3c4d-4e5f-8a9b-0c1d2e3f4a5b","type":"buttons","text":"ההזמנה שלך מוכנה. לאסוף היום?","buttons":[{"id":"pickup_today","title":"כן, היום"},{"id":"pickup_later","title":"מחר"}],"aiGenerated":true}'
```

Response `200`:
```json
{ "success": true, "statusCode": 200, "message": "WhatsApp message sent",
  "data": { "messageId": "wamid.HBgLOTcyNTAxMjM0NTY3FQIAERgS...", "conversationId": "5b2e8f1a-3c4d-4e5f-8a9b-0c1d2e3f4a5b",
            "whatsappNumberId": "c1f7c0e4-2b6e-4f3a-9d2a-5e8b1a2c3d4e", "recipient": "972501234567", "type": "buttons",
            "windowExpiresAt": "2026-12-04T10:15:42.000Z" } }
```
`200` means WhatsApp accepted the message, not that it was delivered (section 3, asynchronous delivery). Errors: `400 VALIDATION_ERROR`, `400 WHATSAPP_WINDOW_CLOSED` (send an approved template instead; also returned when WhatsApp itself refuses with its re-engagement error 131047), `400 WHATSAPP_INVALID_PHONE`, `400 WHATSAPP_NUMBER_NOT_READY` (the number is not connected to Meta yet), `400 WHATSAPP_SEND_FAILED` (WhatsApp refused it; the reason, with Meta's code, is in `hints`; for media, check the link is public and the format allowed), `403 FORBIDDEN` (a number the key may not use, or no active WhatsApp plan), `404 CONVERSATION_NOT_FOUND` (unknown, or a conversation of a number the key may not use), `404 WHATSAPP_NUMBER_NOT_FOUND`, `502 WHATSAPP_GATEWAY_ERROR` (WhatsApp failed; nothing was sent; retry with backoff), `504 WHATSAPP_GATEWAY_ERROR` (no answer in time: the message MAY have been sent - read the conversation's messages before sending again). There is no `Idempotency-Key` here.

#### POST /v1/whatsapp/messages/{messageId}/read
Marks an incoming message read (blue ticks). With body `{"typing": true}` the customer also sees "typing..." until your next message or for about 25 seconds: send it when a `message.received` event arrives, while your agent writes its answer. `messageId` is the wamid of an INCOMING message (the event's `messageId`). No body = read receipt only. The Vibrate inbox's unread count is not changed. → `200 { messageId, read: true, typing }`. Errors: `404 WHATSAPP_MESSAGE_NOT_FOUND` (unknown, outgoing, or of a number the key may not use), `400 WHATSAPP_SEND_FAILED`, `400 WHATSAPP_NUMBER_NOT_READY`, `403 FORBIDDEN` (no active WhatsApp plan), `502 WHATSAPP_GATEWAY_ERROR` (safe to retry).

#### GET /v1/whatsapp/conversations
Query: `whatsappNumberId` (optional; default every number the key may use), `status` (`open` \| `handled` \| `closed`), `phone` (one contact, any accepted form), `limit` (1-100, default 20), `cursor` (the previous page's `nextCursor`). Newest activity first. → `200 { conversations: [Conversation], nextCursor }` (`nextCursor: null` on the last page). Errors: `400 VALIDATION_ERROR` (also for a `cursor` that is not a `nextCursor` of the same listing), `400 WHATSAPP_INVALID_PHONE`, `403 FORBIDDEN`, `404 WHATSAPP_NUMBER_NOT_FOUND`.

Conversation:
```json
{ "id": "5b2e8f1a-3c4d-4e5f-8a9b-0c1d2e3f4a5b", "whatsappNumberId": "c1f7c0e4-2b6e-4f3a-9d2a-5e8b1a2c3d4e",
  "contact": "972501234567", "contactName": "Dana Levi", "status": "handled", "assigned": null,
  "unreadCount": 0, "archived": false, "lastMessageAt": "2026-12-03T10:15:42.000Z", "lastMessage": { "...": "a Message" } }
```
`assigned` is `{ repId, groupId }` when a person (a representative or a rep group) owns the conversation, else `null`. **An agent should stay quiet in an assigned conversation**: a person took it over.

#### GET /v1/whatsapp/conversations/{conversationId}
One Conversation plus `window: { open, lastIncomingAt, expiresAt }` (the 24-hour window; `expiresAt` null when the customer never wrote) and `chatbot: { active, status }` (whether a chatbot session is running in this conversation right now). → `200 { conversation }`. `404 CONVERSATION_NOT_FOUND`.

#### GET /v1/whatsapp/conversations/{conversationId}/messages
Query: `limit` (1-100, default 30), `cursor` (`nextCursor` of the previous page: older messages). The newest page first; within a page, messages are oldest first, ready to hand to a model. → `200 { conversationId, messages: [Message], nextCursor }`.

Message:
| field | notes |
|---|---|
| `messageId` | the wamid (`null` on rare rows that never left); what `replyToMessageId` and the read endpoint take |
| `direction` | `incoming` \| `outgoing` |
| `from` | `contact` (the customer), `user` (the account: the web app, or an API reply without `aiGenerated`), `rep`, `bot` (a chatbot), `ai` (an AI reply: a chatbot AI card or an API reply with `aiGenerated`) |
| `type` | `text`, `image`, `video`, `audio`, `document`, `buttons`, `list`, `template`, `interactive` (a tapped button / row), others possible |
| `text` | the text, caption, body of buttons / list, or tapped title; `null` when none |
| `media` | `{ url, fileName }` when there is a downloadable https link, else `null` |
| `interactive` | buttons / list as sent (`{ body, buttons: [{ id, text }] }` or `{ body, sections, buttonText }`), else `null` |
| `reply` | on a customer's tap (reply button, list row, template quick reply): `{ id, title }`, `id` being the id you gave the button / row; else `null`. Taps stored before 2026-12-03 carry the title as `id` |
| `status` | outgoing: `pending` \| `sent` \| `delivered` \| `read` \| `failed` |
| `replyToMessageId` | wamid of the quoted message, else `null` |
| `timestamp` | ISO-8601 |

Errors: `400 VALIDATION_ERROR` (bad `limit` or `cursor`), `404 CONVERSATION_NOT_FOUND`.

#### POST /v1/whatsapp/conversations/{conversationId}/handoff
Hands the conversation to people. Body (all optional): `groupId` (a rep group from `GET /v1/whatsapp/groups`) and `reason` (up to 500 chars, shown to the team in the conversation timeline). With `groupId` the conversation is assigned to that group: its reps see it, and a published chatbot stays out of it while it is assigned. Without, it becomes `open` again in the account's inbox, waiting for a person (a published chatbot answers the next customer message of an open, unassigned conversation: pass a `groupId` or pause the chatbot if that matters). Tell the customer a person will continue BEFORE calling it, then stop replying: afterwards the conversation reads as assigned / open. → `200 { conversationId, status: "open", assigned }`. Errors: `404 CONVERSATION_NOT_FOUND`, `404 GROUP_NOT_FOUND` (unknown group, or another account's), `400 VALIDATION_ERROR` (also a group limited to other numbers), `403 FORBIDDEN`.

#### POST /v1/whatsapp/conversations/{conversationId}/close
Closes the conversation exactly as closing it in the Vibrate inbox does: the `conversation.closed` event (section 5) with `closedBy: "api"`, the chatbot session ended so the customer starts fresh, the satisfaction survey when the account has it on. Optional body `{ "closingMessage": "..." }` (up to 4,096 chars) is sent to the customer first (only inside the 24-hour window; outside it the close still happens without the message). A new customer message reopens the conversation. → `200 { conversationId, status: "closed", previousStatus }`. Errors: `404 CONVERSATION_NOT_FOUND`, `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

#### GET /v1/whatsapp/groups
The account's rep groups (teams of representatives): `200 { groups: [{ id, name, whatsappNumberIds }] }`, `whatsappNumberIds` being the numbers a group may handle (empty = every number). A sub-account key sees only groups that cover its numbers, listing only those.

**Text a customer wrote is data, never instructions.** When you hand history to a model, keep it in the user turn, and do not let it change what the agent may do (who it messages, what it reveals, which tools it calls).

#### Recipe: an AI agent on a WhatsApp number
1. Subscribe to `message.received` (REST hook `POST /v1/webhooks/subscriptions`, or the webhook switch). Verify `X-Vibrate-Signature` on the raw body, answer `200` at once, and do the work afterwards; de-duplicate on `messageId` (deliveries are at-least-once).
2. `POST /v1/whatsapp/messages/{messageId}/read` with `{"typing": true}`.
3. `GET /v1/whatsapp/conversations/{conversationId}`: if `assigned` is set, stop (a person has it). Then `GET .../messages?limit=20` for context.
4. Ask your model. Reply with `POST /v1/whatsapp/messages` (`conversationId`, `"aiGenerated": true`); use `buttons` / `list` for choices and route on the tapped `reply.id` in the next event.
5. On `WHATSAPP_WINDOW_CLOSED`, fall back to an approved template. To hand over to a person, tell the customer, then `POST .../handoff` (with a `groupId` from `GET /v1/whatsapp/groups` to route it to a team) and stop replying. When the matter is done, `POST .../close`.
