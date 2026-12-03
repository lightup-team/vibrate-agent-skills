#!/usr/bin/env node
// Print the LIVE Vibrate API reference for one topic (the bundled references/ may be older).
import { run, USER_AGENT, VibrateError } from "./lib/vibrate.mjs";

const USAGE = `
node reference.mjs <topic>
  topics: overview, whatsapp, conversations, chatbots, webhooks, errors, sms, contact_lists, all
`;

const SKILL_URL = "https://www.vibrate.co.il/vibrate-api-skill.md";
const TOPIC_SECTIONS = {
  overview: ["intro", "1", "2", "3", "7", "8"],
  sms: ["4.1", "4.2"],
  contact_lists: ["4.3"],
  whatsapp: ["4.4"],
  chatbots: ["4.5"],
  conversations: ["4.6"],
  webhooks: ["5"],
  errors: ["6"],
};

function split(markdown) {
  const sections = new Map([["intro", []]]);
  let current = "intro";
  for (const line of markdown.split("\n")) {
    const key = line.match(/^## (\d+)\. /)?.[1] ?? line.match(/^### (4\.\d+) /)?.[1];
    if (key) {
      current = key;
      if (!sections.has(current)) sections.set(current, []);
    }
    sections.get(current).push(line);
  }
  return sections;
}

run(async (args) => {
  const topic = args._[0];
  if (!topic || (topic !== "all" && !TOPIC_SECTIONS[topic])) {
    throw new VibrateError(`Pick a topic: ${[...Object.keys(TOPIC_SECTIONS), "all"].join(", ")}`, { code: "USAGE" });
  }
  const response = await fetch(SKILL_URL, { redirect: "error", headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new VibrateError(`Could not read ${SKILL_URL} (HTTP ${response.status})`);
  const markdown = await response.text();
  const text =
    topic === "all"
      ? markdown
      : TOPIC_SECTIONS[topic].map((key) => (split(markdown).get(key) || []).join("\n").trim()).filter(Boolean).join("\n\n");
  if (!text) throw new VibrateError(`The live reference has no "${topic}" section yet; use the bundled references/ files`);
  process.stdout.write(`${text}\n`);
}, USAGE, { positionals: 1 });
