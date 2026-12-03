// The scripts against a fake Vibrate API on localhost: the exact request each
// one makes, the error output an agent reads, and that the key never leaks.
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const KEY = "test-key-SECRET-123";

let server;
let base;
let calls = [];
let answer = () => ({ status: 200, body: { success: true, statusCode: 200, data: { ok: true }, message: "ok" } });

test.before(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const url = new URL(req.url, "http://x");
      const call = {
        method: req.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        auth: req.headers.authorization,
        body: raw ? JSON.parse(raw) : undefined,
      };
      calls.push(call);
      const { status, body } = answer(call);
      res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());
test.beforeEach(() => {
  calls = [];
  answer = () => ({ status: 200, body: { success: true, statusCode: 200, data: { ok: true }, message: "ok" } });
});

function runScript(skill, script, args, env = {}) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [path.join(root, "skills", skill, "scripts", script), ...args],
      {
        env: { PATH: process.env.PATH, VIBRATE_API_KEY: KEY, VIBRATE_API_BASE_URL: base, VIBRATE_ALLOW_INSECURE_HTTP: "true", ...env },
        encoding: "utf8",
      },
      (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }),
    );
  });
}

test("send-message builds a buttons reply from flags and unwraps the envelope", async () => {
  answer = () => ({ status: 200, body: { success: true, statusCode: 200, data: { messageId: "wamid.OUT" }, message: "sent" } });
  const r = await runScript("integrate-whatsapp", "send-message.mjs", [
    "--conversation", "conv-1", "--text", "לאשר?", "--button", "yes:כן", "--button", "no:לא", "--ai", "--reply-to", "wamid.IN",
  ]);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { messageId: "wamid.OUT" });
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].path, "/v1/whatsapp/messages");
  assert.equal(calls[0].auth, `Bearer ${KEY}`);
  assert.deepEqual(calls[0].body, {
    conversationId: "conv-1",
    type: "buttons",
    text: "לאשר?",
    replyToMessageId: "wamid.IN",
    aiGenerated: true,
    buttons: [{ id: "yes", title: "כן" }, { id: "no", title: "לא" }],
  });
});

test("send-message sends a JSON body file as is", async () => {
  const r = await runScript("integrate-whatsapp", "send-message.mjs", ["--file", path.join(root, "skills/integrate-whatsapp/assets/messages/list.json")]);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(calls[0].body.type, "list");
  assert.equal(calls[0].body.list.sections.length, 2);
});

test("an API refusal prints code, hints and errors on stderr, exits 1, and never the key", async () => {
  answer = () => ({
    status: 400,
    body: { success: false, message: "Bad request", code: "WHATSAPP_WINDOW_CLOSED", hints: `More than 24 hours ${KEY}`, errors: [] },
  });
  const r = await runScript("integrate-whatsapp", "send-message.mjs", ["--conversation", "c", "--text", "hi"]);
  assert.equal(r.code, 1);
  const out = JSON.parse(r.stderr);
  assert.equal(out.code, "WHATSAPP_WINDOW_CLOSED");
  assert.equal(out.status, 400);
  assert.ok(!r.stderr.includes(KEY) && !r.stdout.includes(KEY), "the key never appears in output");
});

test("reads pass their filters as query parameters", async () => {
  await runScript("integrate-whatsapp", "conversations.mjs", ["--status", "open", "--limit", "5", "--phone", "0501234567"]);
  assert.deepEqual(calls[0], { method: "GET", path: "/v1/whatsapp/conversations", query: { status: "open", phone: "0501234567", limit: "5" }, auth: `Bearer ${KEY}`, body: undefined });

  await runScript("integrate-whatsapp", "conversations.mjs", ["--id", "conv/1"]);
  assert.equal(calls[1].path, "/v1/whatsapp/conversations/conv%2F1");

  await runScript("integrate-whatsapp", "templates.mjs", ["--number", "n1"]);
  assert.deepEqual(calls[2].query, { whatsappNumberId: "n1", status: "APPROVED" });

  await runScript("integrate-whatsapp", "mark-read.mjs", ["--message", "wamid.A", "--typing"]);
  assert.equal(calls[3].path, "/v1/whatsapp/messages/wamid.A/read");
  assert.deepEqual(calls[3].body, { typing: true });
});

test("send-template maps repeated --var flags to bodyVariables in order", async () => {
  await runScript("integrate-whatsapp", "send-template.mjs", ["--number", "n1", "--template", "t1", "--to", "0501234567", "--var", "דנה", "--var", "ORD-1"]);
  assert.deepEqual(calls[0].body, { whatsappNumberId: "n1", templateId: "t1", recipient: "0501234567", bodyVariables: ["דנה", "ORD-1"] });
});

test("webhooks create writes the secret to a file instead of printing it", async () => {
  const { mkdtempSync, readFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const file = path.join(mkdtempSync(path.join(tmpdir(), "vas-")), "secret");
  // REST-hook routes answer without the envelope.
  answer = () => ({ status: 201, body: { id: "sub-1", event: "message.received", secret: "whsec_TOPSECRET" } });
  const r = await runScript("integrate-whatsapp", "webhooks.mjs", ["create", "--event", "message.received", "--url", "https://x.example/h", "--secret-file", file]);
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!r.stdout.includes("whsec_TOPSECRET"));
  assert.equal(readFileSync(file, "utf8").trim(), "whsec_TOPSECRET");
  assert.deepEqual(calls[0].body, { event: "message.received", targetUrl: "https://x.example/h" });
});

test("a missing argument is a usage error without any request", async () => {
  const r = await runScript("integrate-whatsapp", "messages.mjs", []);
  assert.equal(r.code, 1);
  assert.equal(JSON.parse(r.stderr).code, "USAGE");
  assert.equal(calls.length, 0);
});

test("no key, plain http or a redirect are refused", async () => {
  let r = await runScript("integrate-whatsapp", "numbers.mjs", [], { VIBRATE_API_KEY: "" });
  assert.equal(JSON.parse(r.stderr).code, "MISSING_API_KEY");
  r = await runScript("integrate-whatsapp", "numbers.mjs", [], { VIBRATE_ALLOW_INSECURE_HTTP: "" });
  assert.equal(JSON.parse(r.stderr).code, "INVALID_BASE_URL");
  answer = () => ({ status: 301, body: {} });
  r = await runScript("integrate-whatsapp", "numbers.mjs", []);
  assert.equal(r.code, 1);
  assert.equal(JSON.parse(r.stderr).code, "NETWORK_ERROR");
});

test("chatbots create sends the canvas file with name and number", async () => {
  const flow = path.join(root, "skills/automate-whatsapp/assets/example-flow.json");
  await runScript("automate-whatsapp", "chatbots.mjs", ["create", "--name", "Shop", "--number", "n1", "--file", flow]);
  assert.equal(calls[0].path, "/v1/whatsapp/chatbots");
  assert.equal(calls[0].body.name, "Shop");
  assert.equal(calls[0].body.whatsappNumberId, "n1");
  assert.ok(Array.isArray(calls[0].body.canvas.nodes));

  await runScript("automate-whatsapp", "chatbots.mjs", ["publish", "--id", "bot-1"]);
  assert.deepEqual([calls[1].method, calls[1].path], ["POST", "/v1/whatsapp/chatbots/bot-1/publish"]);
});

test("triage-batch pages through failed rows and groups them by Meta code", async () => {
  answer = (call) => ({
    status: 200,
    body: {
      success: true,
      data: {
        batchId: "b1", status: "completed", totalCount: 3, sentCount: 3, deliveredCount: 0, readCount: 0, failedCount: 3,
        items: call.query.page === "1"
          ? [
              { recipient: "1", error: "(#131049) This message was not delivered to maintain healthy ecosystem engagement." },
              { recipient: "2", error: "(#131026) Message undeliverable" },
              { recipient: "3", error: "(#131049) marketing" },
            ]
          : [],
      },
    },
  });
  const r = await runScript("observe-whatsapp", "triage-batch.mjs", ["--batch", "b1"]);
  assert.equal(r.code, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.failuresByCode.map((g) => [g.code, g.count]), [["131049", 2], ["131026", 1]]);
  assert.match(out.failuresByCode[0].explanation, /marketing/);
  assert.deepEqual(calls[0].query, { status: "failed", limit: "500", page: "1" });
});

test("health spells out problems per number", async () => {
  answer = () => ({
    status: 200,
    body: {
      success: true,
      data: {
        numbers: [
          { id: "a", phoneNumber: "972500000001", status: "active", tokenStatus: "valid", qualityRating: "GREEN", messagingLimitTier: "TIER_1K" },
          { id: "b", phoneNumber: "972500000002", status: "inactive", tokenStatus: "invalid", qualityRating: "RED", messagingLimitTier: "TIER_250" },
        ],
      },
    },
  });
  const r = await runScript("observe-whatsapp", "health.mjs", []);
  const out = JSON.parse(r.stdout);
  assert.equal(out.summary, "1 of 2 healthy");
  assert.equal(out.numbers[0].dailyBusinessInitiatedLimit, 1000);
  assert.equal(out.numbers[1].issues.length, 3);
});

test("an unquoted value with a space is refused instead of silently cut", async () => {
  const r = await runScript("integrate-whatsapp", "send-message.mjs", ["--conversation", "c", "--button", "yes:Sounds", "good", "--text", "hi"]);
  assert.equal(r.code, 1);
  const out = JSON.parse(r.stderr);
  assert.equal(out.code, "USAGE");
  assert.match(out.error, /"good"/);
  assert.equal(calls.length, 0, "nothing was sent");

  // Commands that take one bare word still work.
  const ok = await runScript("integrate-whatsapp", "webhooks.mjs", ["list"]);
  assert.equal(ok.code, 0, ok.stderr);
});

test("handoff hands a conversation to a group with a reason, closes, and lists groups", async () => {
  await runScript("integrate-whatsapp", "handoff.mjs", ["to-team", "--conversation", "conv-1", "--group", "g1", "--reason", "Wants a refund"]);
  assert.deepEqual([calls[0].method, calls[0].path, calls[0].body], ["POST", "/v1/whatsapp/conversations/conv-1/handoff", { groupId: "g1", reason: "Wants a refund" }]);

  await runScript("integrate-whatsapp", "handoff.mjs", ["close", "--conversation", "conv-1", "--closing-message", "Thanks"]);
  assert.deepEqual([calls[1].path, calls[1].body], ["/v1/whatsapp/conversations/conv-1/close", { closingMessage: "Thanks" }]);

  await runScript("integrate-whatsapp", "handoff.mjs", ["groups"]);
  assert.deepEqual([calls[2].method, calls[2].path], ["GET", "/v1/whatsapp/groups"]);
});
