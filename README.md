# Feedbag

Point at elements on a web page in Chrome, say what should change, and hand the feedback, with outlined screenshots, to
a coding agent like Claude Code.

Feedbag is three small programs. A Chrome extension lets you pick elements and comment on them. A feedback service you
start in your project saves each batch as files. Agent tools let Claude Code list, read, and resolve those batches.
Everything stays on your computer.

## Setup for using Feedbag

You need Node 22 or later, Google Chrome, and Claude Code or another agent that can run a local MCP server.

1. Install the `feedbag` command from this repository:

   ```sh
   npm ci --ignore-scripts
   npm link
   ```

2. Load the extension. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and pick the
   `extension/` folder.
3. In your project folder, run `feedbag start`. The first time, it prints a pairing code and a `claude mcp add` line.
4. Paste the pairing code into the Feedbag popup in Chrome.
5. Run the printed `claude mcp add --scope local feedbag -- feedbag mcp <your project>` line once in that project.
6. Open your app, open the popup, choose **Start picking** (or press Alt+Shift+F), click an element, and type what
   should change. Then click **Send** in the popup.
7. Ask Claude Code: "Check Feedbag for pending feedback."

## Setup for development

1. Install dependencies with `npm ci --ignore-scripts`.
2. Run the tests with `npm test`.
3. Load `extension/` unpacked in Chrome, as above, to try the extension. There is no build step: Chrome loads the
   extension straight from `extension/`, and Node runs `service/` directly.

## Project documentation

- [How Feedbag works](docs/feedbag.md)
- [Feature specification](docs/features/browser-visual-feedback/feature-specification.md)
- [Implementation plan](docs/features/browser-visual-feedback/feature-implementation-plan.md)
- [Coding standards](docs/coding-standards/)

## Architecture decisions

- [Plain JavaScript in One Package, with One Shared Protocol Module](docs/adr/repo-plain-javascript-one-package.md)
- [Loopback HTTP with Mutual Proofs Between the Extension and the Service](docs/adr/transport-loopback-http-mutual-proofs.md)
- [The Feedback Folder Is the Only Contract Between the Service and the Agent Tools](docs/adr/storage-feedback-folder-contract.md)
