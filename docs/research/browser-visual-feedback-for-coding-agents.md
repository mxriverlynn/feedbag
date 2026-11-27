# Research: Building a Chrome Extension and Local Service That Sends Visual Feedback to a Coding Agent

This report answers one question: how do you build a Chrome extension and a locally hosted service that let you point at
elements on a web page, comment on them, and send screenshots plus comments to an agent like Claude Code so it can make
the changes? Evidence mode: strict. Every claim that bears on the recommendation cites a checkable source, and anything
resting on one source or on design judgment is labeled.

## Summary

Building this is practical with standard, documented browser and Claude Code features. Several open-source tools already
do parts of it. None of the tools found does the whole job under a permissive license, but that search was not
exhaustive.

The recommended shape has three parts:

- **In the browser:** an extension that lets you click elements, type a comment, and take a screenshot of what is on
  screen at that moment. It needs only minimal permissions, so Chrome shows no install warning.
- **Between browser and service:** the extension sends each item to a small program running on your own machine. A
  plain web request is the simplest way to do that, but whether Chrome keeps allowing it rests on thin evidence. Test
  that first, and keep Chrome's built-in app-messaging channel as the backup.
- **Between service and agent:** the service saves each item as an image file plus a text file, and offers Claude Code a
  small set of tools to list, read, and close out feedback items.

This is solid on the browser and Claude Code basics. It is weaker on how the browser talks to the local service, and on
how much existing tools already cover.

- **Confidence:** Medium
- **Web search:** used

## Research Results

### Pinpointing elements on the page

Existing annotation tools all use the same pattern. A script injected into the page highlights whatever element the
mouse is over. A click opens a comment box and drops a numbered marker on the element (A9, A10). These descriptions come
from the tools' own READMEs, so they show the pattern exists, not that each tool works well. Draw the extension's own
interface inside a shadow root, which is a sealed-off piece of the page whose styles the host page cannot touch (A13).

For each element, record enough for the agent to find it in source code:

- A CSS selector, which is a short text address for the element. A small MIT-licensed library called `@medv/finder`
  generates unique ones (A12) [single-source].
- The element's position and size on screen, its visible text, a short HTML snippet, and key computed styles (A9, A10).
- The page URL, the viewport size, and the screen's pixel density (A9, A14).

Linking an element to the exact source file and line is harder than it looks. React 19 removed the internal field that
tools used for this, and the React team gave no replacement (A15). The working fallbacks are a build plugin that stamps
source locations onto elements in development builds, or reading React's component stack the way React Grab does (A15,
A37). Treat source location as a bonus when the project's dev build provides it, not as a guarantee.

### Taking the screenshot

The cheapest capture method is Chrome's visible-tab screenshot call. Paired with the `activeTab` permission, it shows no
install warning (A1, A3, A4). It has two limits. It only captures what is currently visible in the window, and it can be
called at most twice per second (A1). One existing annotation tool uses it for per-element crops (A9) [self-reported].

There is a catch with `activeTab`. It is granted only after a gesture Chrome recognizes, such as clicking the toolbar
button, using a context menu, or pressing an extension keyboard shortcut. Access ends when the tab moves to a different
site (A4). A click inside the page on your own overlay does not count as one of those gestures, so the capture flow has
to start from the toolbar button or a shortcut.

Full-page or below-the-fold capture needs Chrome's debugger interface. That brings two install warnings, one of which
reads "Read and change all your data on all websites" (A3). It also brings a "started debugging this browser" bar that
the extension cannot hide (A6) and that shrinks the viewport while it is showing (A7). Libraries that redraw the page
into an image avoid the permissions but produce a re-render, not what you saw. They also drop cross-origin images and
cannot read embedded frames from other sites (A8). Chrome's tab-capture API produces video, not still images (A5).

### Lining up comments with the screenshot

Element positions come from the browser in CSS pixels. Screenshots are in physical pixels. Multiply by the pixel density
to convert, and read the density again at capture time because zooming or moving the window to another monitor changes
it (A14, A7). Anthropic's documentation says Claude works best with absolute pixel coordinates measured on the image as
the model sees it. It also advises resizing the image yourself so coordinates map one to one, and sending a crop for
small targets (A34). Claude's own location estimates are approximate (A33).

Drawing numbered markers onto the image matches a published technique called Set-of-Mark. In that study, numbered marks
improved a different vendor's model at picking out regions (A35). No source tested this with Claude, so treat markers as
a hypothesis to try, not a proven gain [single-source].

### Sending the data from the extension to the local service

A plain web request from the extension's background script to `127.0.0.1` works, as long as the extension declares that
address in its host permissions (A18). One-shot requests fit Chrome's background-script lifetime well. The script is
stopped after 30 seconds idle, or if a single response takes longer than 30 seconds (A17).

The weak point is Chrome's Local Network Access rule, which now asks permission before web pages talk to local
addresses. It has been on by default since Chrome 142 (A19, A20). A third-party blog quotes Google's guide as saying
extensions with host permissions are "currently" allowed and that Google has no plans to restrict them (A20)
[single-source]. One user report agrees (A22) [single-source, weak]. Google's own guide, as fetched, says nothing about
extensions (A21). So this works today on thin evidence and could change.

Any service listening on a local port can be reached by every web page you visit. Binding to `127.0.0.1` does not stop
that. Several security write-ups agree the service needs three checks (A23):

- The request's Host header names a local address, which blocks a DNS trick called rebinding.
- The Origin header is exactly your extension's ID.
- The request carries a secret token.

Chrome's native messaging is the alternative. Chrome launches a small helper program you register and talks to it over
standard input and output, with no network port at all. Only extensions you list can launch it (A16). Password managers
use this approach (A24), and so does the pi-annotate tool (A10). The costs are setup and packaging. You register a host
file per operating system, the extension ID must stay fixed, and managed machines or sandboxed Linux installs can block
it (A16, A24). Messages from the extension to the helper can be up to 64 MiB, which is plenty for screenshots (A16).

Two other routes exist. A WebSocket keeps a two-way channel open, and existing browser-to-agent bridges use one with a
token (A26). Chrome's downloads API can write files, but only inside the Downloads folder (A25).

### Handing feedback to Claude Code

Claude Code connects to tool servers using the Model Context Protocol (MCP), an open standard for letting an agent call
outside tools. It supports both locally launched servers and HTTP servers (A27). When an MCP tool returns an image,
Claude sees it inline. Claude Code also saves the original file and gives Claude its path (A28) [single-source]. Image
results still count against a per-tool output limit (A28). Claude Code can also read an image when you give it a file
path in the prompt (A30).

Other integration points are weaker fits:

- **Headless runs:** `claude -p` can be started by the service for one-off runs. Edits then need explicit permission
  flags (A31) [single-source].
- **Hooks:** these can inject text into a session, but the docs page as read showed no image support (A32).
- **Channels:** these let a server push into a live session. They are a research preview, gated by plan and admin
  settings, and need a development flag for custom ones (A29).

### What already exists

Several tools cover parts of this. None found covers all of it under a permissive license.

- **visual-annotator** and **pi-annotate** are Chrome extensions with element pickers, numbered markers, and
  per-element screenshots aimed at coding agents (A9, A10) [self-reported].
- **Agentation** is an in-page toolbar that sends notes to a local HTTP intake and exposes MCP tools to list, resolve,
  and reply to them. It sends no screenshots, keeps items only in memory, and uses the source-available PolyForm Shield
  license (A36) [self-reported].
- **React Grab** copies an element's HTML and component source location to the clipboard for pasting into an agent
  (A37).
- **Marker.io** and **BugHerd** are paid hosted feedback tools that now expose screenshots and comments to agents over
  MCP (A41) [vendor claims].
- **Chrome DevTools MCP** and **Playwright MCP** let the agent take screenshots itself, but have no way for a human to
  pin comments (A40).

Several more candidates were found only as search snippets and were not examined (A11). An existing tool may already
cover the full use case.

## Options to Consider

The choices fall on three separate axes: how to capture, how to send to the service, and how to hand off to the agent.
A fourth group covers adopting an existing tool.

### Capture

#### O1: Visible-tab screenshot taken per comment

- **What it is:** Each comment gets its own screenshot of what is visible when you make it. The extension scrolls the
  element into view, hides its own overlay, captures, and records scroll position and pixel density with the image.
- **Trade-offs:** No install warning and no debugger bar. It cannot capture elements taller than the window or the whole
  page. It is limited to two captures per second, and it must start from a toolbar click or shortcut.
- **Rests on:** (A1), (A3), (A4), (A9), (A14)
- **Evidence status:** corroborated (official docs), with the prior-art use self-reported

#### O2: Debugger-based capture (full page or clipped to an element)

- **What it is:** Attach Chrome's debugger to the tab and use its screenshot command, which can clip to any element or
  capture the full page.
- **Trade-offs:** Two install warnings, an infobar the extension cannot hide, a viewport that shrinks while the bar shows,
  and an image size cap of about 16,384 pixels per side. The debugger also detaches when DevTools opens on the tab.
- **Rests on:** (A2), (A3), (A6), (A7)
- **Evidence status:** corroborated, mostly by secondary sources; the official protocol reference was not retrieved

#### O3: Redraw the page into an image with a library

- **What it is:** A script library re-renders the page or an element into an image, with no extra permissions.
- **Trade-offs:** Not a true picture of what you saw. Cross-origin images and embedded frames degrade or fail, and
  sources disagree on which library is most faithful.
- **Rests on:** (A8)
- **Evidence status:** corroborated by blogs only; rankings conflict

### Transport from extension to service

#### O4: Web request to a service on 127.0.0.1

- **What it is:** The extension's background script sends each item to the local service with a standard web request.
- **Trade-offs:** Simplest to build and debug, with no installer or per-OS setup. It opens a port every web page can
  reach, so Host, Origin, and token checks are required. Chrome's continued allowance for extensions rests on one quoted
  sentence that says "currently".
- **Rests on:** (A17), (A18), (A19), (A20), (A21), (A22), (A23)
- **Evidence status:** single-source (caveated) for the Local Network Access exemption; corroborated for the rest

#### O5: Chrome native messaging

- **What it is:** Chrome launches a registered helper program and exchanges messages with it, with no network port.
- **Trade-offs:** Strongest security model and no exposure to the local-network rule. It needs a host file per operating
  system and a fixed extension ID. Policy and sandboxed Linux installs can block it, and the helper needs a bridge to a
  long-running service.
- **Rests on:** (A10), (A16), (A24)
- **Evidence status:** corroborated

#### O6: WebSocket to the local service

- **What it is:** A persistent two-way connection, so the service can also push status back, such as "change applied".
- **Trade-offs:** The same security needs as O4, plus reconnect logic. It is more than a one-way send needs.
- **Rests on:** (A17), (A21), (A26)
- **Evidence status:** corroborated

#### O7: Write files into the Downloads folder

- **What it is:** The extension saves files with Chrome's downloads API, and the service watches that folder.
- **Trade-offs:** No server is needed in the browser path. Files can only go under Downloads, there is no reply channel,
  and download prompts may appear.
- **Rests on:** (A25)
- **Evidence status:** single-source (official)

### Handoff from service to agent

#### O8: Long-running service that saves files and offers MCP tools

- **What it is:** The service runs independently of any Claude session. It saves each item as an image plus a JSON or
  markdown file and offers MCP tools to list pending items, fetch one, and mark it resolved. It can expose MCP either as
  an HTTP endpoint on the same service or as a small launched helper that reads the same files.
- **Trade-offs:** Works with any MCP-capable agent and supports status tracking, which Agentation's tools also offer.
  Nothing pushes to the agent, so you prompt it to check. Image results count against the tool output limit.
- **Rests on:** (A27), (A28), (A30), (A36)
- **Evidence status:** corroborated for MCP support; single-source for inline image persistence

#### O9: Files only

- **What it is:** The service writes image and text files into a folder, and you tell Claude Code to read them.
- **Trade-offs:** Simplest and works with any agent. There is no discovery or status tracking unless you build it, and a
  folder inside the repo needs ignoring in git.
- **Rests on:** (A30)
- **Evidence status:** single-source (official)

#### O10: Service starts a headless Claude Code run per batch

- **What it is:** The service runs `claude -p` with the feedback whenever you send a batch.
- **Trade-offs:** Hands-free, but unattended edits need explicit permission flags. Image input through this path was not
  verified.
- **Rests on:** (A31)
- **Evidence status:** single-source (caveated)

#### O11: Copy to clipboard and paste into the agent

- **What it is:** No service at all. The extension copies the comment and element details, and you paste them, plus the
  screenshot, into Claude Code.
- **Trade-offs:** Cheapest to build. It is manual for every item and has no status tracking.
- **Rests on:** (A30), (A37)
- **Evidence status:** corroborated

#### O12: Push into a live session with hooks or channels

- **What it is:** Feedback appears in an open Claude Code session without being asked for.
- **Trade-offs:** Hooks carry text only. Channels are a gated research preview whose syntax may change. Both suit an
  add-on, not a foundation.
- **Rests on:** (A29), (A32)
- **Evidence status:** single-source per mechanism (official)

### Adopting an existing tool

#### O13: Extend or fork an existing tool

- **What it is:** Start from visual-annotator or pi-annotate for the browser side, or Agentation for the MCP side, or use
  a paid tool like Marker.io or BugHerd.
- **Trade-offs:** Could save the most work. Every claim about these tools comes from their own pages. Agentation lacks
  screenshots and has a restrictive license, and the paid tools are hosted services.
- **Rests on:** (A9), (A10), (A36), (A41)
- **Evidence status:** self-reported or vendor-only

## Recommendation

- **Recommendation:** Build O1 + O4 + O8, with O9's files as the core. That means per-comment visible-tab screenshots, a
  web request to a local service, and a long-running service that saves image and text files and offers MCP tools. Four
  qualifications apply:
  1. Before committing to O4, run a quick test. Send a request from the extension's background script to `127.0.0.1`
     on current stable Chrome with the local-network rule on. If it is blocked, or likely to be soon, switch to O5. The
     choice between O4 and O5 has no clear winner until that test settles it.
  2. Treat the files on disk as the source of truth. Have the MCP tools return file paths plus text by default, with
     inline images as an option. Whether MCP runs as an HTTP endpoint on the service or as a launched helper is a design
     choice you can reverse later.
  3. Use O2 only for elements taller than the window or when you need full-page context.
  4. Look at visual-annotator and pi-annotate (O13) before writing the picker. Treat them as unverified candidates.
- **Evidence basis:**
  - **Corroborated:** the capture permissions and limits (A1, A3, A4), extension web requests to declared hosts (A18),
    background-script lifetime (A17), Claude Code's MCP support (A27), and image coordinate guidance (A33, A34). The
    Anthropic pairs are same-vendor documentation, not independent confirmation.
  - **Corroborated by secondary sources only:** the three security checks (A23).
  - **Single source:** the local-network exemption for extensions (A20), inline MCP image persistence (A28), and
    path-based image reading (A30). Numbered markers helping Claude (A35) is untested with Claude.
  - **Design judgment, not sourced:** running the service independently of a Claude session, and where MCP is hosted.
    No part of the recommendation rests on this alone. The parts that do rest on it are easy to reverse because the
    files stay the same.

## Validation

### V1: The web-request transport rests on weak evidence for Chrome's local-network exemption

- **Strategy:** Challenge the Evidence
- **Investigation:** Traced which sources support extension requests to `127.0.0.1` surviving Chrome's Local Network
  Access rule.
- **Result:** Confirmed
- **Impact:** The exemption rests on a secondary blog quoting Google (A20) and one user report (A22). The official guide
  is silent (A21). Those sources were added to O4's basis, O4 is marked single-source, and a spike test with O5 as the
  fallback became the deciding step. A spike test is the quick request test described in the Recommendation: send a
  request from the extension's background script to `127.0.0.1` on current stable Chrome.

### V2: Several citations did not support their claims

- **Strategy:** Challenge the Evidence (citation support)
- **Investigation:** Checked each cited source's one-line summary against the claim it was attached to.
- **Result:** Confirmed
- **Impact:** Four changes followed:
  - The draft cited a competitor comparison page (A38) for Claude Code reading image paths, and it does not support
    that. That citation was removed, and A30 now stands as single-source.
  - The note that Agentation keeps items in memory only was missing from A36's summary and was added.
  - Native messaging's 1 MB reply limit was dropped as a drawback, because screenshots travel the other way under a
    64 MiB limit.
  - The claim that no complete tool exists was weakened, because the snippet-only candidates (A11) were never
    examined.

### V3: Hosting MCP in the same service is design judgment

- **Strategy:** Challenge the Recommendation
- **Investigation:** Checked whether the single-service design had a source.
- **Result:** Partially Refuted
- **Impact:** It does not have one. A36 uses a different split. The recommendation now labels it as judgment, offers the
  launched-helper variant, and rests the core on files on disk. If MCP shares the service's port, it needs its own token
  and must reject web-page origins, because web pages can reach it too (A23).

### V4: Viewport-only capture needed a defined model

- **Strategy:** Challenge the Recommendation
- **Investigation:** Checked whether "full screenshot" matched what the visible-tab call can do.
- **Result:** Confirmed
- **Impact:** It does not match, because the call captures only the visible window (A1). The recommendation now captures
  one screenshot per comment. Each records scroll position and pixel density. The overlay is hidden before capture, and
  O2 is the escalation for oversized elements. Stitching several captures is limited by the two-per-second cap (A1).
  Sticky headers and lazy-loaded content remain open edge cases.

### V5: The options mixed three separate decisions and missed some

- **Strategy:** Challenge the Options Framing
- **Investigation:** Reviewed option overlap and checked for common approaches the draft left out.
- **Result:** Confirmed
- **Impact:** The options were split into capture, transport, and handoff. The clipboard route (O11), WebSocket (O6), and
  push mechanisms (O12) were added. The headless option (O10) is marked single-source.

### V6: Some corroboration labels were inflated

- **Strategy:** Challenge the Evidence
- **Investigation:** Checked that each "corroborated by" pairing was independent and on topic.
- **Result:** Confirmed
- **Impact:** Pairings that were off topic, circular, or pattern-level only were relabeled in the registry. Same-vendor
  documentation is noted as such.

### V7: Prior-art conclusions lean on self-descriptions

- **Strategy:** Challenge the Evidence-Gathering Integrity
- **Investigation:** Checked which conclusions rest on READMEs, vendor pages, or competitor comparisons, and whether
  dropping any one changes the recommendation.
- **Result:** Partially Refuted
- **Impact:** These sources are marked self-reported or vendor claims. Dropping the competitor comparison (A38) only
  weakens the claim that no complete tool exists. Dropping A9 and A10 only removes the suggestion to look at them first.
  The core recommendation rests on official Chrome and Anthropic docs and does not change. No directive text was found
  in the summaries, but the pages were not re-read for planted content.

### V8: Page content sent to the agent is untrusted

- **Strategy:** Challenge the Recommendation
- **Investigation:** Considered what reaches the agent. This is reasoning only, with no source in the registry.
- **Result:** Confirmed as a risk
- **Impact:** HTML snippets and text from arbitrary pages flow into an agent that can edit code. That opens a path for
  instructions hidden in a page to reach the agent. Mark page-derived fields as untrusted in the tool output, cap their
  length, and do not auto-approve tools that change state. Screenshots on disk may also hold sensitive page data, so
  decide how long to keep them.

### V9: Inline image return was relied on too heavily

- **Strategy:** Challenge the Evidence
- **Investigation:** Checked the basis for MCP tools returning images inline.
- **Result:** Confirmed
- **Impact:** That basis is single-source and bounded by the output limit (A28). The recommendation now returns file
  paths plus text by default.

### V10: The draft did not explain why it set aside pi-annotate's transport

- **Strategy:** Challenge the Recommendation
- **Investigation:** Compared the draft's transport choice with the one concrete prior-art tool that uses native
  messaging (A10).
- **Result:** Partially Refuted
- **Impact:** pi-annotate targets a different agent, so it is a pattern, not evidence about Claude Code. The choice
  between O4 and O5 is now explicitly undecided until the spike test runs.

### Adjustments Made

- Transport became "O4, gated by a spike test, with O5 as fallback". It is marked as no clear winner until tested.
- Unsupported citations were fixed or removed, and the claim that no complete tool exists was weakened.
- The capture model was defined as one screenshot per comment, with scroll and pixel-density metadata.
- Options were restructured into three axes, and the clipboard, WebSocket, and push options were added.
- MCP hosting was labeled design judgment. The tools now return file paths by default.
- Corroboration labels were corrected, and the prior-art sources are marked self-reported.
- A prompt-injection and data-retention risk was added.

### Confidence Assessment

- **Confidence:** Medium
- **Remaining Risks:**
  - Chrome's local-network exemption for extensions is single-source and worded as "currently". The Chrome milestones it
    cites (145, 147, and 156, with 156 reaching stable on 2026-10-20) may already have changed the picture.
  - Prior-art coverage is partial. Snippet-only candidates (A11) and Anthropic's own browser extension were not examined,
    and one of them may already do the whole job.
  - Claude Code documentation was read in part (A27, A28, A32), and channels and the MCP image behavior are fast-moving.
  - Chrome Web Store review, cross-browser support, and how the service gets started and packaged were not researched.
  - The MCP specification's transport-security text was not read directly. A23 relies on blog summaries of it.

## Sources

All web sources were retrieved on 2026-11-27.

| ID  | Source | Link / location | Retrieved | Trust class | Summary (one line) | Evidence status |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | chrome.tabs reference | https://developer.chrome.com/docs/extensions/reference/api/tabs | 2026-11-27 | web | The visible-tab capture call grabs only the visible viewport, needs `activeTab` or all-URLs access, and is limited to 2 calls per second. | single source (official); used in practice per A9 |
| A2 | chrome.debugger reference | https://developer.chrome.com/docs/extensions/reference/api/debugger | 2026-11-27 | web | The debugger permission runs a subset of DevTools protocol commands, detaches when DevTools opens, and can be blocked by policy. | corroborated by A3, A6 |
| A3 | Chrome permissions list | https://developer.chrome.com/docs/extensions/reference/permissions-list | 2026-11-27 | web | Install warnings: debugger and tabCapture say "Read and change all your data on all websites"; tabs warns about history; activeTab, scripting, offscreen show none. | corroborated by A4 (same vendor) |
| A4 | activeTab and permission-warnings docs | https://developer.chrome.com/docs/extensions/develop/concepts/activeTab | 2026-11-27 | web | activeTab shows no install warning, grants temporary access after a toolbar, menu, shortcut, or omnibox gesture, and ends on cross-site navigation. | corroborated by A1, A3 (same vendor) |
| A5 | chrome.tabCapture reference | https://developer.chrome.com/docs/extensions/reference/api/tabCapture | 2026-11-27 | web | Tab capture yields a video stream after a user gesture; still screenshots are not addressed. | single source (official) |
| A6 | Debugger infobar sources | https://github.com/GoogleChrome/chrome-launcher/blob/main/docs/chrome-flags-for-tools.md (plus two others) | 2026-11-27 | web | Attaching the debugger shows a "started debugging this browser" bar the extension cannot hide. | corroborated across secondary sources |
| A7 | DevTools-protocol screenshot practitioner sources | https://issues.chromium.org/issues/40760789 (plus two others) | 2026-11-27 | web | Clipped protocol screenshots give full-page or element capture; scale by pixel density; about 16,384px cap; the bar shrinks the viewport. | corroborated; official protocol text not retrieved |
| A8 | DOM-to-image library comparisons | https://dev.to/accreditly/i-tested-html2canvas-html-to-image-and-modern-screenshot-on-the-same-card-4424 (plus two others) | 2026-11-27 | web | Re-render libraries differ in fidelity; cross-origin images and embedded frames fail. | corroborated by blogs; rankings conflict |
| A9 | visual-annotator README | https://github.com/wernerstrauch/visual-annotator | 2026-11-27 | web | Agent-annotation extension with hover picker, numbered markers, selector, box, styles, and per-element crops via visible-tab capture. | self-reported; pattern shared with A10 |
| A10 | pi-annotate README | https://github.com/nicobailon/pi-annotate | 2026-11-27 | web | Picker capturing selector, box, accessibility info, and CSS; crops or full-page images with numbered badges; uses a native messaging host. | self-reported; pattern shared with A9 |
| A11 | Other annotate-for-agents tools | https://github.com/ondrejnov/agent-annotate (plus five others) | 2026-11-27 | web | Several more tools pick and annotate elements for agents; some claim source locations; one posts to an HTTP endpoint. | snippet-level only; unexamined |
| A12 | @medv/finder | https://github.com/antonmedv/finder | 2026-11-27 | web | Small MIT library that generates unique CSS selectors, with filters and a positional fallback on timeout. | single source |
| A13 | Shadow DOM isolation guidance | https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM (plus two guides) | 2026-11-27 | web | Mount extension UI in a shadow root to block page CSS; closed mode is not a security boundary. | corroborated |
| A14 | MDN devicePixelRatio | https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio | 2026-11-27 | web | Pixel density maps CSS pixels to physical pixels and changes with zoom or a move to another display. | corroborated by A7 |
| A15 | React 19 _debugSource removal | https://github.com/facebook/react/issues/31981 | 2026-11-27 | web | React 19 removed the source-location field; fallbacks are the debug stack, build-plugin attributes, or fuzzy matching. | corroborated |
| A16 | Chrome native messaging | https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging | 2026-11-27 | web | 64 MiB extension-to-host and 1 MB host-to-extension limits; per-OS host file; allowed extension list; stdio framing. | single source (official); approach used per A24 |
| A17 | Extension service worker lifecycle | https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle | 2026-11-27 | web | Background script stops after 30s idle or a response over 30s; WebSockets and native ports keep it alive. | single source (official) |
| A18 | Extension network requests | https://developer.chrome.com/docs/extensions/develop/concepts/network-requests | 2026-11-27 | web | Background scripts and extension pages may request hosts listed in host permissions; content scripts count as cross-origin. | single source (official) |
| A19 | Chrome blog, Local Network Access prompt | https://developer.chrome.com/blog/local-network-access | 2026-11-27 | web | Chrome asks permission before sites reach local or loopback addresses; launched in Chrome 142. | consistent with A20 on timing |
| A20 | ExtensionLaunch blog on Local Network Access for extensions | https://extensionlaunch.com/blog/chrome-local-network-access-extensions | 2026-11-27 | web | Quotes Google: extensions with host permissions are "currently" allowed local requests; lists milestones 142, 145, 147, 156. | single source (caveated) for the exemption |
| A21 | Chrome Local Network Access guide | https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access | 2026-11-27 | web | Web service workers cannot trigger the prompt; WebSockets to loopback are gated; extensions are not mentioned. | consistent with A20 on WebSockets |
| A22 | rimlock issue #35 | https://github.com/maxdubmors/rimlock/issues/35 | 2026-11-27 | web | A user reports extension requests to localhost work without a local-network prompt. | single source (weak; snippet only) |
| A23 | MCP localhost DNS-rebinding write-ups | https://dev.to/mcpscore/dns-rebinding-and-mcp-why-nine-in-ten-servers-skip-the-origin-check-4idc (plus two others) | 2026-11-27 | web | Binding to 127.0.0.1 is not enough; check Host, check Origin, and require a token. | corroborated by multiple blogs; spec not read |
| A24 | Bitwarden and 1Password browser integration | https://support.1password.com/connect-1password-browser-app/ (plus one secondary) | 2026-11-27 | web | Password managers use native messaging; policy and Snap or Flatpak installs can block it. | partly corroborated |
| A25 | chrome.downloads reference | https://developer.chrome.com/docs/extensions/reference/api/downloads | 2026-11-27 | web | Downloads can only be written relative to the Downloads folder. | single source (official) |
| A26 | Playwright MCP extension and Browser MCP | https://playwright.dev/mcp/configuration/browser-extension (plus one other) | 2026-11-27 | web | Browser-to-agent bridge extensions use a localhost WebSocket with a token and host checks. | corroborated by each other |
| A27 | Claude Code MCP docs: transports and channels | https://code.claude.com/docs/en/mcp | 2026-11-27 | web | Claude Code supports locally launched, HTTP, SSE, and WebSocket MCP servers; channel push needs a launch flag. | single source (official; partly read) |
| A28 | Claude Code MCP docs: images and resources | https://code.claude.com/docs/en/mcp | 2026-11-27 | web | Images from MCP tools show inline and are saved full-size with a path; bounded by the tool output limit; image resources not confirmed. | single source (official) |
| A29 | Claude Code channels docs | https://code.claude.com/docs/en/channels | 2026-11-27 | web | Channels are a gated research preview; custom ones need a development flag; syntax may change. | consistent with A27 (same vendor) |
| A30 | Claude Code common workflows | https://code.claude.com/docs/en/common-workflows | 2026-11-27 | web | Claude Code accepts images by paste, drag and drop, or a file path in the prompt. | single source (official) |
| A31 | Claude Code headless mode | https://code.claude.com/docs/en/headless | 2026-11-27 | web | `claude -p` runs non-interactively, starts in manual permission mode, and recommends `--bare` for scripts. | single source (official) |
| A32 | Claude Code hooks docs | https://code.claude.com/docs/en/hooks | 2026-11-27 | web | Hooks can inject text context, spill large text to a file, and showed no image handling in the part read. | single source (official; partly read) |
| A33 | Anthropic vision docs | https://platform.claude.com/docs/en/build-with-claude/vision | 2026-11-27 | web | Image size and token limits; a 1920x1080 screenshot is downsized on the standard tier; location output is approximate. | consistent with A34 (same vendor) |
| A34 | Anthropic coordinates docs | https://platform.claude.com/docs/en/build-with-claude/vision-coordinates | 2026-11-27 | web | Absolute pixel coordinates work best; resize first; crop small targets; divide by display scale on HiDPI screens. | consistent with A33 (same vendor) |
| A35 | Set-of-Mark prompting paper | https://arxiv.org/abs/2310.11441 | 2026-11-27 | web | Numbered marks on image regions improved GPT-4V's ability to pick out regions. | single source; not tested with Claude |
| A36 | Agentation | https://github.com/benjitaylor/agentation | 2026-11-27 | web | In-page toolbar posts notes to a local HTTP intake plus a launched MCP server with list and resolve tools; no screenshots; in-memory only; PolyForm Shield license. | self-reported |
| A37 | React Grab | https://github.com/aidenybai/react-grab | 2026-11-27 | web | Copies an element's HTML and React component stack with file and line to the clipboard; development mode only; MIT. | corroborated for existence |
| A38 | Paradev comparison page | https://paradev.com/compare/visual-ui-editing-coding-agents | 2026-11-27 | web | Competitor comparison of click-to-change tools; says the Stagewise toolbar is deprecated and Claude Code has no built-in click-to-select. | interested party; partly consistent with A39 |
| A39 | Stagewise repo and Cursor design mode | https://github.com/stagewise-io/stagewise | 2026-11-27 | web | Stagewise is now an AGPL agentic IDE; Cursor's browser visual editor is proprietary. | consistent with A38 |
| A40 | Chrome DevTools MCP, Playwright MCP, BrowserTools MCP | https://github.com/ChromeDevTools/chrome-devtools-mcp (plus two others) | 2026-11-27 | web | Agent-driven browser tools that take screenshots; none lets a human pin comments. | corroborated |
| A41 | Marker.io and BugHerd MCP | https://bugherd.com/feature/mcp (plus one other) | 2026-11-27 | web | Paid hosted feedback tools that expose screenshots and comments to agents over MCP. | vendor claims only |

### A1: chrome.tabs reference, recommendation-bearing

- **Link / location:** https://developer.chrome.com/docs/extensions/reference/api/tabs
- **Retrieved:** 2026-11-27
- **Trust class:** web (outside the trust boundary; official Chrome documentation)
- **Summary:** The visible-tab capture call needs `activeTab` or all-URLs access and captures only the visible area of
  the active tab. It is limited to two calls per second and is described as expensive. Restricted pages such as Chrome's
  own settings pages can be captured only with `activeTab`.
- **Evidence status:** single source (official); used in practice per A9

### A4: activeTab and permission-warnings docs, recommendation-bearing

- **Link / location:** https://developer.chrome.com/docs/extensions/develop/concepts/activeTab and
  https://developer.chrome.com/docs/extensions/develop/concepts/permission-warnings
- **Retrieved:** 2026-11-27
- **Trust class:** web (outside the trust boundary; official)
- **Summary:** `activeTab` shows no install warning. It grants temporary access to the current tab after a toolbar
  click, context menu, keyboard shortcut, or omnibox gesture. It works with script injection when `scripting` is also
  declared. Access ends when the tab navigates to another site or closes.
- **Evidence status:** corroborated by A1, A3 (same vendor)

### A18: Extension network requests, recommendation-bearing

- **Link / location:** https://developer.chrome.com/docs/extensions/develop/concepts/network-requests
- **Retrieved:** 2026-11-27
- **Trust class:** web (outside the trust boundary; official)
- **Summary:** Extension background scripts and pages can reach servers outside their own origin when host permissions
  list them, per host and per scheme. Content scripts are always treated as cross-origin, so they should hand requests to
  the background script. The page fetched did not explain how cross-origin headers apply to extension origins.
- **Evidence status:** single source (official)

### A20: ExtensionLaunch blog on Local Network Access for extensions, recommendation-bearing

- **Link / location:** https://extensionlaunch.com/blog/chrome-local-network-access-extensions
- **Retrieved:** 2026-11-27
- **Trust class:** web (outside the trust boundary; third-party blog)
- **Summary:** It quotes Google's adoption guide, last updated 2026-05-18: "Currently, extensions that have the
  necessary host permissions are allowed to make local network requests". It also quotes "no plans to apply LNA
  restrictions to extensions". It lists milestones: Chrome 142 on by default for requests, 145 splitting the permission,
  147 adding WebSockets, and 156 removing the enterprise opt-out, with stable on 2026-10-20. The blog itself warns that
  "currently" is not a promise. The original Google text was not fetched directly.
- **Evidence status:** single source (caveated) for the exemption; timeline consistent with A19, A21

### A23: MCP localhost DNS-rebinding write-ups, recommendation-bearing

- **Link / location:** https://dev.to/mcpscore/dns-rebinding-and-mcp-why-nine-in-ten-servers-skip-the-origin-check-4idc,
  https://safeguard.sh/resources/blog/mcp-http-server-origin-header-dns-rebinding,
  https://rafter.so/blog/mcp-dns-rebinding-localhost
- **Retrieved:** 2026-11-27 (search summaries)
- **Trust class:** web (outside the trust boundary; secondary blogs)
- **Summary:** All three agree that binding a local service to 127.0.0.1 does not stop a browser page from sending it
  requests. Cross-origin rules only decide whether the page can read the response. The fixes they recommend are checking
  the Host header against local names, checking the Origin header, and requiring a token. They cite the MCP HTTP
  transport spec as requiring Origin checks, but that spec text was not read.
- **Evidence status:** corroborated by multiple blogs; spec not read

### A27: Claude Code MCP docs, transports and channels, recommendation-bearing

- **Link / location:** https://code.claude.com/docs/en/mcp
- **Retrieved:** 2026-11-27 (first 100,000 of 178,344 characters)
- **Trust class:** web (outside the trust boundary; official)
- **Summary:** Claude Code supports HTTP (including Streamable HTTP), locally launched stdio, SSE (deprecated), and
  WebSocket MCP servers. A launched server receives the project directory in its environment. A server can push messages
  into a running session only when the user starts Claude Code with the channels flag.
- **Evidence status:** single source (official; partly read)

### A28: Claude Code MCP docs, images and resources, recommendation-bearing

- **Link / location:** https://code.claude.com/docs/en/mcp (sections on images in tool results, MCP resources, and
  output limits)
- **Retrieved:** 2026-11-27
- **Trust class:** web (outside the trust boundary; official)
- **Summary:** When an MCP tool returns a PNG, JPEG, GIF, or WebP, Claude sees it inline, possibly scaled down. Claude
  Code v2.1.283 and later also saves the original under the session's tool-results folder and gives Claude the path,
  unless session persistence is off. Image tools stay subject to the MCP output token limit. Resources attach text and
  structured data, and the docs do not confirm images.
- **Evidence status:** single source (official)

### A30: Claude Code common workflows, recommendation-bearing

- **Link / location:** https://code.claude.com/docs/en/common-workflows
- **Retrieved:** 2026-11-27
- **Trust class:** web (outside the trust boundary; official)
- **Summary:** Claude Code accepts images by drag and drop, paste, or a file path in the prompt, and can generate code
  from screenshots. The page does not describe the file-reading tool's image handling directly.
- **Evidence status:** single source (official)

### A34: Anthropic coordinates docs, recommendation-bearing

- **Link / location:** https://platform.claude.com/docs/en/build-with-claude/vision-coordinates
- **Retrieved:** 2026-11-27
- **Trust class:** web (outside the trust boundary; official)
- **Summary:** Claude works best with absolute pixel coordinates, not normalized ones. Coordinates refer to the image
  after Claude resizes it, so resizing first makes them map one to one. Small elements lose precision when downscaled,
  so crop the region and offset by the crop origin. On HiDPI screens, divide by the display scale factor.
- **Evidence status:** consistent with A33 (same vendor)
