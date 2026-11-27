# Feedbag: Agent Guidance

Feedbag is a Chrome extension, a local feedback service, and MCP agent tools that let a developer send outlined
screenshots and comments to a coding agent. See [README.md](README.md) for what it does and how to run it.

## Project Discovery

- **Language and runtime:** plain JavaScript ES modules. Node 22 or later for `service/` and `test/`. Chrome Manifest V3
  for `extension/`.
- **Build:** none. The extension loads unpacked from `extension/`, and Node runs `service/cli.js` directly.
- **Commands and tests:** `npm test` runs every `test/*.test.js` file with `node:test`. Install with
  `npm ci --ignore-scripts`.
- **Lint:** none configured.
- **Layout:**
  - `extension/`: the Chrome extension. `extension/lib/` is shared with Node.
  - `service/`: the `feedbag` command, the HTTP service, the batch store, and the MCP agent tools.
  - `test/`: the test suites, with helpers in `test/helpers/`.
  - `spike/`: the throwaway U0 Chrome connection spike.
- **Docs:** `docs/`. ADRs are in `docs/adr/`, coding standards in `docs/coding-standards/`, and feature docs in
  `docs/features/`.

## How the system works

- See [docs/feedbag.md](docs/feedbag.md) for how the extension, service, and agent tools work together.
- See [docs/features/browser-visual-feedback/](docs/features/browser-visual-feedback/) for the specification, the
  implementation plan with every pinned format, and the manual run-through.

## Architecture decisions

- See [Plain JavaScript in One Package](docs/adr/repo-plain-javascript-one-package.md) before adding a build step,
  TypeScript, or a second package.
- See [Loopback HTTP with Mutual Proofs](docs/adr/transport-loopback-http-mutual-proofs.md) before changing how the
  extension reaches the service. It is still proposed, pending the U0 spike.
- See [The Feedback Folder Is the Only Service-to-Agent Contract](docs/adr/storage-feedback-folder-contract.md) before
  changing `.feedbag/` or the agent tools.

## Coding Standards

Coding standards live in `docs/coding-standards/`. They are exposed to Claude Code through a small set of per-file-type
index files under `.claude/rules/coding-standards/`. Each index file is a path-scoped rule that lists the standards
relevant to one file type, with a short description of each. When Claude reads a file matching an index's `paths:`
glob, Claude loads only the index and then decides which (if any) standards to open. The full text of a standard is
never loaded automatically. Standards do not appear in the available-skills picker. Humans continue to browse
`docs/coding-standards/` for the canonical readable form.

## Working rules

- Work test-first. Every behavior change starts with a failing `node:test` test.
- Keep every format two programs share in `extension/lib/protocol.js` or `service/store.js`, matching the plan's pinned
  examples.
- Never let page content reach the agent uncleaned, and never let the service tell an unproven caller anything.
