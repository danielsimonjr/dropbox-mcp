import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseBunLock, integrityProblems, LOCK_RELATIVE_PATH,
} from "../scripts/check-lockfile-integrity.mjs";

const HASH = "sha512-qMlSxKbpRlAridDExk92nSobyDdpPijUq2DW6oDnUqd0iOGxmQjyqhMIihI9+zv4LPyZdRje2cavWPbCbWm3eA==";

describe("parseBunLock", () => {
  it("accepts trailing commas and keeps commas inside strings", () => {
    const lock = parseBunLock('{ "a": ["x,]", "", {},], }');
    expect(lock).toEqual({ a: ["x,]", "", {}] });
  });
});

describe("integrityProblems", () => {
  it("reports an empty hash, including an entry whose metadata holds a nested object", () => {
    const lock = parseBunLock(`{
  "packages": {
    "ms": ["ms@2.1.3", "", {}, ""],
    "debug": ["debug@4.4.0", "", { "dependencies": { "ms": "^2.1.3" }, }, ""],
    "zod": ["zod@4.4.3", "", {}, "${HASH}"],
  },
}`);
    expect(integrityProblems(lock)).toEqual([
      { key: "ms", id: "ms@2.1.3", integrity: "" },
      { key: "debug", id: "debug@4.4.0", integrity: "" },
    ]);
  });

  it("skips workspace entries that have fewer than four items", () => {
    const lock = parseBunLock('{ "packages": { "root": ["root@workspace:"] , "zod": ["zod@4.4.3", "", {}, "' + HASH + '"] } }');
    expect(integrityProblems(lock)).toEqual([]);
  });

  it("reports a value that is not a hash", () => {
    const lock = parseBunLock('{ "packages": { "x": ["x@1.0.0", "", {}, "md5-abc"] } }');
    expect(integrityProblems(lock)).toEqual([{ key: "x", id: "x@1.0.0", integrity: "md5-abc" }]);
  });
});

describe("committed bun.lock", () => {
  it("has an integrity hash on every registry entry", () => {
    const text = readFileSync(join(process.cwd(), LOCK_RELATIVE_PATH), "utf8");
    expect(integrityProblems(parseBunLock(text))).toEqual([]);
  });
});
