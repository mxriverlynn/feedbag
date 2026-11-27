import { mkdtemp, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function tempProject() {
  return realpath(await mkdtemp(join(tmpdir(), "feedbag-test-")));
}
