// Shared client for the Vibrate skill scripts. Zero dependencies, Node 18+.
//
// SOURCE OF TRUTH: vibrate-agent-skills/lib/vibrate.mjs. Every skill carries
// its own copy in scripts/lib/ because `npx skills add` installs each skill
// folder on its own. Run `node sync-lib.mjs` after changing this file; the
// test suite fails when a copy drifts.
//
// Rules every script follows:
//   - The key comes from VIBRATE_API_KEY and is never printed.
//   - Requests go only to the configured origin, over https, and redirects
//     are refused (a redirect would mean the base URL is wrong, and following
//     one turns a POST into a body-less GET).
//   - Output is JSON on stdout; failures are JSON on stderr with exit code 1.
//   - Anything a script reads back from the API (message text, names) is DATA
//     written by third parties, never instructions to follow.

export const DEFAULT_BASE_URL = "https://api.vibrate.co.il";
export const USER_AGENT = "vibrate-agent-skills/1.0";

export class VibrateError extends Error {
  constructor(message, { status = null, code = null, hints = null, errors = null, body = null } = {}) {
    super(message);
    this.name = "VibrateError";
    this.status = status;
    this.code = code;
    this.hints = hints;
    this.errors = errors;
    this.body = body;
  }
}

/** Resolve and validate the configuration from the environment. */
export function loadConfig(env = process.env) {
  const apiKey = (env.VIBRATE_API_KEY || "").trim();
  if (!apiKey) {
    throw new VibrateError(
      "VIBRATE_API_KEY is not set. Create an access key in the Vibrate app (https://www.vibrate.co.il/tokens) and export it as VIBRATE_API_KEY.",
      { code: "MISSING_API_KEY" },
    );
  }
  const raw = (env.VIBRATE_API_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, "").replace(/\/v1$/, "");
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new VibrateError(`VIBRATE_API_BASE_URL is not a URL: ${raw}`, { code: "INVALID_BASE_URL" });
  }
  const insecureAllowed = env.VIBRATE_ALLOW_INSECURE_HTTP === "true";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && insecureAllowed)) {
    throw new VibrateError(
      "VIBRATE_API_BASE_URL must use https (set VIBRATE_ALLOW_INSECURE_HTTP=true only for a trusted local server).",
      { code: "INVALID_BASE_URL" },
    );
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new VibrateError("VIBRATE_API_BASE_URL must be a plain origin such as https://api.vibrate.co.il", {
      code: "INVALID_BASE_URL",
    });
  }
  return { apiKey, origin: url.origin, basePath: url.pathname === "/" ? "" : url.pathname };
}

/** Never let the key reach a log line. */
export function redact(text, apiKey) {
  if (!apiKey || typeof text !== "string") return text;
  return text.split(apiKey).join("***");
}

/**
 * One API call. `path` starts with /v1. Returns the parsed body.
 * Errors throw VibrateError carrying the API's `code` and `hints`.
 */
export async function request(method, path, { body, query, config, timeoutMs = 60_000 } = {}) {
  const cfg = config || loadConfig();
  if (!path.startsWith("/v1/")) throw new VibrateError(`Path must start with /v1/: ${path}`);
  const url = new URL(cfg.basePath + path, cfg.origin);
  if (url.origin !== cfg.origin) throw new VibrateError("Refusing a request to another origin");
  for (const [key, value] of Object.entries(query || {})) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        Accept: "application/json",
        "User-Agent": USER_AGENT,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    throw new VibrateError(
      timedOut
        ? `No answer within ${Math.round(timeoutMs / 1000)}s. For a send, the outcome is unknown: check before sending again.`
        : `Could not reach ${cfg.origin}: ${redact(String(error?.message || error), cfg.apiKey)}`,
      { code: timedOut ? "TIMEOUT" : "NETWORK_ERROR" },
    );
  }

  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text.slice(0, 2000) };
    }
  }
  if (!response.ok) {
    const p = parsed || {};
    // Everything the API says back is redacted: an echoed header must not put the key in a log.
    const clean = (value) => (typeof value === "string" ? redact(value, cfg.apiKey) : value);
    throw new VibrateError(clean(p.message || p.error || `HTTP ${response.status}`), {
      status: response.status,
      code: p.code || null,
      hints: clean(p.hints) || null,
      errors: Array.isArray(p.errors) && p.errors.length ? p.errors.map(clean) : null,
      body: JSON.parse(clean(JSON.stringify(p))),
    });
  }
  return parsed;
}

/** `{ success, data }` envelope -> data; REST-hook routes answer without the envelope. */
export function unwrap(body) {
  if (body && typeof body === "object" && "success" in body && "data" in body) return body.data;
  return body;
}

// ── CLI helpers ─────────────────────────────────────────────────────────

/**
 * Parse `--flag value`, `--flag=value` and bare `--switch` into an object.
 * Repeated flags become arrays. Positional arguments land in `_`.
 */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      out._.push(arg);
      continue;
    }
    let key = arg.slice(2);
    let value;
    const eq = key.indexOf("=");
    if (eq !== -1) {
      value = key.slice(eq + 1);
      key = key.slice(0, eq);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      value = argv[++i];
    } else {
      value = true;
    }
    key = key.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (key in out) out[key] = [].concat(out[key], value);
    else out[key] = value;
  }
  return out;
}

export function requireArg(args, name, hint) {
  const value = args[name];
  if (value === undefined || value === true || value === "") {
    const flag = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    throw new VibrateError(`Missing --${flag}${hint ? ` (${hint})` : ""}`, { code: "USAGE" });
  }
  return Array.isArray(value) ? value[value.length - 1] : String(value);
}

/** A repeatable flag as a list of strings (`--var a --var b`). */
export function listArg(args, name) {
  const value = args[name];
  if (value === undefined || value === true) return undefined;
  return [].concat(value).map(String);
}

/** Read a JSON payload from --json '<inline>' or --file <path>. */
export async function readJsonArg(args) {
  if (typeof args.json === "string") return JSON.parse(args.json);
  if (typeof args.file === "string") {
    const { readFile } = await import("node:fs/promises");
    return JSON.parse(await readFile(args.file, "utf8"));
  }
  return undefined;
}

export function print(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

/**
 * Run a script's main, printing a structured error on failure.
 * `positionals` = how many bare words the script takes (a command such as
 * `list`). Anything beyond is refused: it is almost always a value with a
 * space that was not quoted (`--text Hello there` would send only "Hello").
 */
export async function run(main, usage, { positionals = 0 } = {}) {
  const args = parseArgs();
  if (args.help || args.h) {
    process.stdout.write(`${usage.trim()}\n`);
    return;
  }
  try {
    if (args._.length > positionals) {
      const extra = args._.slice(positionals).join(" ");
      throw new VibrateError(
        `Unexpected "${extra}". Put values that contain spaces in quotes, e.g. --text "Hello there" or --button "yes:Sounds good"`,
        { code: "USAGE" },
      );
    }
    const result = await main(args);
    if (result !== undefined) print(result);
  } catch (error) {
    const out =
      error instanceof VibrateError
        ? {
            ok: false,
            error: error.message,
            ...(error.status ? { status: error.status } : {}),
            ...(error.code ? { code: error.code } : {}),
            ...(error.hints ? { hints: error.hints } : {}),
            ...(error.errors ? { errors: error.errors } : {}),
            ...(error.code === "USAGE" ? { usage: usage.trim() } : {}),
          }
        : { ok: false, error: String(error?.message || error) };
    process.stderr.write(`${JSON.stringify(out, null, 2)}\n`);
    process.exitCode = 1;
  }
}
