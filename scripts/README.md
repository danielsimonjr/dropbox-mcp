# scripts/

Build and CI helper scripts. Run each script through its `package.json` entry, not directly.

| Script | Run with | What it does |
|---|---|---|
| `bundle.mjs` | `bun run bundle` | Builds `plugin/bundle/index.mjs`, the file the Claude Code plugin loads. `BUNDLE_OUT` overrides the output path. |
| `bundle-config.mjs` | — (module) | Exports `BUNDLE_RELATIVE_PATH`, the single source for the bundle path. Imported by `bundle.mjs` and `check-bundle-content.mjs`. |
| `check-bundle-content.mjs` | `bun run check:bundle-content` | Builds to a temporary file and fails when its bytes differ from the committed bundle. Never writes the committed file. `BUNDLE_CHECK_TIMEOUT_MS` bounds the build (default `120000`). |
| `check-lockfile-integrity.mjs` | `bun run check:lockfile` | Fails when a registry entry in `bun.lock` has no integrity hash. |

CI (`.github/workflows/ci.yml`) runs `check:lockfile` after the frozen install and `check:bundle-content` after the build, on every push and pull request.

Run `bun install --frozen-lockfile` before any of these scripts.
