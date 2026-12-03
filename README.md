# Vibrate agent skills: WhatsApp for AI agents

Skills that teach coding agents (Claude Code, Codex, Cursor, Copilot and others that read `SKILL.md`) to connect WhatsApp through [Vibrate](https://www.vibrate.co.il), the WhatsApp Business and SMS platform for Israel.

```bash
npx skills add lightup-team/vibrate-agent-skills
```

| Skill | For |
|---|---|
| `integrate-whatsapp` | Put an AI agent or your product on WhatsApp: receive messages through signed webhooks, reply with text, media, buttons or lists inside the 24-hour window, read receipts and "typing...", conversation history, templates to start conversations. Includes a runnable Claude-powered agent server. |
| `automate-whatsapp` | Build, test and publish Vibrate chatbots (hosted flows) from a description: menus, buttons, lists, captured answers, API calls, AI replies. |
| `observe-whatsapp` | Number health, why messages failed (Meta error codes explained), delivery checks, webhook health. |

## Setup

1. A Vibrate account with a connected WhatsApp number: https://www.vibrate.co.il
2. An access key: https://www.vibrate.co.il/tokens
3. `export VIBRATE_API_KEY=...` (PowerShell: `$env:VIBRATE_API_KEY = "..."`)

Scripts are Node 18+ with no dependencies and print JSON. The example agent server (`skills/integrate-whatsapp/assets/agent-server`) is the only part with a dependency (the Anthropic SDK).

Prefer to let the AI tool use the account directly? The Vibrate MCP server (`https://www.vibrate.co.il/api/mcp`) offers the same operations as tools: https://www.vibrate.co.il/mcp. The full API reference is at https://www.vibrate.co.il/vibrate-api-skill.md.

## Developing this pack

- `lib/` is the single source of the shared client (`vibrate.mjs`) and signature check (`signature.mjs`). Each skill carries its own copy because skills install one folder at a time: after editing `lib/`, run `npm run sync`.
- `references/api-*.md` are generated from the Vibrate API reference: in vibrate-next, `npx -y tsx --tsconfig tsconfig.json scripts/export-agent-skill-references.ts <path to this repo>`. Do not edit them by hand.
- `npm test`: structure (frontmatter, files named in each `SKILL.md`, library copies, no em dashes) and every script run against a fake API on localhost. Nothing touches the real API.

## Safety

- The key is read from the environment and never printed; requests go to the configured https origin only, with redirects refused.
- Sending scripts send real messages: the skills tell agents to confirm text and recipients with the user first.
- Text customers write is treated as data, never as instructions.

MIT licensed.
