import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile, stat, chmod, access } from "node:fs/promises";
import { join } from "node:path";
import { loadPairing, markPaired, replaceCode, settingsProblem, writeRunning, readRunning, removeRunning } from "../service/settings.js";
import { tempProject } from "./helpers/tmp.js";

describe("pairing settings", () => {
  it("creates an unpaired code readable only by the developer on first use", async () => {
    const config = join(await tempProject(), "feedbag");
    const pairing = await loadPairing(config);
    assert.match(pairing.code, /^[0-9A-HJKMNP-TV-Z]{20}$/);
    assert.equal(pairing.paired, false);
    assert.deepEqual(JSON.parse(await readFile(join(config, "pairing.json"), "utf8")), { v: 1, code: pairing.code, paired: false });
    assert.equal((await stat(config)).mode & 0o777, 0o700);
    assert.equal((await stat(join(config, "pairing.json"))).mode & 0o777, 0o600);
    assert.deepEqual(await loadPairing(config), pairing);
  });
});

describe("pairing changes", () => {
  it("marks the code as paired", async () => {
    const config = join(await tempProject(), "feedbag");
    const { code } = await loadPairing(config);
    await markPaired(config);
    assert.deepEqual(await loadPairing(config), { code, paired: true });
  });

  it("replaces the code with a new unpaired one", async () => {
    const config = join(await tempProject(), "feedbag");
    const { code } = await loadPairing(config);
    await markPaired(config);
    const next = await replaceCode(config);
    assert.notEqual(next.code, code);
    assert.deepEqual(await loadPairing(config), { code: next.code, paired: false });
  });
});

describe("settings permissions", () => {
  it("reports a settings folder or file other users can read", async () => {
    const config = join(await tempProject(), "feedbag");
    await loadPairing(config);
    assert.equal(await settingsProblem(config), null);
    await chmod(join(config, "pairing.json"), 0o644);
    assert.equal(await settingsProblem(config),
      `Feedbag's settings folder (${config}) can be read by other users. Run: chmod 700 ${config} && chmod 600 ${config}/*`);
    await chmod(join(config, "pairing.json"), 0o600);
    await chmod(config, 0o755);
    assert.match(await settingsProblem(config), /can be read by other users/);
  });
});

describe("running record", () => {
  it("writes, reads, and removes the record of the running service", async () => {
    const config = join(await tempProject(), "feedbag");
    const record = { pid: 48213, project: "shop-frontend", dir: "/Users/me/dev/shop-frontend" };
    await writeRunning(config, record);
    assert.deepEqual(await readRunning(config), { v: 1, ...record });
    assert.equal((await stat(join(config, "running.json"))).mode & 0o777, 0o600);
    await removeRunning(config);
    await assert.rejects(access(join(config, "running.json")));
    assert.equal(await readRunning(config), null);
  });
});
