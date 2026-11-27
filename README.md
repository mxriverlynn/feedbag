# Feedbag

Point at elements on a web page in Chrome, say what should change, and hand the feedback, with outlined screenshots, to
a coding agent like Claude Code.

Feedbag is three small programs. A Chrome extension lets you pick elements and comment on them. A feedback service you
start in your project saves each batch as files. Agent tools let Claude Code list, read, and resolve those batches.
Everything stays on your computer.

> **Status:** built and tested in Node. Before relying on it, run the [Chrome connection spike](spike/README.md) and the
> [manual run-through](docs/features/browser-visual-feedback/manual-run-through.md). The direct connection from the
> extension to the service depends on a Chrome behavior that has not been checked yet.

## Requirements

- Node 22 or later
- Google Chrome
- Claude Code, or another agent that can run a local MCP server

## Install

1. Install the command:

   ```sh
   npm ci --ignore-scripts
   npm link
   ```

2. Load the extension. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and pick the
   `extension/` folder.

## Quick start

1. In your project folder, run `feedbag start`. The first time, it prints a pairing code and a `claude mcp add` line.
2. Paste the pairing code into the Feedbag popup in Chrome.
3. Run the printed `claude mcp add --scope local feedbag -- feedbag mcp <your project>` line once in that project.
4. Open your app, open the popup, choose **Start picking** (or press Alt+Shift+F), click an element, and type what
   should change.
5. Click **Send** in the popup.
6. Ask Claude Code: "Check Feedbag for pending feedback."

## Commands

```
feedbag start                  Serve the current folder on 127.0.0.1:47821 until Ctrl-C
feedbag code                   Print the pairing code
feedbag new-code               Replace the pairing code; the extension is unpaired until it is re-entered
feedbag mcp <project-dir>      Agent tools over stdio (launched by the coding agent, not the developer)
```

## Development

Run the tests with `npm test`. There is no build step: the extension loads unpacked from `extension/`, and Node runs
`service/` directly.

## Documentation

- [How Feedbag works](docs/feedbag.md)
- [Feature specification](docs/features/browser-visual-feedback/feature-specification.md) and
  [implementation plan](docs/features/browser-visual-feedback/feature-implementation-plan.md)
- [Architecture decisions](docs/adr/)
- [Coding standards](docs/coding-standards/)
