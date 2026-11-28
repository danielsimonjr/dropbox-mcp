// Fail when the committed plugin bundle differs from a fresh build of the source.
//
// The plugin runs plugin/bundle/index.mjs, not dist/, so a stale bundle ships old code while
// typecheck and the tests still pass. This check runs the documented build command
// (scripts/bundle.mjs) with BUNDLE_OUT set to a temporary file, then compares the bytes.
// It never writes the committed file. The temporary directory is removed in every outcome.
//
// Run `bun install --frozen-lockfile` first. A dependency change without a rebuilt bundle
// fails this check.
//
// Exit 0 when the bytes are equal. Exit 1 when they differ, the build fails, or the committed
// file is missing. On a difference, the first differing byte offset and line are printed.
//
// Environment: BUNDLE_CHECK_TIMEOUT_MS bounds the build (default 120000).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BUNDLE_RELATIVE_PATH } from "./bundle-config.mjs";

const NAME = "check:bundle-content";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const buildScript = join(root, "scripts", "bundle.mjs");
const committedPath = join(root, ...BUNDLE_RELATIVE_PATH.split("/"));
const timeoutMs = Number(process.env.BUNDLE_CHECK_TIMEOUT_MS || 120000);

/** Returns the index of the first differing byte, or -1 when the buffers are equal. */
export function firstByteDifference(a, b) {
  const shared = Math.min(a.length, b.length);
  for (let i = 0; i < shared; i += 1) {
    if (a[i] !== b[i]) return i;
  }
  return a.length === b.length ? -1 : shared;
}

function run() {
  const tempDir = mkdtempSync(join(tmpdir(), "dropbox-mcp-bundle-"));
  const freshPath = join(tempDir, "index.mjs");
  try {
    const build = spawnSync(process.execPath, [buildScript], {
      cwd: root,
      env: { ...process.env, BUNDLE_OUT: freshPath },
      encoding: "utf8",
      timeout: timeoutMs,
    });
    if (build.error || build.status !== 0) {
      process.stderr.write(`${build.stdout ?? ""}${build.stderr ?? ""}`);
      console.error(`${NAME}: the build failed (exit ${build.status ?? "none"}${build.error ? `, ${build.error.message}` : ""}).`);
      return 1;
    }

    let committed;
    try {
      committed = readFileSync(committedPath);
    } catch (error) {
      console.error(`${NAME}: cannot read ${BUNDLE_RELATIVE_PATH}: ${error.message}`);
      return 1;
    }
    const fresh = readFileSync(freshPath);

    const offset = firstByteDifference(committed, fresh);
    if (offset === -1) {
      console.log(`${NAME}: ${BUNDLE_RELATIVE_PATH} matches a fresh build (${committed.length} bytes).`);
      return 0;
    }

    const line = committed.subarray(0, offset).toString("utf8").split("\n").length;
    const excerpt = (buf) => JSON.stringify(buf.subarray(offset, offset + 60).toString("utf8"));
    console.error(`${NAME}: ${BUNDLE_RELATIVE_PATH} differs from a fresh build.`);
    console.error(`first difference at byte ${offset} (line ${line}); committed ${committed.length} bytes, fresh ${fresh.length} bytes.`);
    console.error(`committed: ${excerpt(committed)}`);
    console.error(`fresh:     ${excerpt(fresh)}`);
    console.error(`Rebuild with \`bun run bundle\` and commit ${BUNDLE_RELATIVE_PATH}.`);
    return 1;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

process.exitCode = run();
