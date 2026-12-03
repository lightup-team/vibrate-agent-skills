#!/usr/bin/env node
// Free-form reply (text, media, buttons, list) to a customer who wrote in the last 24 hours.
import { readJsonArg, request, run, unwrap, VibrateError } from "./lib/vibrate.mjs";

const USAGE = `
node send-message.mjs --conversation <conversationId> --text "Hi Dana"            (text)
node send-message.mjs --number <whatsappNumberId> --to <phone> --text "..."      (address by phone instead)
node send-message.mjs --conversation <id> --type image --media-url https://... [--text caption]
node send-message.mjs --conversation <id> --type document --media-url https://... --file-name invoice.pdf
node send-message.mjs --conversation <id> --type buttons --text "Pick up today?" --button yes:Yes --button no:Tomorrow
node send-message.mjs --json '{"conversationId":"...","type":"list","text":"Choose","list":{...}}'   (any body)
  Options: --reply-to <wamid> quotes a message, --ai marks the reply as AI in the Vibrate inbox, --header/--footer for buttons.
  Sends a REAL message. Only inside the 24-hour window; WHATSAPP_WINDOW_CLOSED means use send-template.mjs.
  On a timeout the message may have been sent: run messages.mjs before sending again.
`;

function buildBody(args) {
  const body = {};
  if (typeof args.conversation === "string") body.conversationId = args.conversation;
  if (typeof args.number === "string") body.whatsappNumberId = args.number;
  if (typeof args.to === "string") body.recipient = args.to;
  body.type = typeof args.type === "string" ? args.type : args.button ? "buttons" : "text";
  if (typeof args.text === "string") body.text = args.text;
  if (typeof args.mediaUrl === "string") body.mediaUrl = args.mediaUrl;
  if (typeof args.fileName === "string") body.fileName = args.fileName;
  if (typeof args.header === "string") body.header = args.header;
  if (typeof args.footer === "string") body.footer = args.footer;
  if (typeof args.replyTo === "string") body.replyToMessageId = args.replyTo;
  if (args.ai === true) body.aiGenerated = true;
  if (args.button) {
    body.buttons = [].concat(args.button).map((spec) => {
      const text = String(spec);
      const colon = text.indexOf(":");
      if (colon <= 0) throw new VibrateError(`--button must be id:Title, got "${text}"`, { code: "USAGE" });
      return { id: text.slice(0, colon), title: text.slice(colon + 1) };
    });
  }
  return body;
}

run(async (args) => {
  const body = (await readJsonArg(args)) ?? buildBody(args);
  return unwrap(await request("POST", "/v1/whatsapp/messages", { body }));
}, USAGE);
