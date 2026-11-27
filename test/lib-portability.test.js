import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { runtimeSpecificApis } from "./helpers/portability.js";

describe("shared extension/lib modules", () => {
  it("flags Node-only and Chrome-only APIs but not comments or strings that mention them", () => {
    assert.deepEqual(runtimeSpecificApis('import fs from "node:fs";\nconst b = Buffer.from(x);'), ['import of "node:"', "Buffer"]);
    assert.deepEqual(runtimeSpecificApis('chrome.storage.local.get("k"); document.body; process.env'), ["process", "chrome.*", "document"]);
    assert.deepEqual(runtimeSpecificApis('// kept in chrome.storage.local\nconst o = "chrome-extension://abc"; const w = `window`;'), []);
  });

  it("use only APIs that both Chrome and Node provide", async () => {
    const dir = new URL("../extension/lib/", import.meta.url).pathname;
    for (const name of (await readdir(dir, { recursive: true })).filter((n) => n.endsWith(".js"))) {
      assert.deepEqual(runtimeSpecificApis(await readFile(join(dir, name), "utf8")), [], `extension/lib/${name}`);
    }
  });
});
