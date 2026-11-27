# The Feedback Folder Is the Only Contract Between the Service and the Agent Tools

- **Status:** accepted
- **Date Created:** 2026-11-27 08:41
- **Last Updated:** 2026-11-27 08:41

## Context

Feedback flows in two halves. The feedback service receives batches from the extension and saves them. The agent tools
let Claude Code list, read, and resolve those batches. The agent tools are an MCP server, the standard way coding agents
call local tools. Claude Code starts them itself and talks to them over standard input and output ("stdio"), with no
network port.

The spec requires that the agent can read and resolve feedback even when the service is not running (spec D12). So the
two halves cannot depend on each other being up. They still have to agree on where a batch lives, what it contains, when
it is complete, and whether it has been resolved.

## Decision Drivers

- The agent can list, read, and resolve feedback while the service is stopped (spec D12, D13).
- Nothing is visible to the agent until it is whole (spec Coordinations).
- When two resolves arrive at once, the first one wins, with no lock files.
- Every file has exactly one writer.
- Nothing from a web page or the agent can steer a write or read outside the folder (spec D28).
- The agent tools never guess which project they serve.

## Considered Options

1. **The project's `.feedbag/` folder is the contract, and the agent tools read it directly.**
   - Pro: works with the service stopped, and adds no second network surface.
   - Pro: each file has one writer. The service writes `batch.json` and the images, and the agent tools write only
     `resolution.json`.
   - Con: two separate processes write inside one folder, so the layout rules must be followed exactly by both.
   - Con: some races are narrowed rather than closed (see Consequences).
2. **An agent-tool endpoint on the running service.**
   - Pro: one process owns the folder, so replaces and resolves run one at a time and the replace-versus-resolve race
     disappears.
   - Pro: the agent always sees fresh state.
   - Con: the agent could do nothing while the service is stopped, which fails spec D12. This is the deciding driver.
   - Con: a second authenticated network surface that web pages could try to reach.
3. **A status field inside `batch.json` that the agent tools rewrite.**
   - Pro: status and content travel together in one file.
   - Pro: one fewer file per batch.
   - Con: `batch.json` gets two writers, which breaks the one-writer rule and makes first-resolve-wins need locking.
4. **One shared index file listing every batch.**
   - Pro: listing is one read instead of one per batch.
   - Con: every save and resolve rewrites the same file, so two writers contend on it.
   - Con: a second source of truth that can disagree with the folders.

## Decision

We will make **the project's `.feedbag/` folder the only contract**. The agent tools read and resolve it directly over
stdio, started by `feedbag mcp <project-dir>` with the project folder named explicitly. Status is file presence:

- A batch is **pending** when `batches/<id>/batch.json` exists and `resolution.json` does not.
- It is **resolved** once `resolution.json` exists.

A new batch is written into `.tmp/<id>/` and renamed into `batches/`, so it appears whole or not at all. A resolve writes
a temp file and creates `resolution.json` with an exclusive link (a link that fails if the name already exists). The second of two simultaneous resolves fails with
"already exists", so the first wins without a lock. The service chooses every name. Every folder level is checked for
symlinks before anything is written or deleted.

The contract covers `.feedbag/` only. The pairing code, `running.json`, and the HTTP routes are private to the service,
and the agent tools never open the service's settings folder.

## Consequences

**Positive:**

- The agent works whether or not the service runs, and the service has no endpoint for agents.
- Partial batches are never visible, and resolution needs no locks.
- Formats are versioned in the files themselves (`feedbag-batch/1`, `feedbag-resolution/1`), so a later reader can tell
  what it is reading.

**Negative:**

- The layout is shared by two writers. A format change must land in `store.js`, which both use, and both installed
  programs must be updated together.
- A replace and a resolve can still race. The replace checks for `resolution.json` just before its rename, but a resolve
  landing in between leaves a note that describes the earlier revision. The window is milliseconds and is accepted
  (plan risk R6).
- Image paths returned by `get_batch` stay valid only until the next replace, which deletes the old revision's images.
- Atomic rename and link require the folder to sit on one local volume. Network or synced folders may not give that
  guarantee.
- Presence-based status assumes no third writer. A person or tool that creates or deletes `resolution.json` changes a
  batch's status.

**Neutral:**

- Startup cleanup removes leftovers from crashes. It removes only resolution staging files older than a minute, so it
  never deletes one the agent tools are writing during a service start.

## Notes

| File | Purpose |
| --- | --- |
| `service/store.js` | The layout, write rules, cleanup, and confinement checks |
| `service/mcp.js` | The agent tools: `list_pending`, `get_batch`, `resolve_batch` |
| `service/cli.js` | `feedbag mcp <project-dir>` and the printed setup line |
| `test/store.test.js` | The re-send table, cleanup, symlink refusals, and two simultaneous resolves |
| `test/mcp.test.js` | The agent tools' exact output text |

- See also [Plain JavaScript in One Package](./repo-plain-javascript-one-package.md) and
  [Loopback HTTP with Mutual Proofs](./transport-loopback-http-mutual-proofs.md).
- Related docs: [implementation plan](../features/browser-visual-feedback/feature-implementation-plan.md) (decisions
  D-14, D-15, D-18), and the spec's [decision log](../features/browser-visual-feedback/artifacts/decision-log.md) D11,
  D12, D13, D28.
