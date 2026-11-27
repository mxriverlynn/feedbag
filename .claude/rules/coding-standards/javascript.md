---
paths:
  - "extension/**/*.js"
  - "service/**/*.js"
  - "test/**/*.js"
---

# JavaScript coding standards index

You are reading this file because Claude Code loaded it as a path-scoped rule — you just read or are about to read a
file matching one of the globs in this file's `paths:` frontmatter.

This file is an **index**, not a standard. Each entry below points to a canonical coding standard with a short
description of what it covers and when it applies.

Coding standards for this project live in their canonical documentation directory (usually `docs/coding-standards/`) and
are exposed to Claude Code through per-file-type index files under `.claude/rules/coding-standards/`. The full text of a
standard is loaded only when you decide it applies and use the Read tool to open it. This keeps context lean and lets
you make a relevance decision before paying the token cost.

**Do not read every linked standard.** For the specific task you are doing right now, scan the descriptions and identify
only the standards that are clearly relevant. Then use the Read tool to open just those files. If no entry is clearly
relevant, do not open any of them.

If you are unsure whether a standard applies, do not open it. The author of the work can prompt you to load a specific
standard if needed. Loading standards that do not apply burns context and dilutes attention on the ones that do.

## Available standards

- [Untrusted Input: Page Content Stays Data, and Unproven Callers Learn Nothing](../../../docs/coding-standards/security-untrusted-input.md) —
  How page-derived text, HTML, addresses, and screenshots are cleaned at capture, on write, and on output, how they are
  kept apart from the developer's comment, and how the service answers unproven callers. Read when touching anything
  that carries page data, the agent's resolve note, or any service reply.
- [Shared Modules in extension/lib Run Unchanged in Chrome and Node](../../../docs/coding-standards/javascript-shared-lib-runs-in-chrome-and-node.md) —
  Which APIs code in `extension/lib/` may use, and how runtime capabilities are passed in. Read when adding or changing
  a file in `extension/lib/`, or moving code into it.
- [Tests Describe One Behavior with Real Collaborators](../../../docs/coding-standards/javascript-tests-behavior-with-real-collaborators.md) —
  One behavior per sentence-named test, against real folders, sockets, and protocol code, with doubles only at the
  Chrome boundary. Read when writing or changing a test or a test helper.
