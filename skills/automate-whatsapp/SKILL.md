---
name: automate-whatsapp
description: Build, change, test and publish WhatsApp chatbots in Vibrate (vibrate.co.il) through the API - no code running on your side. Describe a conversation (menus, buttons, lists, questions that capture answers, calls to your own API, AI replies) and turn it into a Vibrate flow canvas, save it as a draft, hand the person a simulator link, then publish or pause it. Use when the user wants a WhatsApp bot, auto-replies, a menu, lead capture or an FAQ flow on a Vibrate number.
---

# Automate WhatsApp with Vibrate chatbots

A Vibrate chatbot answers customers who write to one WhatsApp number by following a **flow**: blocks of messages wired together by the customer's taps and answers. Vibrate hosts and runs it; you only write the flow. When the user wants their OWN code or AI agent to answer instead, use the **integrate-whatsapp** skill.

## Setup

- `VIBRATE_API_KEY`: a **main-account** access key from https://www.vibrate.co.il/tokens (sub-account keys cannot use chatbots). Never print it.
- Scripts: Node 18+, no dependencies. `node scripts/chatbots.mjs --help`.

## The two states

- **Draft**: what `create` and `update` write. A draft never reaches a customer. Every write returns `testUrl`, a private simulator link (no WhatsApp message, no sign-in), and `warnings` (loose ends such as a button that leads nowhere).
- **Published**: what customers get. `publish` puts the draft live and switches the chatbot on; **it also switches off any other chatbot on the same number.** `pause` switches it off; messages then wait in the Vibrate inbox.

Publishing and pausing change what real customers get: name the chatbot and the number to the user and get a clear yes first.

## Workflow

1. Read `references/api-chatbots.md` (the canvas format and WhatsApp's limits) before writing a single node. Do not guess shapes.
2. Pick the number: `node scripts/numbers.mjs`.
3. Write the canvas to a file. Start from `assets/example-flow.json`: one trigger node (`id: "whatsapp-1"`, `data.trigger: "*"`), block nodes with ids starting `block-`, cards inside blocks sent top to bottom, edges for what leads where (`sourceHandle` = the button or list-row id for a branch).
4. `node scripts/chatbots.mjs create --name "..." --number <id> --file flow.json`. A refused canvas comes back as `CHATBOT_INVALID_FLOW` with every problem in `errors[]`: fix them all and send again.
5. Give the person the `testUrl` and fix `warnings` with `update`.
6. To change an existing bot: `get --id <id> --canvas-out flow.json`, edit that file (keep everything you did not mean to change, including `locked` cards exactly as read), then `update --id <id> --file flow.json --expected-updated-at <updatedAt>`. Card ids change on every save, so always read right before writing. `CHATBOT_CHANGED` means someone saved in the editor meanwhile: read again and reapply.
7. On the user's approval: `publish --id <id>`. `CHATBOT_PUBLISH_FAILED` (502) means the flow is live but hooking the number up at Meta failed: publish again in a minute.

## Writing a good flow

- Short messages, one question at a time. WhatsApp limits: up to 3 buttons (title 20 characters), lists up to 10 rows (title 24, description 72), message body 1,024 for buttons/lists.
- Offer a way to a person ("לדבר עם נציג") in every menu; the hand-over itself is a locked card set in the flow builder, so tell the user to add it there if they want one.
- Captured answers go into variables (latin names, `{{name}}` to reuse them); list them in `canvas.variables` with a readable `displayName`.
- An API request card sends customers' phone numbers and answers to its URL: only use an address the user gave you, and tell them what it will receive.
- AI cards take a `systemPrompt` and `greetingMessage`; keys, models and knowledge bases are set in the app.
- Keep the customer-facing text in the user's language. No em dashes in message text.

## What the API cannot do (send the user to the flow builder)

Deleting a chatbot; working hours and keyword triggers; AI keys and knowledge bases; cards that send an email, hand over to a rep group, start another chatbot or book a calendar slot (they appear as `locked` stubs). Website (Vibrate Live) flows are not in this API. The editor link is `editorUrl`.

## Scripts

| Script | Does |
|---|---|
| `numbers.mjs` | WhatsApp numbers (the `whatsappNumberId` a bot sits on) |
| `chatbots.mjs list` / `get` | chatbots; one chatbot with its canvas (draft first) |
| `chatbots.mjs create` / `update` | save a draft from a canvas file |
| `chatbots.mjs publish` / `pause` | go live / stop answering |

## References

- `references/api-chatbots.md`: endpoints, the canvas format, card types, variables, API request cards, locked cards
- `references/api-overview.md`, `references/api-errors.md`: auth, envelope, error codes
- `assets/example-flow.json`: a valid canvas to start from
