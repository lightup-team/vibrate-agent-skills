#!/usr/bin/env node
// Copy the shared library (lib/) into every place that needs its own copy.
// `npx skills add` installs each skill folder on its own, so a skill cannot
// import from the repository root. Run after changing anything in lib/;
// tests/pack.test.mjs fails when a copy drifts.
import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

/** lib file -> folders that carry a copy. */
export const LIB_COPIES = {
  "vibrate.mjs": [
    "skills/integrate-whatsapp/scripts/lib",
    "skills/integrate-whatsapp/assets/agent-server/lib",
    "skills/automate-whatsapp/scripts/lib",
    "skills/observe-whatsapp/scripts/lib",
  ],
  "signature.mjs": ["skills/integrate-whatsapp/scripts/lib", "skills/integrate-whatsapp/assets/agent-server/lib"],
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [file, targets] of Object.entries(LIB_COPIES)) {
    for (const target of targets) {
      mkdirSync(path.join(root, target), { recursive: true });
      copyFileSync(path.join(root, "lib", file), path.join(root, target, file));
      console.log(`lib/${file} -> ${target}/`);
    }
  }
}
