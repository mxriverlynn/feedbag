#!/usr/bin/env node
// The feedbag command: start the service, show or replace the pairing code, or run the agent tools.
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PORT, formatCode } from "../extension/lib/protocol.js";
import { createFeedbagServer } from "./server.js";
import { initStore } from "./store.js";
import { loadPairing, replaceCode, settingsProblem, writeRunning, readRunning, removeRunning } from "./settings.js";

const USAGE = [
  "feedbag start                  Serve the current folder on 127.0.0.1:47821 until Ctrl-C",
  "feedbag code                   Print the pairing code",
  "feedbag new-code               Replace the pairing code; the extension is unpaired until it is re-entered",
  "feedbag mcp <project-dir>      Agent tools over stdio (launched by the coding agent, not the developer)",
].join("\n");

export async function main({ argv, cwd, configDir, out, err, port = PORT }) {
  const [command, arg] = argv;
  if (command === "start") return start({ cwd, configDir, out, err, port });
  if (command === "code") {
    out.write(`Pairing code: ${formatCode((await loadPairing(configDir)).code)}\n`);
    return { exitCode: 0 };
  }
  if (command === "new-code") {
    out.write(`New pairing code: ${formatCode((await replaceCode(configDir)).code)}\n`);
    out.write("The extension is unpaired until you enter this code in its popup.\n");
    return { exitCode: 0 };
  }
  if (command === "mcp" && arg) {
    const { runMcp } = await import("./mcp.js");
    await runMcp(resolve(cwd, arg));
    return { exitCode: null };
  }
  err.write(USAGE + "\n");
  return { exitCode: 2 };
}

async function start({ cwd, configDir, out, err, port }) {
  const pairing = await loadPairing(configDir);
  const problem = await settingsProblem(configDir);
  if (problem) {
    err.write(problem + "\n");
    return { exitCode: 1 };
  }
  const project = basename(cwd);
  const server = createFeedbagServer({ projectDir: cwd, configDir });
  const bound = await listen(server, port);
  if (bound.error) {
    const running = await readRunning(configDir);
    err.write(running && isAlive(running.pid)
      ? `A Feedbag service is already running for ${running.project} (${running.dir}). Stop it first.\n`
      : `Port ${port} is in use by another program. Free it and start again.\n`);
    return { exitCode: 1 };
  }
  await writeRunning(configDir, { pid: process.pid, project, dir: cwd });
  const store = await initStore(cwd);
  out.write(`Feedbag is serving ${project} (${cwd})\n`);
  out.write(store.error
    ? `Feedbag can't write to .feedbag in ${project} (${store.error}). Batches will be rejected until this is fixed.\n`
    : "Feedback is saved in .feedbag/ (ignored by git)\n");
  if (!pairing.paired) out.write(`Pairing code: ${formatCode(pairing.code)}\n`);
  if (store.firstTime && !store.error) {
    out.write("First time in this project. To let Claude Code read Feedbag feedback here, run once in this folder:\n");
    out.write(`  claude mcp add --scope local feedbag -- feedbag mcp ${cwd}\n`);
    out.write('Then ask Claude Code: "Check Feedbag for pending feedback."\n');
  }
  out.write("Waiting for feedback. Press Ctrl-C to stop.\n");
  return {
    async stop() {
      await new Promise((r) => server.close(r));
      await removeRunning(configDir);
      return 0;
    },
  };
}

function listen(server, port) {
  return new Promise((resolve) => {
    server.once("error", (error) => resolve({ error }));
    server.listen(port, "127.0.0.1", () => resolve({}));
  });
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

export function defaultConfigDir() {
  if (process.platform === "win32") return join(process.env.APPDATA ?? homedir(), "feedbag");
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "feedbag");
}

const invokedDirectly = process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const result = await main({
    argv: process.argv.slice(2),
    cwd: process.cwd(),
    configDir: defaultConfigDir(),
    out: process.stdout,
    err: process.stderr,
  });
  if (result.stop) {
    const shutdown = async () => process.exit(await result.stop());
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } else if (result.exitCode !== null) {
    process.exitCode = result.exitCode;
  }
}
