#!/usr/bin/env node
// WhatsApp chatbots: list, read, create (draft), change the flow (draft), publish, pause.
import { readJsonArg, request, requireArg, run, unwrap, VibrateError } from "./lib/vibrate.mjs";

const USAGE = `
node chatbots.mjs list
node chatbots.mjs get --id <chatbotId> [--canvas-out flow.json]
node chatbots.mjs create --name "Shop bot" --number <whatsappNumberId> --file flow.json [--description "..."]
node chatbots.mjs update --id <chatbotId> --file flow.json [--expected-updated-at <updatedAt from get>] [--name ...]
node chatbots.mjs publish --id <chatbotId>      GOES LIVE: answers real customers, switches off other bots on the number
node chatbots.mjs pause --id <chatbotId>        stops answering customers
  flow.json is the WHOLE canvas { nodes, edges, variables }. create/update only save a DRAFT; give the
  person the returned testUrl. Publish and pause change what customers get: confirm with the user first.
  A main-account key is required (sub-account keys answer SUB_ACCOUNT_FORBIDDEN).
`;

const id = (args) => encodeURIComponent(requireArg(args, "id", "from chatbots.mjs list"));

async function canvasFrom(args) {
  const canvas = await readJsonArg(args);
  if (!canvas || !Array.isArray(canvas.nodes) || !Array.isArray(canvas.edges)) {
    throw new VibrateError("--file (or --json) must hold a canvas: { nodes: [...], edges: [...], variables?: [...] }", { code: "USAGE" });
  }
  return canvas;
}

run(async (args) => {
  const [command] = args._;
  switch (command) {
    case "list":
      return unwrap(await request("GET", "/v1/whatsapp/chatbots"));
    case "get": {
      const data = unwrap(await request("GET", `/v1/whatsapp/chatbots/${id(args)}`));
      if (typeof args.canvasOut === "string") {
        const { writeFile } = await import("node:fs/promises");
        await writeFile(args.canvasOut, `${JSON.stringify(data.canvas, null, 2)}\n`);
        return { ...data, canvas: `written to ${args.canvasOut}` };
      }
      return data;
    }
    case "create":
      return unwrap(
        await request("POST", "/v1/whatsapp/chatbots", {
          body: {
            name: requireArg(args, "name"),
            whatsappNumberId: requireArg(args, "number", "from integrate-whatsapp numbers.mjs or the app"),
            ...(typeof args.description === "string" ? { description: args.description } : {}),
            canvas: await canvasFrom(args),
          },
        }),
      );
    case "update":
      return unwrap(
        await request("PUT", `/v1/whatsapp/chatbots/${id(args)}/flow`, {
          body: {
            canvas: await canvasFrom(args),
            ...(typeof args.expectedUpdatedAt === "string" ? { expectedUpdatedAt: args.expectedUpdatedAt } : {}),
            ...(typeof args.name === "string" ? { name: args.name } : {}),
            ...(typeof args.description === "string" ? { description: args.description } : {}),
          },
        }),
      );
    case "publish":
      return unwrap(await request("POST", `/v1/whatsapp/chatbots/${id(args)}/publish`));
    case "pause":
      return unwrap(await request("POST", `/v1/whatsapp/chatbots/${id(args)}/pause`));
    default:
      throw new VibrateError("Pick a command: list, get, create, update, publish or pause", { code: "USAGE" });
  }
}, USAGE, { positionals: 1 });
