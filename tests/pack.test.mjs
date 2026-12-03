// The pack's structural promises: every skill installs and reads correctly
// on its own (`npx skills add` copies one skill folder at a time).
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LIB_COPIES } from "../sync-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillsDir = path.join(root, "skills");
const skills = readdirSync(skillsDir).filter((name) => existsSync(path.join(skillsDir, name, "SKILL.md")));

function frontmatter(markdown) {
  const match = markdown.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(match, "SKILL.md starts with a --- frontmatter block");
  const fields = {};
  for (const line of match[1].split("\n")) {
    const colon = line.indexOf(":");
    if (colon > 0) fields[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return fields;
}

test("there are the three skills", () => {
  assert.deepEqual(skills.sort(), ["automate-whatsapp", "integrate-whatsapp", "observe-whatsapp"]);
});

for (const skill of skills) {
  const dir = path.join(skillsDir, skill);
  const md = readFileSync(path.join(dir, "SKILL.md"), "utf8");

  test(`${skill}: frontmatter name matches the folder and the description fits`, () => {
    const fields = frontmatter(md);
    assert.equal(fields.name, skill);
    assert.match(fields.name, /^[a-z0-9-]+$/);
    assert.ok(fields.description && fields.description.length > 80 && fields.description.length <= 1024, "description 80-1024 chars");
  });

  test(`${skill}: every script, reference and asset SKILL.md names exists in the skill`, () => {
    const named = new Set();
    for (const m of md.matchAll(/`((?:scripts|references|assets)\/[^`\s]+?)`/g)) named.add(m[1].replace(/\*\.json$/, ""));
    for (const m of md.matchAll(/node scripts\/([a-z-]+\.mjs)/g)) named.add(`scripts/${m[1]}`);
    for (const m of md.matchAll(/\| `([a-z-]+\.mjs)`/g)) named.add(`scripts/${m[1]}`);
    for (const m of md.matchAll(/\| `([a-z-]+\.mjs) /g)) named.add(`scripts/${m[1]}`);
    for (const rel of named) assert.ok(existsSync(path.join(dir, rel)), `${skill}/${rel} is named in SKILL.md but missing`);
  });

  test(`${skill}: every script answers --help without a key or network`, () => {
    const scripts = readdirSync(path.join(dir, "scripts")).filter((f) => f.endsWith(".mjs"));
    assert.ok(scripts.length > 0);
    for (const script of scripts) {
      const out = execFileSync(process.execPath, [path.join(dir, "scripts", script), "--help"], {
        env: { PATH: process.env.PATH },
        encoding: "utf8",
      });
      assert.match(out, /node /, `${script} --help prints usage`);
    }
  });

  test(`${skill}: no em dash anywhere in the skill`, () => {
    const walk = (d) =>
      readdirSync(d, { withFileTypes: true }).filter((e) => e.name !== "node_modules").flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const file of walk(dir)) {
      if (!/\.(md|mjs|json)$/.test(file)) continue;
      assert.ok(!readFileSync(file, "utf8").includes("—"), `em dash in ${path.relative(root, file)}`);
    }
  });
}

test("every copy of the shared library matches lib/ (run node sync-lib.mjs)", () => {
  for (const [file, targets] of Object.entries(LIB_COPIES)) {
    const source = readFileSync(path.join(root, "lib", file), "utf8");
    for (const target of targets) {
      assert.equal(readFileSync(path.join(root, target, file), "utf8"), source, `${target}/${file} drifted`);
    }
  }
});

test("every script that imports the library finds it inside its own skill", () => {
  for (const skill of skills) {
    for (const script of readdirSync(path.join(skillsDir, skill, "scripts")).filter((f) => f.endsWith(".mjs"))) {
      const text = readFileSync(path.join(skillsDir, skill, "scripts", script), "utf8");
      for (const m of text.matchAll(/from "(\.\/lib\/[^"]+)"/g)) {
        assert.ok(existsSync(path.join(skillsDir, skill, "scripts", m[1])), `${skill}/scripts/${script} imports missing ${m[1]}`);
      }
    }
  }
});

test("the example flow is the reference's own (validated) canvas example", () => {
  const ref = readFileSync(path.join(skillsDir, "automate-whatsapp/references/api-chatbots.md"), "utf8");
  const block = ref.match(/#### The flow canvas[\s\S]*?```json\n([\s\S]*?)```/);
  assert.ok(block, "the reference has a JSON canvas example");
  const example = JSON.parse(readFileSync(path.join(skillsDir, "automate-whatsapp/assets/example-flow.json"), "utf8"));
  assert.deepEqual(example, JSON.parse(block[1]));
});

test("sample payloads are valid JSON", () => {
  const dir = path.join(skillsDir, "integrate-whatsapp/assets");
  for (const file of ["message-received-event.json", ...readdirSync(path.join(dir, "messages")).map((f) => `messages/${f}`)]) {
    JSON.parse(readFileSync(path.join(dir, file), "utf8"));
  }
});
