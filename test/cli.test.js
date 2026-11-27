import { describe, it } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { join, basename } from "node:path";
import { chmod, access, symlink } from "node:fs/promises";
import { main } from "../service/cli.js";
import { loadPairing, markPaired, readRunning, writeRunning } from "../service/settings.js";
import { formatCode } from "../extension/lib/protocol.js";
import { tempProject } from "./helpers/tmp.js";

function capture() {
  const lines = [];
  return { lines, write: (text) => lines.push(...text.replace(/\n$/, "").split("\n")) };
}

async function setup() {
  const cwd = await tempProject();
  const configDir = join(await tempProject(), "feedbag");
  return { cwd, configDir, out: capture(), err: capture() };
}

const run = (ctx, argv) => main({ argv, cwd: ctx.cwd, configDir: ctx.configDir, out: ctx.out, err: ctx.err, port: 0 });

describe("feedbag start", () => {
  it("prints the pairing code and one-time setup the first time, then waits", async () => {
    const ctx = await setup();
    const service = await run(ctx, ["start"]);
    const { code } = await loadPairing(ctx.configDir);
    const name = basename(ctx.cwd);
    assert.deepEqual(ctx.out.lines, [
      `Feedbag is serving ${name} (${ctx.cwd})`,
      "Feedback is saved in .feedbag/ (ignored by git)",
      `Pairing code: ${formatCode(code)}`,
      "First time in this project. To let Claude Code read Feedbag feedback here, run once in this folder:",
      `  claude mcp add --scope local feedbag -- feedbag mcp ${ctx.cwd}`,
      'Then ask Claude Code: "Check Feedbag for pending feedback."',
      "Waiting for feedback. Press Ctrl-C to stop.",
    ]);
    assert.deepEqual(await readRunning(ctx.configDir), { v: 1, pid: process.pid, project: name, dir: ctx.cwd });
    assert.equal(await service.stop(), 0);
    assert.equal(await readRunning(ctx.configDir), null);
  });

  it("leaves out the code once paired and the setup once the folder exists", async () => {
    const ctx = await setup();
    await (await run(ctx, ["start"])).stop();
    await markPaired(ctx.configDir);
    ctx.out.lines.length = 0;
    const service = await run(ctx, ["start"]);
    assert.deepEqual(ctx.out.lines, [
      `Feedbag is serving ${basename(ctx.cwd)} (${ctx.cwd})`,
      "Feedback is saved in .feedbag/ (ignored by git)",
      "Waiting for feedback. Press Ctrl-C to stop.",
    ]);
    await service.stop();
  });

  it("refuses to start when another Feedbag service holds the port", async () => {
    const ctx = await setup();
    const blocker = net.createServer();
    await new Promise((r) => blocker.listen(0, "127.0.0.1", r));
    const port = blocker.address().port;
    await writeRunning(ctx.configDir, { pid: process.pid, project: "shop-frontend", dir: "/Users/me/dev/shop-frontend" });
    const result = await main({ argv: ["start"], cwd: ctx.cwd, configDir: ctx.configDir, out: ctx.out, err: ctx.err, port });
    blocker.close();
    assert.equal(result.exitCode, 1);
    assert.deepEqual(ctx.err.lines, ["A Feedbag service is already running for shop-frontend (/Users/me/dev/shop-frontend). Stop it first."]);
  });

  it("refuses to start when another program holds the port", async () => {
    const ctx = await setup();
    const blocker = net.createServer();
    await new Promise((r) => blocker.listen(0, "127.0.0.1", r));
    const port = blocker.address().port;
    await writeRunning(ctx.configDir, { pid: 999999, project: "old", dir: "/old" });
    const result = await main({ argv: ["start"], cwd: ctx.cwd, configDir: ctx.configDir, out: ctx.out, err: ctx.err, port });
    blocker.close();
    assert.equal(result.exitCode, 1);
    assert.deepEqual(ctx.err.lines, [`Port ${port} is in use by another program. Free it and start again.`]);
  });

  it("refuses to start when other users can read the settings", async () => {
    const ctx = await setup();
    await loadPairing(ctx.configDir);
    await chmod(ctx.configDir, 0o755);
    const result = await run(ctx, ["start"]);
    assert.equal(result.exitCode, 1);
    assert.match(ctx.err.lines[0], /can be read by other users/);
  });

  it("keeps running but reports a feedback folder it cannot write", async () => {
    const ctx = await setup();
    await symlink(await tempProject(), join(ctx.cwd, ".feedbag"));
    const service = await run(ctx, ["start"]);
    assert.equal(ctx.out.lines[1], `Feedbag can't write to .feedbag in ${basename(ctx.cwd)} (.feedbag is a symbolic link). Batches will be rejected until this is fixed.`);
    assert.equal(ctx.out.lines.at(-1), "Waiting for feedback. Press Ctrl-C to stop.");
    await service.stop();
  });
});

describe("pairing commands", () => {
  it("prints the current pairing code", async () => {
    const ctx = await setup();
    const { code } = await loadPairing(ctx.configDir);
    assert.equal((await run(ctx, ["code"])).exitCode, 0);
    assert.deepEqual(ctx.out.lines, [`Pairing code: ${formatCode(code)}`]);
  });

  it("replaces the pairing code and says the extension must be paired again", async () => {
    const ctx = await setup();
    const { code } = await loadPairing(ctx.configDir);
    assert.equal((await run(ctx, ["new-code"])).exitCode, 0);
    const next = await loadPairing(ctx.configDir);
    assert.notEqual(next.code, code);
    assert.deepEqual(ctx.out.lines, [
      `New pairing code: ${formatCode(next.code)}`,
      "The extension is unpaired until you enter this code in its popup.",
    ]);
  });
});

describe("usage", () => {
  it("prints the commands and exits 2 for an unknown command or a missing folder", async () => {
    for (const argv of [["frobnicate"], [], ["mcp"]]) {
      const ctx = await setup();
      assert.equal((await run(ctx, argv)).exitCode, 2);
      assert.deepEqual(ctx.err.lines, [
        "feedbag start                  Serve the current folder on 127.0.0.1:47821 until Ctrl-C",
        "feedbag code                   Print the pairing code",
        "feedbag new-code               Replace the pairing code; the extension is unpaired until it is re-entered",
        "feedbag mcp <project-dir>      Agent tools over stdio (launched by the coding agent, not the developer)",
      ]);
    }
  });
});
