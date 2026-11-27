# Plain JavaScript in One Package, with One Shared Protocol Module

- **Status:** accepted
- **Date Created:** 2026-11-27 08:41
- **Last Updated:** 2026-11-27 08:41

## Context

Feedbag is three programs that must agree on every form they exchange. The Chrome extension sends batches to the
feedback service. The service writes those batches to disk. The agent tools, which Claude Code launches, read them and
write resolutions. If any two of these disagree about a field name, a header, or a file layout, feedback is lost or
rejected, and nothing in the program says why.

The repository started empty: no language, build tool, or test runner was chosen. Chrome loads an unpacked extension
straight from one folder, so any code the extension uses must be a plain file inside that folder. The project has one
contributor.

## Decision Drivers

- The writer and reader of each contract should share one implementation, not two that can drift (spec OI-2).
- The extension should load unpacked from the repository with no build step, so a code change is one reload away.
- The shared code must run unchanged in both Chrome and Node, so it may use only APIs both have. The list lives in the
  [shared-lib coding standard](../coding-standards/javascript-shared-lib-runs-in-chrome-and-node.md).
- One contributor, no published packages, and no release cadence to manage.

## Considered Options

1. **Plain JavaScript ES modules in one package** (standard `import`/`export` files that Chrome and Node both run
   directly, with no compile step).
   - Pro: no build step, so the extension loads unpacked and Node runs the service directly.
   - Pro: one shared file holds every cross-program form, so there is one implementation of each contract.
   - Con: no type checker. A renamed field is caught only where a test exercises it.
   - Con: the service imports from inside the extension's folder, so moving that file breaks the service.
2. **TypeScript with a bundler (esbuild)**, compiled into the extension folder and a Node output folder.
   - Pro: a renamed field is caught at every consumer at once, not only where tests reach. This is the strongest case
     against the decision, raised as dissent SEC-14.
   - Pro: editor tooling understands the contract shapes.
   - Con: a build step before every reload, and a new failure class (a stale compiled folder).
   - Con: more tooling for one contributor to maintain.
3. **Separate packages for the service and the agent tools.**
   - Pro: version skew between programs becomes explicit.
   - Pro: each package can release on its own schedule.
   - Con: the two share the batch-store module, so a third shared package or a copy is needed.
   - Con: there is nothing to release separately today.
4. **Copy the protocol code into each program.**
   - Pro: removes the service's dependence on the extension's folder layout.
   - Pro: each side could evolve its copy alone.
   - Con: two copies are exactly the drift the contracts must avoid. A byte-equality test would guard it, at the cost of
     a second file and a guard that only says "they differ", not why.

## Decision

We will use **plain JavaScript ES modules in one npm package**, with one `feedbag` command that runs both the service
(`feedbag start`) and the agent tools (`feedbag mcp`). Every form two programs share lives in
`extension/lib/protocol.js`, which the service imports by relative path. The batch-store module, `service/store.js`, is
shared by the service and the agent tools.

TypeScript's advantage is real: it would catch field drift beyond what the tests reach. We concede that point and rely
instead on the plan's worked examples, which are also the test fixtures. Every contract has a known-answer test (a check against a value computed independently, here with `node:crypto`) or a
fixture round trip. The decision is reopened when a drift bug gets past those tests that a type check would have
caught.

## Consequences

**Positive:**

- The extension loads unpacked with no build, and `npm test` runs every test with `node:test` and no extra tooling.
- Each contract has one implementation, so the extension, service, and agent tools agree because they share that
  implementation within one checkout.
- One runtime dependency in total (the MCP SDK), which keeps the supply chain small.

**Negative:**

- No type checking. Typos in the parts tests do not reach, mainly the Chrome glue in `background.js`, `content.js`,
  `form.js`, and `popup.js`, show up only at runtime.
- `extension/lib/protocol.js` is effectively a public module for Node. Renaming or moving it, or adding a Chrome-only or
  Node-only API to it, breaks the other side, and only the tests catch it.
- One shared checkout does not prevent skew (mismatched versions) between the running programs. The developer can run an older `feedbag`
  binary against a newer extension. The only skew signals are the `v1` header prefix and the `/1` format strings, and a
  mismatched proof looks like "Not paired".
- `PORT`, `HOST`, and `EXTENSION_ID` are constants in the shared module, so all three programs change them together.

**Neutral:**

- `feedbag mcp` loads the MCP SDK lazily, so a fault in that dependency does not stop `feedbag start`.

## Notes

| File | Purpose |
| --- | --- |
| `package.json` | One package, one `feedbag` binary, one pinned runtime dependency |
| `extension/lib/protocol.js` | Every form shared between Chrome and Node: constants, pairing code, proofs, field rules |
| `service/store.js` | The on-disk batch format, shared by the service and the agent tools |
| `service/cli.js` | The `feedbag` command: `start`, `code`, `new-code`, `mcp` |
| `test/protocol.test.js` | Known-answer tests for the proofs, checked against `node:crypto` |
| `test/helpers/fixtures.js` | The plan's pinned send body, used as a fixture |

- See also [Loopback HTTP with Mutual Proofs](./transport-loopback-http-mutual-proofs.md) and
  [The Feedback Folder Is the Only Service-to-Agent Contract](./storage-feedback-folder-contract.md).
- Related docs: [implementation plan](../features/browser-visual-feedback/feature-implementation-plan.md) (decisions
  D-1, D-2, D-3 in its [decision log](../features/browser-visual-feedback/artifacts/implementation-decision-log.md)),
  and the [shared-lib coding standard](../coding-standards/javascript-shared-lib-runs-in-chrome-and-node.md).
