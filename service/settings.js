// The developer's own Feedbag settings, outside every project. Only the service reads these.
import { mkdir, readFile, writeFile, rename, stat, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { generateCode } from "../extension/lib/protocol.js";

export async function loadPairing(configDir) {
  const saved = await readJson(join(configDir, "pairing.json"));
  if (saved) return { code: saved.code, paired: saved.paired };
  const pairing = { code: generateCode(), paired: false };
  await savePairing(configDir, pairing);
  return pairing;
}

export async function markPaired(configDir) {
  const { code } = await loadPairing(configDir);
  await savePairing(configDir, { code, paired: true });
}

export async function replaceCode(configDir) {
  const pairing = { code: generateCode(), paired: false };
  await savePairing(configDir, pairing);
  return pairing;
}

// POSIX modes do not apply on Windows, which relies on the per-user %APPDATA% default.
export async function settingsProblem(configDir) {
  if (process.platform === "win32") return null;
  const paths = [configDir, ...(await readdir(configDir)).map((name) => join(configDir, name))];
  for (const path of paths) {
    if ((await stat(path)).mode & 0o077) {
      return `Feedbag's settings folder (${configDir}) can be read by other users. Run: chmod 700 ${configDir} && chmod 600 ${configDir}/*`;
    }
  }
  return null;
}

export async function writeRunning(configDir, { pid, project, dir }) {
  await writePrivate(configDir, "running.json", { v: 1, pid, project, dir });
}

export const readRunning = (configDir) => readJson(join(configDir, "running.json"));

export async function removeRunning(configDir) {
  await rm(join(configDir, "running.json"), { force: true });
}

async function savePairing(configDir, { code, paired }) {
  await writePrivate(configDir, "pairing.json", { v: 1, code, paired });
}

async function writePrivate(configDir, name, value) {
  await mkdir(configDir, { recursive: true, mode: 0o700 });
  const temp = join(configDir, `.${name}.${randomBytes(4).toString("hex")}`);
  await writeFile(temp, JSON.stringify(value) + "\n", { mode: 0o600 });
  await rename(temp, join(configDir, name));
}

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
}
