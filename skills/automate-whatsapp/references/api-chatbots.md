<!-- Generated from https://www.vibrate.co.il/vibrate-api-skill.md (version 2026-12-03), topic "chatbots". Do not edit by hand: run scripts/export-agent-skill-references.ts in vibrate-next. -->
### 4.5 WhatsApp chatbots

A chatbot answers customers who write to one WhatsApp number, following a **flow**: blocks of messages wired together by the customer's taps and answers. These endpoints list chatbots, read a flow, create a chatbot from a flow, replace a flow, and switch a chatbot on or off. They need a main-account key (a sub-account key answers `403 SUB_ACCOUNT_FORBIDDEN`).

Two states, like the flow builder in the web app:
- **Draft**: what `POST /v1/whatsapp/chatbots` and `PUT .../flow` write. A draft never reaches a customer.
- **Published**: what customers get. `POST .../publish` makes the draft the published flow and switches the chatbot on. A new chatbot is created switched off.

One phone number runs one chatbot: publishing a chatbot switches off any other chatbot on the same number.

| method | path | what it does |
|---|---|---|
| GET | `/v1/whatsapp/chatbots` | list the account's chatbots |
| POST | `/v1/whatsapp/chatbots` | create a chatbot from a canvas (draft, switched off) |
| GET | `/v1/whatsapp/chatbots/{chatbotId}` | one chatbot with its canvas and variables |
| PUT | `/v1/whatsapp/chatbots/{chatbotId}/flow` | replace the draft flow |
| POST | `/v1/whatsapp/chatbots/{chatbotId}/publish` | put the draft live, switch the chatbot on |
| POST | `/v1/whatsapp/chatbots/{chatbotId}/pause` | switch the chatbot off (flow kept) |

**Chatbot object** (in every answer as `data.chatbot`, or `data.chatbots[]` in the list): `{ "id", "name", "description", "whatsappNumberId", "phoneNumber", "isActive", "published", "hasDraftChanges", "lastPublishedAt", "updatedAt", "editorUrl", "testUrl" }`. `isActive`: answering customers now. `published`: has a published flow. `hasDraftChanges`: has a draft that is not published. `editorUrl`: the flow builder in the web app (needs the owner to be signed in). `testUrl`: a private link that runs the current flow (the draft first) in a simulator in the browser, with no WhatsApp message sent and no sign-in; hand it to the person who has to approve the bot. It is `null` for a chatbot that was never given one in the web app or through this API.

#### GET /v1/whatsapp/chatbots
-> `200 { success, statusCode, data: { "chatbots": [ chatbot ] }, message }`, newest first. Website-chat (Vibrate Live) flows are not listed.

#### GET /v1/whatsapp/chatbots/{chatbotId}
-> `200 { ..., data: { "chatbot", "flowSource": "draft" | "published" | "empty", "canvas": { "version", "nodes", "edges" }, "variables": [ { "name", "displayName", "type" } ] } }`. `canvas` is the draft when there is one, else the published flow. `404 CHATBOT_NOT_FOUND` for an unknown id or a chatbot of another account.

#### POST /v1/whatsapp/chatbots
Body: `{ "name" (1-80 chars), "whatsappNumberId" (from GET /v1/whatsapp/numbers), "canvas", "description"? (max 500) }` -> `201 { ..., data: { "chatbot", "warnings": [] } }`.

#### PUT /v1/whatsapp/chatbots/{chatbotId}/flow
Body: `{ "canvas", "expectedUpdatedAt"?, "name"?, "description"? }` -> `200 { ..., data: { "chatbot", "warnings": [] } }`. The canvas is the WHOLE flow: it replaces the draft. Always `GET` the chatbot first, change that canvas and send all of it back. Pass the `updatedAt` you read as `expectedUpdatedAt`: if the chatbot changed since (someone saved in the flow builder), the call answers `409 CHATBOT_CHANGED` and nothing is written. The previous flow stays in the flow builder's version history.

`warnings` (create and update) lists loose ends the flow was saved with, e.g. a button no edge leaves from. Fix them before publishing.

#### POST /v1/whatsapp/chatbots/{chatbotId}/publish
No body -> `200 { ..., data: { "chatbot", "flowChanged", "deactivatedChatbots" } }`. `flowChanged` is false when there was no draft (the chatbot was only switched on); `deactivatedChatbots` counts the other chatbots on that phone number that were switched off. From this moment the chatbot answers real customers, so get a person's approval first.

#### POST /v1/whatsapp/chatbots/{chatbotId}/pause
No body -> `200 { ..., data: { "chatbot" } }`. The chatbot stops answering; incoming messages wait in the inbox for a person. Publish switches it back on.

Errors (all six): `400 VALIDATION_ERROR` (name / whatsappNumberId / body shape; details in `errors[]`), `400 CHATBOT_INVALID_FLOW` (the canvas broke a rule below; `errors[]` lists every problem, fix all and resend; nothing was saved), `400 CHATBOT_LIMIT_REACHED` (50 chatbots on one number), `400 CHATBOT_NOTHING_TO_PUBLISH` (no flow saved yet), `400 CHATBOT_NUMBER_NOT_READY` (the number is not connected to Meta yet), `403 FORBIDDEN` (the number belongs to another account), `404 CHATBOT_NOT_FOUND` / `WHATSAPP_NUMBER_NOT_FOUND`, `409 CHATBOT_CHANGED`, `502 CHATBOT_PUBLISH_FAILED` (the flow was published but Meta's incoming-message hookup failed; publish again in a minute), `502` / `504 WHATSAPP_GATEWAY_ERROR` (transient; after one on a write, `GET` the chatbot to see whether it was applied before retrying).

#### The flow canvas

```json
{
  "nodes": [
    { "id": "whatsapp-1", "type": "trigger", "data": { "trigger": "*" } },
    { "id": "block-welcome", "type": "block", "data": { "blockName": "Welcome", "cards": [
      { "id": "hello", "type": "text", "content": "Hi! This is the Acme shop." },
      { "id": "menu", "type": "buttons", "buttonsData": { "headerType": "none", "body": "How can we help?",
          "buttons": [ { "id": "btn-order", "text": "My order" }, { "id": "btn-human", "text": "Talk to a person" } ] } }
    ] } },
    { "id": "block-order", "type": "block", "data": { "blockName": "Order", "cards": [
      { "id": "ask-order", "type": "capture-text", "content": "What is your order number?", "captureVariableName": "order_number" },
      { "id": "thanks", "type": "text", "content": "Thanks, checking order {{order_number}}." }
    ] } },
    { "id": "block-human", "type": "block", "data": { "blockName": "Hand over", "cards": [
      { "id": "handoff", "type": "set-status", "setStatusData": { "status": "handled", "notifyMessage": "One of us will answer here shortly." } }
    ] } }
  ],
  "edges": [
    { "source": "whatsapp-1", "target": "block-welcome" },
    { "source": "block-welcome", "target": "block-order", "sourceHandle": "button-menu-btn-order" },
    { "source": "block-welcome", "target": "block-human", "sourceHandle": "button-menu-btn-human" },
    { "source": "block-order", "target": "block-human", "sourceHandle": "default" }
  ],
  "variables": [ { "name": "order_number", "displayName": "Order number" } ]
}
```

**Nodes.** `{ id, type, data, position? }`. `position` (`{ x, y }`) is optional: nodes sent without one are laid out automatically, and positions read from an existing chatbot should be sent back unchanged so the owner's arrangement is kept.
- **trigger**: where a conversation starts. `data.trigger` is `"*"` (any first message; id must be `whatsapp-1`) or a keyword (id starts with `trigger-`). Use exactly one `"*"` trigger unless keyword entry points were asked for.
- **block**: id starts with `block-`. `data.blockName` is its title in the flow builder; `data.cards` are sent top to bottom. Every block needs at least one card and must be reachable from a trigger through edges.

**Edges.** `{ source, target, sourceHandle? }` (an `id` is optional). `sourceHandle` says which exit of the source block the edge leaves from:
- none: only from a trigger node to its first block.
- `"default"`: when the block's cards are done (after the last card, or after a question card got its answer), continue to `target`.
- `"button-<cardId>-<buttonId>"`: the customer tapped that button.
- `"list-<cardId>-<rowId>"`: the customer chose that list row.
- `"condition-<cardId>-true"` / `"condition-<cardId>-false"`: the two outcomes of a condition card.
A block that ends with buttons or a branching list must NOT also have a `"default"` edge: the tap decides. A block with no outgoing edge ends the conversation there.

**Cards** (`{ id, type, ... }`; ids are short latin slugs, unique within their block; button ids and list row ids must be unique across the WHOLE canvas):

| type | fields | notes |
|---|---|---|
| `text` | `content` | max 4,096 chars. WhatsApp formatting: `*bold*`, `_italic_` |
| `image` | `imageUrl`, `caption`? | public https link to a JPG or PNG |
| `document` | `documentUrl`, `fileName`? | public https link, e.g. a PDF |
| `capture-text` | `content` (the question), `captureVariableName`, `captureValidation`? | waits for the reply, stores it in the variable, then follows the block's `"default"` edge. `captureValidation`: `{ "type": "phone_il" | "phone_intl" | "email" | "number" | "israeli_id" | "hebrew_name" }` re-asks until the reply fits |
| `buttons` | `buttonsData: { headerType: "none", body, footer?, buttons: [ { id, text } ] }` | 1-3 buttons, `text` max 20 chars, `body` max 1,024; one `button-...` edge per button |
| `list` | `listData: { headerType: "none", body, footer?, buttonText, sections: [ { id, title, rows: [ { id, title, description? } ] } ] }` | 1-10 rows in total, row `title` max 24 chars, `description` max 72, `buttonText` max 20. Branching: one `list-...` edge per row. Or add `"captureVariableName"` to `listData` to store the chosen row's title and continue on `"default"` (then no row edges) |
| `condition` | `conditionData: { conditionType: "variable", logicOperator: "and" | "or", rules: [ { id, variableName, operator, compareValue } ] }` | operators: `equals`, `not_equals`, `contains`, `not_contains`, `starts_with`, `ends_with`, `greater_than`, `less_than`, `is_set`, `is_not_set`. Wire both `condition-...-true` and `condition-...-false` |
| `cta` | `ctaData: { body, buttonText, url }` | a link button; `buttonText` max 20, `url` https. To open a chat with a person: `https://wa.me/9725XXXXXXXX` |
| `delay` | `delayData: { seconds, showTypingIndicator: true }` | a pause of 1-300 seconds between messages |
| `set-status` | `setStatusData: { status: "handled" | "closed", notifyMessage? }` | `handled`: hand the conversation to a person (the bot goes silent, the team answers in the Vibrate inbox, in the same chat). `closed`: end the conversation |
| `close-session` | `closeSessionData: { closingMessage? }` | ends the bot session; the next message starts the flow again |
| `api-request` | `apiRequestData: { url, method, headers?: [ { key, value } ], bodyTemplate?, responseVariableName?, responseJsonPath?, responseFormat?, responseMappings?: [ { variableName, jsonPath, format? } ] }` | calls an API when the flow reaches the card, then continues with the next card. See "API request cards" below |
| `ai-response` | `aiResponseData: { systemPrompt, greetingMessage? }` | an AI model answers the customer's free-text questions from here on, using the account's knowledge bases. Only these two fields are written through the API; the model and knowledge settings are set in the flow builder, and the account needs an AI key there. Make it the last card of its block |

**Variables.** A captured answer is stored under its variable name (latin letters, digits and underscores; not starting with a digit). Write `{{variable_name}}` in any later text, body or url to insert it. List each captured variable in `canvas.variables` with a `displayName` so it has a readable name in the web app.

**API request cards.** The card calls `url` (https, a public address; `{{variables}}` allowed in the path and query, not in the host) with `method` `GET | POST | PUT | DELETE` from Vibrate's servers, then the flow continues.
- What is sent: on `GET`, the conversation's context is added as query parameters (`phone`, `message`, `contactName`, `conversationId`, every captured variable, `timestamp`). On other methods the body is `bodyTemplate` when you give one, else an automatic JSON `{ phone, message, contactName, conversationId, variables: {...}, timestamp }`. A body is sent as `application/json` unless a `Content-Type` header says otherwise, and values inserted into a JSON body are escaped for you, so write `"name": "{{name}}"` with the quotes.
- Variables usable in `url`, header values and `bodyTemplate`: every captured variable, plus `{{_phone}}` (the customer's number), `{{_message}}` (their last message), `{{_contact_name}}`, `{{_conversation_id}}`, `{{_date}}` and `{{_time}}`.
- Reading the answer: `responseVariableName` stores the response in a variable for later cards (`{{order_status}}`). `responseJsonPath` picks one value out of a JSON answer (`$.status`, `$.items[0].name`); without it the whole body is stored. `responseFormat` shapes a list: `auto` (default), `first_item`, `last_item`, `join_comma`, `join_newline`, `count`, `json`. `responseMappings` stores more values from the same answer, one variable per path. To act on the answer, follow the card with a `condition` card on that variable.
- Header values are secrets: they are never returned. A card read from a chatbot shows every header as `{ "key", "value": "***" }`. Send `"***"` back to keep the stored value, or a new value to replace it. A stored value is kept only while the card's URL stays on the same host; point the card at another host and you must send the real values again.
- A failed call does not stop the conversation. When the server cannot be reached the variable is left unset; when it answers with an error, or the path is not in the answer, the variable holds the raw answer. So check the value with a `condition` card before relying on it, and give the customer a sensible path when it is not what you expect.
- The card sends customer data (phone number, messages, answers) to the URL. Only use an address the account owner gave you.

**Locked cards.** A canvas read from an existing chatbot may contain cards like `{ "id", "type": "send-email", "locked": true, "label" }`. These are cards whose settings exist only in the flow builder: emails, hand-over to a rep group, another chatbot, calendar booking, older webhook cards, video, audio, sticker, location and contact cards. Their settings are not returned. Send a locked card back as it was read to keep it (you may move it or delete it); it cannot be created or changed through the API. Card ids are reassigned on every save, so a locked card is only recognised on a canvas read just before the write: read, change, write.

**Writing a good flow.**
- One question per message. Prefer buttons (up to 3 choices) or a list (up to 10) over free text when the answers are known: taps cannot be misspelled.
- Start with a short greeting and a menu. Give every path an end: an answer, a link (`cta`), or a hand-over to a person (`set-status` `handled`).
- Write customer-facing text in the customer's language. Never use an em dash; use a hyphen.
- The whole canvas may not pass 150,000 characters of JSON, 300 nodes, or 40 cards in one block.

**Recommended sequence.** `GET /v1/whatsapp/numbers` -> `POST /v1/whatsapp/chatbots` -> give the person `testUrl` and fix `warnings` with `PUT .../flow` -> on their approval `POST .../publish`.
