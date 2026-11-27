# Decision Log: Browser Visual Feedback for Coding Agents (Feedbag)

Every decision behind [../feature-specification.md](../feature-specification.md), with rationale, evidence, and
rejected alternatives. The user delegated every judgment call ("for this, making all the decisions for me"), so the
planning run settled each decision from the stated request and the research report at
`docs/research/browser-visual-feedback-for-coding-agents.md`. That report's `A#` and `O#` identifiers are cited below as
`research A#` and `research O#`.

## Trivial decisions

- D20: Chrome only, loaded locally — Chrome only, loaded on the developer's own machine and not published to the store
  (considered publishing to the Chrome Web Store; rejected because it is cut for scope). — Referenced in spec: Out of
  Scope.

## Full decisions

### D1: Single developer on their own machine

- **Question:** Who uses Feedbag, and where?
- **Decision:** One developer, on their own computer, reviewing pages in their own Chrome, usually their own app on a
  local development server.
- **Rationale:** The request says "i can use my browser" and names "a locally hosted service". Nothing describes other
  users.
- **Evidence:** User request (scope-boundary.md, Stated Scope).
- **Rejected alternatives:**
  - A shared team feedback tool with accounts. Rejected because nothing in the request mentions other people, and hosted
    tools already exist for that (research A41).
- **Linked technical notes:** —
- **Driven by findings:** —
- **Dependent decisions:** D8, D9, D10, D20
- **Referenced in spec:** Actors and Triggers

### D2: One draft batch at a time, which may span pages

- **Question:** Is each comment sent on its own, or are comments grouped, and how do pages relate to the group?
- **Decision:** Comments collect in one draft batch, and the developer sends the batch when ready. A draft may hold
  comments from several pages. Each comment records its own page, and the popup and the agent see comments grouped by
  page. Markers for earlier comments are not redrawn when the developer returns to a page.
- **Rationale:** The request asks to send "screenshot and comments", in the plural. Prior-art tools number several
  comments per page (research A9, A10). A batch lets the developer review before sending and gives the agent one unit
  of work.
- **Evidence:** User request; research A9, A10.
- **Rejected alternatives:**
  - Send each comment immediately. Rejected because the developer could not review the set, and the agent would get a
    stream of fragments with no signal that the set is complete.
  - One draft per page, with a separate draft for each page visited. Rejected because the developer would juggle several
    drafts and badge counts. Each comment already records its page (D6), so grouping covers the same need.
  - Ask the developer to send or discard before picking on another page. Rejected because it interrupts a review that
    naturally moves across pages.
  - Redraw earlier markers on return. Deferred (spec Deferred (YAGNI)), because the popup already lists comments by page.
- **Linked technical notes:** —
- **Driven by findings:** F1
- **Dependent decisions:** D13, D15, D19
- **Referenced in spec:** Primary Flow; Alternate Flows and States

### D3: Each comment pins one element

- **Question:** What does a comment point at?
- **Decision:** One page element, chosen by clicking, with the option to move the selection to the enclosing element.
- **Rationale:** The request says "pinpoint visual elements". The hover-and-click picker with a move-to-parent control
  is the shared pattern in prior art (research A9, A10).
- **Evidence:** User request; research A9, A10.
- **Rejected alternatives:**
  - Free-form region drawing. Deferred (see spec Deferred (YAGNI)) because no need beyond elements was described.
  - Several elements per comment. Rejected because the developer can write one comment per element, which keeps each
    number tied to one outline.
- **Linked technical notes:** —
- **Driven by findings:** F5
- **Dependent decisions:** D5, D6, D17, D21
- **Referenced in spec:** Primary Flow

### D4: Picking starts from the toolbar button or a shortcut

- **Question:** How does the developer start picking?
- **Decision:** From the Feedbag toolbar popup or by pressing its keyboard shortcut on the current tab.
- **Rationale:** The minimal permission that allows a screenshot with no install warning is granted only after a
  toolbar, menu, shortcut, or omnibox gesture, and ends when the tab moves to another site (research A1, A3, A4). A
  click inside the page does not count.
- **Evidence:** research A1, A3, A4.
- **Rejected alternatives:**
  - An always-on picker on every site. Rejected because it needs broad all-sites access, which brings an install
    warning, and the request does not need it.
- **Linked technical notes:** —
- **Driven by findings:** F7
- **Dependent decisions:** D5, D22
- **Referenced in spec:** Actors and Triggers

### D5: One annotated screenshot and one close-up per comment

- **Question:** What images does each comment carry?
- **Decision:** A screenshot of the visible window taken when the element is picked (D31), with a numbered outline drawn
  around the element. Plus an un-annotated close-up crop of the element. All of Feedbag's own interface, including
  earlier markers, is hidden before capture. Because the number is drawn into the image, it never changes (D19).
- **Rationale:** The request asks for "screenshot and comments that reference the appropriate places in the
  screenshot". A per-comment screenshot keeps every outline correct regardless of scrolling (research validation V4).
  Anthropic's guidance says small elements lose detail when an image is downscaled and recommends sending a crop
  (research A34). A numbered outline matches prior art (research A9, A10). The Set-of-Mark evidence that marks help is
  for a different model only (research A35), which is why the close-up stays un-annotated.
- **Evidence:** User request; research A1, A9, A10, A34, A35.
- **Rejected alternatives:**
  - One full-page screenshot with all markers. Rejected because it needs the debugger permission with strong warnings
    and an unhideable bar (research A3, A6).
  - Re-rendering the page into an image with a library. Rejected because it is not what the developer saw and drops
    cross-origin images (research A8).
  - A clean full-window copy as well. Rejected because the outline does not cover the element and the close-up gives
    an unmarked view.
- **Linked technical notes:** T3
- **Driven by findings:** F2, F32
- **Dependent decisions:** D17, D19
- **Referenced in spec:** Primary Flow

### D6: Element details captured with each comment

- **Question:** What does the agent get to locate the element in code?
- **Decision:** A unique selector for the element, its visible text, a short excerpt of its HTML, its position and size
  in the screenshot, a few key visual styles, the page address, the window size, and the screen density.
- **Rationale:** The agent has to find the element in source code. These are the fields shipping tools capture (research
  A9, A10, A12, A14). Position in the screenshot follows Anthropic's advice to use absolute pixel coordinates (research
  A34).
- **Evidence:** research A9, A10, A12, A14, A34.
- **Rejected alternatives:**
  - The full HTML of the element. Rejected because it can be very large and is page content the agent must treat as
    untrusted (D14).
  - Every computed style. Rejected because a short set covers visual changes without flooding the agent.
- **Linked technical notes:** —
- **Driven by findings:** —
- **Dependent decisions:** D7, D14
- **Referenced in spec:** Primary Flow

### D7: Source-code location is not detected

- **Question:** Should Feedbag detect the source file and line of the element?
- **Decision:** No. Deferred to the spec's Deferred (YAGNI) section.
- **Rationale:** Simpler-version test. The D6 details let an agent search the project. Source detection needs a build
  plugin or framework internals, and React 19 removed the field tools relied on (research A15).
- **Evidence:** research A15, A37.
- **Rejected alternatives:**
  - Read the React component stack the way React Grab does. Rejected for now because there is no evidence the
    developer's app uses React, and it works in development builds only (research A37).
- **Linked technical notes:** —
- **Driven by findings:** —
- **Dependent decisions:** —
- **Referenced in spec:** Deferred (YAGNI)

### D8: The extension sends to a local service on the same machine

- **Question:** How does the extension deliver a batch?
- **Decision:** It sends the batch directly to the feedback service on the same machine. This is subject to OI-1. If
  Chrome blocks that, the fallback is Chrome's helper-app messaging.
- **Rationale:** The request names "a locally hosted service". A direct request from the extension's background script
  is the simplest route and is documented (research A17, A18). It currently works for extensions, but that rests on a
  single quoted source (research A20, A22), so OI-1 gates it.
- **Evidence:** User request; research A17, A18, A19, A20, A21, A22, O4, O5.
- **Rejected alternatives:**
  - Chrome helper-app messaging as the first choice. Kept as the fallback because it needs per-OS setup and a fixed
    extension ID (research A16, A24).
  - A two-way live connection. Rejected because nothing needs to be pushed back to the browser (spec Out of Scope).
  - Writing files to the Downloads folder. Rejected because files can only land under Downloads, and there is no
    confirmation channel (research A25).
- **Linked technical notes:** T1
- **Driven by findings:** —
- **Dependent decisions:** D9, D16
- **Referenced in spec:** Primary Flow

### D9: Only the paired extension can send

- **Question:** How does the service tell the extension apart from everything else on the machine?
- **Decision:** A one-time pairing code, entered in the extension's popup, used for every project on the machine (D26).
  The extension and the service prove to each other that they are the paired pair before either reveals anything: the
  service rejects anything that is not the Feedbag extension, not addressed to the local machine, or not paired, and
  the extension sends nothing to a program that cannot prove it is the paired service. Every rejection is the same
  minimal reply, with no project name, path, reason, or pairing state. Because of that, a rejected pairing and an
  impostor look identical to the extension, so both show one "Not paired" message that also says the service could not
  be confirmed (amended during implementation planning, R1).
- **Rationale:** Any web page can send requests to a local port, so binding to the local machine alone is not enough
  (research A23). Using one code per machine instead of per project keeps pairing a one-time step.
- **Evidence:** research A23.
- **Rejected alternatives:**
  - No authentication. Rejected because any web page could plant instructions for the agent in the project.
  - A pairing code per project. Rejected because the developer would re-pair every time they switch projects.
  - Check only the extension, and trust whatever answers on the port. Rejected because any program on that port would
    receive the pairing secret and every screenshot (F22).
- **Linked technical notes:** T2, T5
- **Driven by findings:** F18, F22, F23
- **Dependent decisions:** D26
- **Referenced in spec:** Actors and Triggers

### D10: One service per project, started by the developer

- **Question:** Who runs the service, and how does it know which project gets the feedback?
- **Decision:** The developer starts the service from a terminal in the project folder. It serves that project until
  stopped, on one fixed port. Only one service runs at a time. A second one refuses to start and names the project the
  first is serving. If another program holds the port, the service names the port and says to free it.
- **Rationale:** Tying the service to the folder it starts in answers "which project" with no configuration. One at a
  time means the extension always has one fixed place to send.
- **Evidence:** User request (local service, Claude Code reads the feedback in the project).
- **Rejected alternatives:**
  - A background service that starts with the computer and routes by project. Rejected because routing needs the
    developer to choose a project per batch, and nothing asks for several projects at once.
  - A configurable port. Deferred (spec Deferred (YAGNI)), because no conflict has been reported and a fixed port lets
    the extension always know where to look.
- **Linked technical notes:** —
- **Driven by findings:** F26
- **Dependent decisions:** D11, D16, D23
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes

### D11: Feedback is saved as files in the project

- **Question:** Where does a received batch live?
- **Decision:** As its own set of files, a comment file plus image files, in a feedback folder inside the project. The
  service creates the folder at startup if it is missing and makes sure it is excluded from version control, so feedback
  is not committed by accident. A batch becomes visible only once all its files are written. A partial batch left by a
  stopped service is removed at the next start.
- **Rationale:** Files on disk are the evidence-robust core of the design (research recommendation and V3). Claude Code
  can read image files by path (research A30). Files also stay readable by the developer.
- **Evidence:** research A30, A36, recommendation.
- **Rejected alternatives:**
  - Keep feedback in the service's memory. Rejected because pending items would be lost on restart, the limitation
    noted for Agentation (research A36).
  - Store outside the project. Rejected because the agent works in the project folder.
- **Linked technical notes:** —
- **Driven by findings:** F14, F17
- **Dependent decisions:** D12, D18, D28
- **Referenced in spec:** Primary Flow; Coordinations

### D12: The agent reads feedback through agent tools that read the project folder

- **Question:** How does the coding agent find and use feedback?
- **Decision:** Feedbag provides agent tools that the coding agent launches itself. They read the project's feedback
  folder directly, offering list pending, get a batch, and resolve with a note. They work whether or not the feedback
  service is running. A batch is returned as the comments and details plus the paths of its images, and the agent opens
  those images.
- **Rationale:** Claude Code supports launched tool servers (research A27) and can read images from file paths (research
  A30). Reading the folder directly opens no second network endpoint that web pages could reach (research validation
  V3, A23). Returning paths avoids the single-source inline image behavior and its output limit (research A28, V9).
- **Evidence:** research A23, A27, A28, A30, V3, V9.
- **Rejected alternatives:**
  - An agent-tool endpoint on the running service. Rejected because the agent could only read feedback while the
    service runs, and it adds a second network endpoint.
  - Files only, with no tools. Rejected because the agent would have no way to discover feedback or mark it resolved.
    Supporting agents that read the folder without the tools is deferred (spec Deferred (YAGNI)), since only Claude
    Code is named and it can use the tools (F28).
  - Return images inline in the tool result. Rejected as the default because it rests on one source and counts against
    the output limit (research A28).
- **Linked technical notes:** —
- **Driven by findings:** F28
- **Dependent decisions:** D13, D14, D25
- **Referenced in spec:** Actors and Triggers

### D13: Two feedback statuses: pending and resolved

- **Question:** What states does a saved batch move through?
- **Decision:** Pending until the agent resolves it with a note, then resolved. Reading does not change the status.
  Resolving is all or nothing, and the first resolution wins. The note names any comment the agent did not complete.
  To get an undone comment done, the developer sends it again.
- **Rationale:** The request wants the agent to "make the requested changes". Marking done prevents re-applying the same
  feedback. Agentation ships similar resolve tools (research A36).
- **Evidence:** User request; research A36.
- **Rejected alternatives:**
  - Add in progress and dismissed. Deferred (spec Deferred (YAGNI)) because two states meet the need.
  - Mark resolved per comment. Rejected because the batch is the unit of work (D2). The resolve note can mention any
    comment left undone.
- **Linked technical notes:** —
- **Driven by findings:** F14, F27
- **Dependent decisions:** —
- **Referenced in spec:** Primary Flow; Coordinations

### D14: Everything from the page is marked as untrusted for the agent

- **Question:** How is content taken from the page handled when it reaches the agent?
- **Decision:** Every page-derived field (visible text, HTML excerpt, selector, attributes, styles, page address, frame
  notices) and both images are clearly marked as page content, separate from the developer's comment, in the tools'
  output and in the saved files. Text is length-limited. The resolve note is labeled as written by the agent. The
  developer's comment is the only instruction.
- **Rationale:** Arbitrary page content flows into an agent that edits code, which is a path for hidden instructions
  (research validation V8). This is a correctness and safety necessity of the requested flow, not speculative hardening.
- **Evidence:** research V8 (reasoning-only in the research, applied here as a necessity of sending page content to an
  agent).
- **Rejected alternatives:**
  - Send page content unmarked. Rejected because a page could steer the agent.
  - Send no page text at all. Rejected because the agent needs text to find the element (D6).
  - Mark only text and HTML. Rejected because class names, addresses, and text inside screenshots carry the same risk
    (F20).
- **Linked technical notes:** —
- **Driven by findings:** F20
- **Dependent decisions:** —
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes

### D15: Unsent drafts survive failures, navigation, and restarts

- **Question:** What happens to comments when sending fails, the page changes, or the browser restarts?
- **Decision:** The draft is kept until it is sent successfully or the developer discards it. It survives failed sends,
  reloads, navigation, closing the tab, reloading the extension, and restarting Chrome. A draft caught mid-send returns
  to open. An open comment form is saved with its typed text when the page reloads, or dropped if empty. A comment that
  cannot be stored is reported as not saved. The extension clears the draft only after the service confirms the batch
  is fully saved.
- **Rationale:** Losing screenshots and comments the developer just wrote is the worst outcome for this tool. The
  extension loses page access on navigation (research A4), so the draft has to live with the extension, not the page.
- **Evidence:** research A4.
- **Rejected alternatives:**
  - Discard the draft on navigation. Rejected because a routine reload would destroy work.
  - Set a fixed maximum draft size. Rejected for now because a clear "not saved" outcome covers the failure without
    inventing a limit.
- **Linked technical notes:** —
- **Driven by findings:** F3, F12, F13, F24
- **Dependent decisions:** —
- **Referenced in spec:** Alternate Flows and States; Edge Cases and Failure Modes

### D16: Send confirmation names the destination project

- **Question:** How does the developer know the feedback went to the right place?
- **Decision:** The success toast names the project from the service's save reply and the number of comments. The
  destination is also shown before Send (D23).
- **Rationale:** With one service per project (D10), sending while the wrong project's service is running is easy to
  do. Naming the project makes that visible at once.
- **Evidence:** Dependency on D10.
- **Rejected alternatives:**
  - A generic "sent" message. Rejected because it hides a wrong destination.
- **Linked technical notes:** —
- **Driven by findings:** F8
- **Dependent decisions:** —
- **Referenced in spec:** Primary Flow

### D17: Elements larger than the window are captured partially

- **Question:** What happens when the element does not fit in the window?
- **Decision:** The screenshot shows the visible part, the outline is drawn on that part, and the comment records that
  the element extends past the visible area.
- **Rationale:** The visible-window screenshot cannot capture more (research A1). Full-page capture is deferred.
- **Evidence:** research A1, V4.
- **Rejected alternatives:**
  - Stitch several screenshots together. Rejected because it is limited to two captures per second and duplicates
    sticky headers (research A1, V4).
- **Linked technical notes:** —
- **Driven by findings:** —
- **Dependent decisions:** —
- **Referenced in spec:** Edge Cases and Failure Modes

### D18: Feedback stays until the developer deletes it

- **Question:** How long are saved batches kept?
- **Decision:** Indefinitely, pending and resolved alike, until the developer deletes them. Deleting is also how the
  developer undoes a batch sent to the wrong project.
- **Rationale:** Simplest behavior. The folder is ignored by version control (D11), so it does not leak into commits.
  Automatic clean-up is deferred.
- **Evidence:** research V8 (retention noted as a decision to make).
- **Rejected alternatives:**
  - Delete batches when resolved. Rejected because the developer may want to check what the agent was asked.
- **Linked technical notes:** —
- **Driven by findings:** F8
- **Dependent decisions:** —
- **Referenced in spec:** Alternate Flows and States

### D19: Draft comments can be edited and removed before sending

- **Question:** Can the developer fix mistakes before sending?
- **Decision:** Yes. Edit text or remove a comment from the popup while the draft is not sending. Removal asks for
  confirmation (D30). Numbers never change once given, so gaps are allowed and nothing is redrawn.
- **Rationale:** A necessity of a usable draft batch (D2). The number is drawn into the screenshot (D5), so renumbering
  would leave images and the list disagreeing. Fixed numbers also match what the developer remembers saying.
- **Evidence:** Dependency on D2.
- **Rejected alternatives:**
  - No editing, discard only. Rejected because one typo would cost every other comment.
  - Gap-free renumbering with redrawn screenshots. Rejected because simpler fixed numbers satisfy the same need, and
    redrawing needs an un-annotated copy that D5 does not keep.
- **Linked technical notes:** —
- **Driven by findings:** F2
- **Dependent decisions:** —
- **Referenced in spec:** Primary Flow

### D21: Presses and keys do not reach the page while picking

- **Question:** What does the page itself experience while the developer is picking?
- **Decision:** While picking is on, the developer's clicks, Escape, and typing in the comment form go to Feedbag only.
  A picked link does not navigate and a picked button does not submit. Hover still reaches the page, so hover styles
  and open menus stay visible for the screenshot. Keys named in the hover label move the selection up to the enclosing
  element and back down. The selection holds until the pointer leaves it, and a click picks what is outlined.
- **Rationale:** Links and buttons are the commonest comment targets. If the page received the click, a link would
  navigate away and end picking (F4). Moving up and down lets the developer reach a parent or an element under an
  invisible layer (F5). Escape and typing must not trigger the page's own handlers (F6).
- **Evidence:** research A4 (navigation ends page access), A9, A10 (prior-art pickers move to the parent); F4, F5, F6.
- **Rejected alternatives:**
  - Let clicks pass through to the page. Rejected because commenting on a link would navigate away.
  - Block hover as well. Rejected because hover states are a common thing to comment on (F3).
- **Linked technical notes:** —
- **Driven by findings:** F4, F5, F6
- **Dependent decisions:** —
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes

### D22: The toolbar popup holds picking controls and the draft

- **Question:** Where does the developer find the draft and Send, given that the toolbar button also starts picking?
- **Decision:** The toolbar button opens a popup with Start or Stop picking, the draft grouped by page, Send, Discard, and
  pairing. The keyboard shortcut toggles picking directly. The popup opens on any page, including pages where Feedbag
  cannot run, and after the tab has moved away.
- **Rationale:** One button cannot both toggle picking and open the panel (F7). The popup is owned by the extension, so
  it works without access to the page and out of the page's reach (D27). Opening it is a toolbar gesture, which grants
  page access for capture (research A4).
- **Evidence:** research A4; F7.
- **Rejected alternatives:**
  - A panel drawn inside the page. Rejected because it disappears on navigation and sits within the page's reach.
- **Linked technical notes:** —
- **Driven by findings:** F7, F30, F35
- **Dependent decisions:** D23
- **Referenced in spec:** Actors and Triggers

### D23: The destination project is shown before Send

- **Question:** How does the developer avoid sending to the wrong project?
- **Decision:** The Send button names the project the running service is serving, for example "Send 4 comments to
  shop-frontend". When no service is running, Send says so before the developer clicks.
- **Rationale:** D16's toast reports a wrong destination only after the batch is saved (F8). The project is already
  known before Send (Coordinations), so showing it costs nothing.
- **Evidence:** Dependency on D10, D16; F8.
- **Rejected alternatives:**
  - A separate confirmation step before every send. Rejected because naming the destination on the button gives the
    same information with no extra click.
- **Linked technical notes:** —
- **Driven by findings:** F8
- **Dependent decisions:** —
- **Referenced in spec:** Primary Flow; Coordinations

### D24: A send is never saved twice

- **Question:** What stops a retried or double-clicked send from creating a duplicate batch?
- **Decision:** The draft is locked while sending: Send cannot be clicked again, comments cannot be changed, and picking
  waits. Each draft has an identity. When the service receives a draft it already saved, it returns the existing batch
  instead of creating a second one. If the re-sent draft was edited, the service replaces the saved batch while it is still
  pending, and refuses once it is resolved, telling the developer to send the changes as a new draft.
- **Rationale:** A lost reply after a successful save sends the draft back to open, and the natural retry would
  duplicate it, so the agent could act twice (F10). Locking prevents comments added mid-send from being cleared unsent
  (F11).
- **Evidence:** Dependency on D13 and D15; F10, F11.
- **Rejected alternatives:**
  - Tell the developer to check the project before retrying. Rejected because they cannot see whether the save landed.
  - Remove only the sent comments on success, without locking. Rejected because locking is simpler and a send is short.
- **Linked technical notes:** T4
- **Driven by findings:** F10, F11, F13
- **Dependent decisions:** —
- **Referenced in spec:** Alternate Flows and States; Edge Cases and Failure Modes; Coordinations

### D25: One-time agent setup, and the developer asks the agent

- **Question:** How do the agent tools get set up, and what prompts the agent to read feedback?
- **Decision:** The first time the service runs in a project, it shows the one-time instructions for adding Feedbag's
  agent tools to the coding agent for that project. After sending, the developer asks the agent to check Feedbag. The
  agent edits code under its own normal permission settings, and Feedbag never approves edits on the developer's
  behalf.
- **Rationale:** The Outcome depends on the tools being set up, and nothing covered that (F15). Nothing gives the agent a
  reason to check unprompted (F16). Keeping the developer in the loop is the third mitigation from research V8 (F16).
- **Evidence:** research A27 (Claude Code launches tool servers configured per project), V8; F15, F16.
- **Rejected alternatives:**
  - The agent checks on its own. Rejected because nothing supports it, and live push is deferred.
  - The service changes the agent's configuration itself. Rejected because it would write agent settings the developer
    did not review.
- **Linked technical notes:** —
- **Driven by findings:** F15, F16
- **Dependent decisions:** —
- **Referenced in spec:** Actors and Triggers; Alternate Flows and States

### D26: Pairing code lifecycle and fixed extension identity

- **Question:** How long does the pairing code last, where does it live, and how does the service know which extension
  is Feedbag's?
- **Decision:**
  - The code is created once per machine and kept in the developer's own settings, outside every project.
  - The service shows it at startup only while no extension is paired, and on request at any time.
  - The developer can ask the service to replace it, which unpairs the extension until the new code is entered.
  - The code never appears in project files, batch files, or any reply.
  - The extension's identity is fixed by the extension itself, so it stays the same however it is loaded, and the
    service knows it before accepting anything.
- **Rationale:** Printing the code at every start puts it in terminal history and screen shares, and a leaked code
  needs a way to be replaced (F18). A locally loaded extension can otherwise change identity when reloaded from a
  different folder, which would leave the developer in a "Not paired" loop that re-entering the code cannot fix (F18).
- **Evidence:** research A16 (the extension identity must stay fixed), A23; F18.
- **Rejected alternatives:**
  - A new code at every start. Rejected because pairing would no longer be one-time.
  - Accept any extension that knows the code. Rejected because another installed extension could submit batches.
- **Linked technical notes:** T5
- **Driven by findings:** F18
- **Dependent decisions:** —
- **Referenced in spec:** Alternate Flows and States

### D27: Page scripts cannot read or change comments

- **Question:** Can the page being reviewed interfere with what the developer writes or sends?
- **Decision:** No. Scripts on the page cannot read what the developer types, change a comment, trigger a pick, Save, or
  Send, or add comments to the draft. Only the developer's own input does those things. The text the developer reviews
  in the popup is the text that is sent.
- **Rationale:** The developer's comment is the instruction the agent trusts (D14). A hostile or compromised page script
  that could rewrite it would be giving the agent instructions with the extension's credentials (F19).
- **Evidence:** research A13 (sealing UI from page styles is not a security boundary); F19.
- **Rejected alternatives:**
  - Draw the comment form directly in the page with style isolation only. Rejected because that keeps styles out but not
    scripts.
- **Linked technical notes:** T6
- **Driven by findings:** F19
- **Dependent decisions:** —
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes

### D28: The service names every file

- **Question:** Can anything outside Feedbag decide where files are written or read?
- **Decision:** The service chooses every batch and file name itself, using nothing from the page or the agent. The
  agent tools only touch existing batches inside the feedback folder. Any other identifier gets the "no such batch"
  reply.
- **Rationale:** A page-supplied name or an agent-supplied identifier could otherwise point outside the feedback folder,
  for example at the agent's own instruction files (F21).
- **Evidence:** F21.
- **Rejected alternatives:**
  - Name batches from the page title or address. Rejected because those come from the page.
- **Linked technical notes:** —
- **Driven by findings:** F21
- **Dependent decisions:** —
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes; Coordinations

### D29: Page addresses are stored without query or fragment

- **Question:** How much of the page address is kept?
- **Decision:** The address without its user name, password, query string, and fragment. Values of hidden and password
  fields in the picked HTML excerpt are replaced with "[redacted]" (added during implementation planning, R1).
- **Rationale:** Query strings and fragments can carry reset tokens, sign-in codes, or session identifiers. Those would
  sit in the project indefinitely (D18) and go to the agent's model provider (F24). The path names the page well enough
  for a developer's own app.
- **Evidence:** F24.
- **Rejected alternatives:**
  - Keep the full address. Deferred (spec Deferred (YAGNI)) until the agent cannot tell pages apart without it.
- **Linked technical notes:** —
- **Driven by findings:** F24
- **Dependent decisions:** —
- **Referenced in spec:** Edge Cases and Failure Modes

### D30: Discard and Remove ask for confirmation

- **Question:** How are destructive draft actions protected?
- **Decision:** Discard asks for confirmation naming how many comments will be lost, and sits apart from Send. Remove
  asks for confirmation too.
- **Rationale:** D15 treats losing written comments as the worst outcome, yet one stray click on Discard would cause it
  (F9).
- **Evidence:** Dependency on D15; F9.
- **Rejected alternatives:**
  - An undo for Remove. Rejected because a confirmation is simpler and consistent with Discard.
- **Linked technical notes:** —
- **Driven by findings:** F9
- **Dependent decisions:** —
- **Referenced in spec:** Alternate Flows and States

### D31: The screenshot is taken at the moment of picking

- **Question:** When is the screenshot taken?
- **Decision:** When the developer clicks to pick, before the comment form appears. If capture fails, no comment is
  started and the developer is asked to pick again.
- **Rationale:** By the time the developer has typed and saved, hover states and open menus are gone, animations have
  moved, and a live reload may have changed the page (F3). Capturing at the click shows what the developer pointed at.
  Capture happens once per pick, at human pace, so the two-per-second limit is not reached in normal use (research A1).
- **Evidence:** research A1; F3.
- **Rejected alternatives:**
  - Capture at Save. Rejected because the image no longer matches what the developer pointed at.
  - Retry capture automatically. Rejected because asking the developer to pick again is simpler, and the rate limit is
    not reached at human pace (F33).
- **Linked technical notes:** T3
- **Driven by findings:** F3, F33
- **Dependent decisions:** D5
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes
