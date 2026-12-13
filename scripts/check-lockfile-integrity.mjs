// Fail when a registry entry of bun.lock has no integrity hash.
//
// A frozen install checks each downloaded package against the integrity hash of its lock entry.
// An entry with an empty hash cannot be checked. Bun keeps an entry that is already locked, so an
// empty hash that enters the lockfile stays there until someone fills it.
//
// bun.lock is JSON with trailing commas. A registry entry is a four-item list:
// [ident, registry, metadata, integrity]. Workspace, git and file entries have fewer items and
// no integrity field by design, so this check skips them.
//
// Usage: bun scripts/check-lockfile-integrity.mjs [lock-path]
//   The path is optional. It defaults to LOCK_RELATIVE_PATH in the repository root.
// Exit 0 when every registry entry has a hash. Exit 1 otherwise, or when the file cannot be read.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The one place that names the lockfile, relative to the repository root.
export const LOCK_RELATIVE_PATH = "bun.lock";

const NAME = "check:lockfile";
const REGISTRY_ENTRY_LENGTH = 4;
const INTEGRITY_PATTERN = /^sha(1|256|384|512)-[A-Za-z0-9+/]+={0,2}$/;

/** Removes each comma that is followed by a closing bracket or brace. Commas inside strings stay. */
export function stripTrailingCommas(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === "\\") {
        i += 1;
        out += text[i] ?? "";
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === ",") {
      let next = i + 1;
      while (next < text.length && /\s/.test(text[next])) next += 1;
      if (text[next] === "}" || text[next] === "]") continue;
    }
    out += ch;
  }
  return out;
}

/** Parses the text of a bun.lock file. */
export function parseBunLock(text) {
  return JSON.parse(stripTrailingCommas(text));
}

/** Returns each registry entry whose integrity field is empty or is not a hash. */
export function integrityProblems(lock) {
  const problems = [];
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (!Array.isArray(entry) || entry.length !== REGISTRY_ENTRY_LENGTH) continue;
    const [id, , , integrity] = entry;
    if (typeof integrity !== "string" || !INTEGRITY_PATTERN.test(integrity)) {
      problems.push({ key, id, integrity });
    }
  }
  return problems;
}

function run(lockPath) {
  let lock;
  try {
    lock = parseBunLock(readFileSync(lockPath, "utf8"));
  } catch (error) {
    console.error(`${NAME}: cannot read or parse ${lockPath}: ${error.message}`);
    return 1;
  }
  const problems = integrityProblems(lock);
  if (problems.length > 0) {
    console.error(`${NAME}: ${problems.length} registry entries have no integrity hash:`);
    for (const { key, id, integrity } of problems) {
      console.error(`  - ${key} (${id}): ${JSON.stringify(integrity)}`);
    }
    console.error("Fill each hash with dist.integrity for the locked version. Do not re-resolve versions.");
    return 1;
  }
  const total = Object.keys(lock.packages ?? {}).length;
  console.log(`${NAME}: every registry entry has an integrity hash (${total} entries).`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  process.exitCode = run(process.argv[2] ?? join(root, LOCK_RELATIVE_PATH));
}
