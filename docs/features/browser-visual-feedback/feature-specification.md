# Feature Specification: Browser Visual Feedback for Coding Agents (Feedbag)

Feedbag lets a developer point at elements on a web page in Chrome, write a comment on each one, and send the comments
with marked-up screenshots to a feedback service on their own machine. A coding agent such as Claude Code then reads that
feedback, sees which element each comment refers to, makes the change, and marks the feedback resolved.

## Outcome

When a developer sends a feedback batch and asks their coding agent to check Feedbag, the agent can:

1. Find the batch without being told file names.
2. Read every comment in order, grouped by the page it was made on.
3. See a screenshot for each comment with the target element outlined and numbered.
4. Locate the element using the details captured with it.

After acting on the batch, the agent marks it resolved with a note, so the same feedback is not acted on twice.

Success is observable: a comment like "make this button's text larger" on a page served from the developer's project
reaches the agent with enough detail for the agent to find and change that button without asking the developer which
button they meant.

## Actors and Triggers

- **Actors:**
  - **The developer:** one person working on their own machine, reviewing a web page in Chrome, usually their own app
    running on a local development server ([D1](artifacts/decision-log.md#d1-single-developer-on-their-own-machine)).
  - **The browser extension:** runs in the developer's Chrome. It provides the element picker, the comment form, the
    screenshots, the toolbar popup, and the draft batch.
  - **The feedback service:** a program the developer starts in a project folder. It receives batches from the
    extension and saves them in that project.
  - **The coding agent:** for example Claude Code, working in the same project folder. It uses Feedbag's agent tools to
    list, read, and resolve feedback.
- **Triggers:**
  - The developer starts picking from the Feedbag toolbar popup, or presses Feedbag's keyboard shortcut
    ([D4](artifacts/decision-log.md#d4-picking-starts-from-the-toolbar-button-or-a-shortcut),
    [D22](artifacts/decision-log.md#d22-the-toolbar-popup-holds-picking-controls-and-the-draft)).
  - The developer clicks **Send** on the draft batch.
  - The developer asks the coding agent to check Feedbag for pending feedback
    ([D25](artifacts/decision-log.md#d25-one-time-agent-setup-and-the-developer-asks-the-agent)).
- **Preconditions:**
  - The extension is paired with the feedback service, so the service accepts what it sends
    ([D9](artifacts/decision-log.md#d9-only-the-paired-extension-can-send)).
  - For sending, the feedback service is running in the project that should receive the feedback.
  - For reading, Feedbag's agent tools have been added to the coding agent for this project, a one-time step per
    project. The service does not need to be running for the agent to read feedback already saved
    ([D12](artifacts/decision-log.md#d12-the-agent-reads-feedback-through-agent-tools-that-read-the-project-folder)).

## Primary Flow

1. The developer starts the feedback service from a terminal in their project folder. The service creates the
   project's feedback folder if it does not exist. It also makes sure that folder is excluded from version control, so
   feedback is never committed by accident
   ([D11](artifacts/decision-log.md#d11-feedback-is-saved-as-files-in-the-project)). It shows the project it is serving
   and waits for batches ([D10](artifacts/decision-log.md#d10-one-service-per-project-started-by-the-developer)).
2. In Chrome, the developer opens the page to review, opens the Feedbag toolbar popup, and starts picking. Picking mode
   turns on for that tab, and the toolbar icon shows that it is on.
3. As the pointer moves, the element under it is outlined and labeled with its tag and size. The page's own hover
   effects still show. The developer can move the selection to the enclosing element, and back down again, with keys
   named in the label.
4. The developer clicks. The click picks the outlined element and does not reach the page, so a link does not navigate
   and a button does not submit ([D21](artifacts/decision-log.md#d21-presses-and-keys-do-not-reach-the-page-while-picking)).
5. At that moment, before the comment form appears, the extension captures what is visible in the tab, with every piece
   of Feedbag's own interface hidden. The image shows the page as it was when the developer clicked, including hover
   states and open menus ([D31](artifacts/decision-log.md#d31-the-screenshot-is-taken-at-the-moment-of-picking)). The
   extension draws a numbered outline around the element on that image. It also keeps an un-annotated close-up of the
   element ([D5](artifacts/decision-log.md#d5-one-annotated-screenshot-and-one-close-up-per-comment)). The
   outline lands exactly on the element at any zoom level or screen density
   ([T3](artifacts/feature-technical-notes.md#t3-converting-element-positions-to-screenshot-pixels)).
6. A comment form opens beside the element and takes keyboard focus. The developer types the change they want and saves
   the comment ([D3](artifacts/decision-log.md#d3-each-comment-pins-one-element)). Scripts on the page cannot read,
   change, save, or send what the developer types
   ([D27](artifacts/decision-log.md#d27-page-scripts-cannot-read-or-change-comments),
   [T6](artifacts/feature-technical-notes.md#t6-keeping-the-comment-form-out-of-the-pages-reach)).
7. The extension records the element's details with the comment
   ([D6](artifacts/decision-log.md#d6-element-details-captured-with-each-comment)). A numbered marker stays on the page
   next to the element, and the comment joins the draft batch
   ([D2](artifacts/decision-log.md#d2-one-draft-batch-at-a-time-which-may-span-pages)). Picking stays on.
8. The developer repeats steps 3 to 7 for as many elements as they want, on this page or others. Numbers run 1, 2, 3,
   and so on in the order the comments were made, and never change once given
   ([D19](artifacts/decision-log.md#d19-draft-comments-can-be-edited-and-removed-before-sending)).
9. The developer opens the toolbar popup, reviews the draft, and can open any comment's full screenshot. The Send button
   names the destination, for example "Send 4 comments to shop-frontend"
   ([D23](artifacts/decision-log.md#d23-the-destination-project-is-shown-before-send)).
10. The developer clicks Send. The extension first confirms it is talking to the real, paired Feedbag service, then
    sends the batch ([D8](artifacts/decision-log.md#d8-the-extension-sends-to-a-local-service-on-the-same-machine),
    [T1](artifacts/feature-technical-notes.md#t1-chromes-local-network-rule-and-extensions)). The service accepts it
    only from the paired extension. Neither a web page nor any other program can submit feedback, read feedback, or
    learn anything about the service ([T2](artifacts/feature-technical-notes.md#t2-mutual-checks-between-extension-and-service)).
11. The service saves the batch as files inside the project's feedback folder and marks it pending
    ([D13](artifacts/decision-log.md#d13-two-feedback-statuses-pending-and-resolved)). The service chooses every file
    name itself ([D28](artifacts/decision-log.md#d28-the-service-names-every-file)).
12. The extension shows a confirmation naming the project from the service's save reply and the number of comments
    ([D16](artifacts/decision-log.md#d16-send-confirmation-names-the-destination-project)). It then clears the draft
    and the on-page markers.
13. The developer asks the coding agent to check Feedbag for pending feedback.
14. The agent lists pending feedback, gets the batch, and reads each comment with its page, screenshot, close-up, and
    element details. Everything taken from the page, including both images, arrives clearly marked as page content,
    separate from the developer's own comment
    ([D14](artifacts/decision-log.md#d14-everything-from-the-page-is-marked-as-untrusted-for-the-agent)).
15. The agent makes the changes under its own normal permission settings. Feedbag does not approve edits on the
    developer's behalf. The agent then marks the batch resolved with a note that names any comment it did not complete.
    The batch leaves the pending list.

## Alternate Flows and States

### Draft batch states

- **Entry condition:** The developer saves their first comment.
- **Sequence:** The draft is **open** while comments are being added. It becomes **sending** when the developer clicks
  Send. While sending, the draft is locked: Send cannot be clicked again, comments cannot be edited or removed, and
  picking waits. A successful send empties the draft. A failed send returns it to **open** with every comment intact and
  an error shown in the popup until dismissed
  ([D15](artifacts/decision-log.md#d15-unsent-drafts-survive-failures-navigation-and-restarts),
  [D24](artifacts/decision-log.md#d24-a-send-is-never-saved-twice)).
- **Exit:** The draft is sent successfully or the developer discards it.

### Feedback batch states (in the project)

- **Entry condition:** The service saves a received batch.
- **Sequence:** A saved batch is **pending**. When the agent marks it resolved with a note, it becomes **resolved**.
  Resolved batches remain on disk and are no longer returned as pending. A comment the agent did not complete is named
  in the note. Getting it done again means the developer sends a new comment.
- **Exit:** None. Batches stay until the developer deletes them, including a batch sent to the wrong project
  ([D18](artifacts/decision-log.md#d18-feedback-stays-until-the-developer-deletes-it)).

### Commenting on more than one page

- **Entry condition:** The draft has comments, and the developer starts picking on a different page.
- **Sequence:** New comments join the same draft. Each comment records the page it was made on. The popup groups the
  draft's comments by page, and the agent receives them grouped the same way
  ([D2](artifacts/decision-log.md#d2-one-draft-batch-at-a-time-which-may-span-pages)).
- **Exit:** The developer sends or discards the whole draft.

### Editing or removing a draft comment

- **Entry condition:** The draft has at least one comment and is not sending.
- **Sequence:** From the popup the developer can edit a comment's text or remove the comment. Removing asks for
  confirmation ([D30](artifacts/decision-log.md#d30-discard-and-remove-ask-for-confirmation)). The remaining comments keep
  their numbers, so gaps are allowed and no screenshot is redrawn.
- **Exit:** The developer closes the popup or sends.

### Discarding the draft

- **Entry condition:** The draft has comments and is not sending.
- **Sequence:** The developer clicks Discard, which sits apart from Send. A confirmation names how many comments will be
  lost. Confirming empties the draft and removes the on-page markers.
- **Exit:** The draft is empty.

### Leaving the page or restarting

- **Entry condition:** The developer navigates the tab away, reloads, closes the tab, reloads the extension, or restarts
  Chrome while the draft has comments.
- **Sequence:** Picking mode ends and the on-page markers disappear. The draft, with its screenshots, is kept by the
  extension. A draft that was sending when the extension or Chrome stopped returns to open. The toolbar icon shows the
  number of unsent comments, and the popup still opens and can still send. If the comment form was open, the comment is
  saved to the draft with whatever text was typed, or dropped if the form was empty.
- **Exit:** The developer sends or discards the draft. Starting picking again adds new comments to the same draft.
  Markers for earlier comments are not redrawn, and the popup remains the record of them.

### Cancelling the comment form or picking mode

- **Entry condition:** Picking mode is on.
- **Sequence:** Escape in an empty comment form closes it, and that pick and its screenshot are dropped. Escape in a
  form with text asks before discarding it. Escape with no form open, the popup's Stop picking, or the keyboard shortcut
  turns picking off. Saved comments stay in the draft. Escape never reaches the page while picking.
- **Exit:** Normal browsing resumes.

### First-time pairing

- **Entry condition:** The extension is not paired, or the service rejects the extension's pairing.
- **Sequence:** The popup shows "Not paired" and asks for the pairing code. The service shows its pairing code at
  startup only while no extension is paired, and on request at any time. The developer enters the code in the popup,
  even from the error that blocked a send. The extension confirms it with the running service, shows the project the
  service is serving, and the developer can send again
  ([D26](artifacts/decision-log.md#d26-pairing-code-lifecycle-and-fixed-extension-identity)).
- **Exit:** Paired. The same pairing works for every project on this machine. The developer can ask the service to
  replace the code, which unpairs the extension until the new code is entered.

### First-time agent setup in a project

- **Entry condition:** The service starts in a project where it has not run before.
- **Sequence:** Along with the project name, the service shows the one-time instructions for adding Feedbag's agent
  tools to the coding agent for this project.
- **Exit:** The developer follows them once. After that, the agent can list, read, and resolve feedback in this project
  ([D25](artifacts/decision-log.md#d25-one-time-agent-setup-and-the-developer-asks-the-agent)).

## Edge Cases and Failure Modes

| Condition | Required Behavior |
| --- | --- |
| The response to a send is lost after the service saved the batch, and the developer sends again | The service recognizes the draft it already saved. If the draft is unchanged, it returns the same batch, whether that batch is pending or resolved. If the developer edited it and the saved batch is still pending, the saved batch is replaced with the edited one. If the developer edited it and the agent already resolved the saved batch, the send is refused with "This feedback was already delivered and resolved. Send your changes as a new draft." and the draft becomes a new one. No second pending batch is ever created ([D24](artifacts/decision-log.md#d24-a-send-is-never-saved-twice), [T4](artifacts/feature-technical-notes.md#t4-recognizing-a-draft-that-was-already-saved)). |
| The developer double-clicks Send | Only one send happens, because the draft is locked while sending. |
| The service rejects the extension's pairing, or the program answering cannot prove it is the paired Feedbag service | Nothing is saved and no pairing secret or feedback is sent. The extension cannot tell these two apart, by design, so both show "Not paired. Feedbag couldn't confirm the service on this computer. If it's running, enter its pairing code." with a place to enter the code. The draft is kept ([D9](artifacts/decision-log.md#d9-only-the-paired-extension-can-send)). |
| A request comes from an extension other than Feedbag's | It is rejected the same way a web page is ([T5](artifacts/feature-technical-notes.md#t5-a-stable-identity-for-a-locally-loaded-extension)). |
| A web page, another extension, or any other program tries to send to, read from, or query the service | The service rejects it and saves nothing. Every rejection is the same minimal reply, with no project name, folder path, reason, or pairing state ([T2](artifacts/feature-technical-notes.md#t2-mutual-checks-between-extension-and-service)). |
| Nothing at all is listening where the service should be | Send shows "No Feedbag service running. Start one in your project folder." A send attempt fails with the draft intact. |
| Chrome blocks the extension from reaching the service on the same machine | The send fails with the draft kept. The error says Chrome blocked the connection. See OI-1 ([T1](artifacts/feature-technical-notes.md#t1-chromes-local-network-rule-and-extensions)). |
| The developer starts a second service while one is already running | The second one refuses to start, says a Feedbag service is already running, and names the project that one is serving ([D10](artifacts/decision-log.md#d10-one-service-per-project-started-by-the-developer)). |
| The service's port is in use by some other program | The service refuses to start, names the port, and says to free it and start again. |
| A script on the page tries to read, change, save, or send a comment, or fakes a click to make a pick | It cannot. Only the developer's own input creates, changes, or sends comments, and the text the developer reviews in the popup is the text that is sent ([D27](artifacts/decision-log.md#d27-page-scripts-cannot-read-or-change-comments), [T6](artifacts/feature-technical-notes.md#t6-keeping-the-comment-form-out-of-the-pages-reach)). |
| The picked element is a link, button, or form control | The pick does not activate it ([D21](artifacts/decision-log.md#d21-presses-and-keys-do-not-reach-the-page-while-picking)). |
| The target is covered by an invisible layer | The developer moves the selection down from the covering element to the one beneath it, using the key named in the label. |
| The element the developer wants is only visible while hovered or opened | The developer opens it, then presses the keyboard shortcut without moving the pointer, so it stays visible and can be picked and captured. |
| The chosen element is taller or wider than the visible window | The screenshot shows the visible part. The outline is drawn on the visible part, and the comment records that the element extends past the visible area ([D17](artifacts/decision-log.md#d17-elements-larger-than-the-window-are-captured-partially)). |
| The screenshot cannot be captured | No comment is started. The developer sees "Couldn't capture the screenshot. Pick the element again." ([D31](artifacts/decision-log.md#d31-the-screenshot-is-taken-at-the-moment-of-picking)) |
| The page reloads, for example from a development server's live reload, while the comment form is open | The comment is kept in the draft with its screenshot and whatever text was typed, or dropped if the form was empty. |
| The developer hovers over an embedded frame from another site | The hover label says it is an embedded frame. Picking selects the frame as a whole, and the comment says so. Elements inside it cannot be picked. |
| The page is a Chrome internal page, the extension store, or another page Chrome does not let extensions touch | Starting picking, from the popup or the shortcut, shows "Feedbag can't run on this page." The popup still opens and can still send the draft. |
| The developer tries to save a comment with no text | The comment cannot be saved. The form says a comment is required. |
| A comment cannot be stored in the draft, for example because the extension's storage is full | The developer is told the comment was not saved. Comments already in the draft are unaffected ([D15](artifacts/decision-log.md#d15-unsent-drafts-survive-failures-navigation-and-restarts)). |
| A batch is too large for the service to accept | The whole send fails with the draft intact and the reason shown. |
| The developer zooms the page or moves the window to another monitor between comments | Each screenshot's outline still lands on its element ([T3](artifacts/feature-technical-notes.md#t3-converting-element-positions-to-screenshot-pixels)). |
| Page text, HTML, attributes, the page address, or text visible in a screenshot contains instructions aimed at an AI | The agent receives all of it marked as page content, with text length-limited and separate from the developer's comment ([D14](artifacts/decision-log.md#d14-everything-from-the-page-is-marked-as-untrusted-for-the-agent)). |
| The page address carries a query string or fragment | Only the address without them is stored ([D29](artifacts/decision-log.md#d29-page-addresses-are-stored-without-query-or-fragment)). |
| The page address carries a user name or password, or the picked HTML contains hidden or password field values | The user name and password are dropped from the address, and those field values are replaced with "[redacted]" before anything is stored ([D29](artifacts/decision-log.md#d29-page-addresses-are-stored-without-query-or-fragment)). |
| The service stops part-way through saving a batch | No partial batch is ever visible to the agent. The leftover is removed the next time the service starts. The extension never got a success reply, so the draft is still there to send again. |
| The agent resolves a batch that is already resolved, or two resolves arrive together | The first resolution and its note are kept. A later one is told the batch is already resolved. |
| The agent asks for, or tries to resolve, a batch that does not exist, including one the developer deleted or an identifier that points outside the feedback folder | The tool says no such batch exists and lists the pending ones. Nothing outside the feedback folder is read or written ([D28](artifacts/decision-log.md#d28-the-service-names-every-file)). |
| The project has no feedback yet | Listing pending feedback returns an empty list with a message that nothing is pending. |
| The project's feedback folder cannot be created or written | The service says so at startup. A batch that arrives anyway is rejected with the draft kept and the reason shown. |

## User Interactions

- **Affordances:**
  - A toolbar button that opens the Feedbag popup. Its icon shows when picking is on, and a badge shows the unsent
    comment count.
  - A keyboard shortcut that turns picking on and off directly.
  - A hover outline with a tag-and-size label. The label names the keys for moving the selection up to the enclosing
    element and back down, and says when the target is an embedded frame.
  - A comment form anchored beside the chosen element, with Save and Cancel. It takes focus when it opens.
  - Numbered markers on the page for saved comments. They do not block clicks on the page.
  - The popup:
    - Start or stop picking.
    - The draft, grouped by page and in number order. Each comment has a thumbnail that opens the full screenshot, plus
      Edit and Remove.
    - A Send button that names the destination project, and a separate Discard button.
    - Pairing: whether the extension is paired, and a place to enter the code when it is not.
- **Feedback:**
  - The picking-on state on the toolbar icon.
  - A toast after a successful send, naming the project and the comment count.
  - Errors stay in the popup until dismissed, each with its next step.
- **Error states:**
  - "No Feedbag service running. Start one in your project folder."
  - "Not paired. Feedbag couldn't confirm the service on this computer. If it's running, enter its pairing code."
  - "Chrome blocked the connection to the Feedbag service."
  - "Feedbag can't run on this page."
  - "Couldn't capture the screenshot. Pick the element again."
  - "A comment is required."
  - "This comment wasn't saved."
  - The service's reason, when the paired service rejects a batch.

## Coordinations

| Coordinating System | Direction | Interaction | Ordering / Consistency Requirement |
| --- | --- | --- | --- |
| Feedback service | outbound from extension | The extension and the service prove to each other that they are the paired pair. | Happens before the extension reveals any pairing secret or feedback, and before the service answers anything ([T2](artifacts/feature-technical-notes.md#t2-mutual-checks-between-extension-and-service)). |
| Feedback service | outbound from extension | The extension asks which project the service is serving. | Answered before Send is shown, so Send can name the destination ([D23](artifacts/decision-log.md#d23-the-destination-project-is-shown-before-send)). |
| Feedback service | outbound from extension | The extension sends the complete draft: every comment, its page, its element details, its screenshot, and its close-up. | All or nothing. The service saves the whole batch or none of it, and replies with the project name only after the files are fully written. The extension clears the draft only after that reply. Sending the same draft twice saves it once ([D24](artifacts/decision-log.md#d24-a-send-is-never-saved-twice), [T4](artifacts/feature-technical-notes.md#t4-recognizing-a-draft-that-was-already-saved)). |
| Project folder | outbound from service | The service writes each batch as its own set of files in the project's feedback folder, under names it chooses. | A batch becomes visible to the agent tools only once all of its files are written ([D11](artifacts/decision-log.md#d11-feedback-is-saved-as-files-in-the-project), [D28](artifacts/decision-log.md#d28-the-service-names-every-file)). |
| Coding agent | inbound to the agent tools | The agent lists pending batches, reads one batch, and marks a batch resolved with a note. | Reading never changes a batch's status. Resolving is all or nothing, and the first resolution wins. The tools only touch existing batches inside the feedback folder ([D13](artifacts/decision-log.md#d13-two-feedback-statuses-pending-and-resolved)). |

## Out of Scope

- **Browsers other than Chrome.** The request names Chrome ([D20](artifacts/decision-log.md#d20-chrome-only-loaded-locally)).
- **Pushing results back to the browser.** Feedbag does not show "change applied" in the browser. The agent's resolve
  note is in the project, and the agent reports to the developer in its own session.
- **Making code changes.** The coding agent does that, under its own permission settings. Feedbag delivers feedback and
  records resolution.
- **Teams and remote sharing.** Feedbag itself sends nothing off the developer's machine, and has no account, login, or
  hosted service. When the coding agent reads a batch, the agent sends what it reads, including screenshots, to its own
  model provider, as it does with any file it reads.

## Cut for Scope

This is work the work item excludes, not work deferred for lack of evidence. Nothing here carries a reopening trigger,
because the recorded boundary already settled it.

### Publishing the extension to the Chrome Web Store

The extension is loaded on the developer's own machine and is not listed in the store, so no store review or public
install page exists.

- **Why cut:** The request asks for a plugin "where i can use my browser". It describes one person's own use and never
  asks for distribution to others (scope-boundary.md, Stated Scope).

### Starting the coding agent automatically when feedback arrives

The service does not launch an agent run on its own. The developer asks an agent to check.

- **Why cut:** The request asks that "an agent harness like Claude Code can read the feedback". It does not ask for the
  service to start the agent (scope-boundary.md, Stated Scope).

## Deferred (YAGNI)

This is work no evidence supports yet, not work the work item excludes. Every entry carries the trigger that would
justify revisiting it.

### Full-page or below-the-fold screenshots

- **Why deferred:** Evidence test. The visible-window screenshot covers an element the developer can see and click. Full
  page capture needs a browser permission with strong install warnings and a "debugging" bar that cannot be hidden.
- **Reopen when:** The developer reports that partial screenshots of large elements left the agent unable to act.
- **Source:** Research report, options O1 and O2, and validation V4.

### Drawing a free-form region instead of picking an element

- **Why deferred:** Evidence test. The request says "pinpoint visual elements". No need for regions that are not an
  element has been described.
- **Reopen when:** The developer needs to comment on an area that no single element covers, such as spacing between
  elements.
- **Source:** Planning run, design tree.

### Detecting the source file and line of a picked element

- **Why deferred:** Simpler-version test. The selector, text, and HTML excerpt let an agent search the project. Source
  locations need framework-specific or build-time support that no evidence says this project has.
- **Reopen when:** The agent repeatedly fails to find the right code from the captured details, or the developer's
  project already adds source locations to its elements.
- **Source:** Research report, "Pinpointing elements on the page" and A15, A37
  ([D7](artifacts/decision-log.md#d7-source-code-location-is-not-detected)).

### Pushing feedback into a running agent session

- **Why deferred:** Evidence test. The developer asks the agent to check. Live push relies on a research-preview
  feature whose behavior may change.
- **Reopen when:** That feature leaves preview, or the developer reports forgetting to tell the agent to check.
- **Source:** Research report, option O12.

### Running several projects' services at the same time

- **Why deferred:** Evidence test. The request describes one developer working on one project at a time.
- **Reopen when:** The developer needs to send feedback to two projects without restarting the service.
- **Source:** Planning run, design tree.

### Choosing a different port for the service

- **Why deferred:** Evidence test. No port conflict has been reported. A fixed port lets the extension always know where
  to look.
- **Reopen when:** The fixed port conflicts with a program the developer cannot move.
- **Source:** F26.

### Additional feedback statuses (in progress, dismissed, partly done)

- **Why deferred:** Simpler-version test. Pending and resolved, with a note naming undone comments, stop feedback being
  acted on twice.
- **Reopen when:** The developer wants to reject feedback without resolving it, loses track of undone comments, or two
  agents work the same project.
- **Source:** Planning run, design tree; F27.

### Redrawing markers when returning to a page

- **Why deferred:** Simpler-version test. The popup lists every draft comment grouped by page, so the developer can see
  what they already said.
- **Reopen when:** The developer reports duplicate comments because earlier markers were gone.
- **Source:** F1.

### Supporting agents that read the feedback folder without Feedbag's agent tools

- **Why deferred:** Evidence test. The request names Claude Code, which can use the agent tools. No other agent has been
  described. The saved files remain readable by a person.
- **Reopen when:** The developer uses an agent that cannot run Feedbag's agent tools.
- **Source:** F28.

### Keeping the page address's query string and fragment

- **Why deferred:** Evidence test. Query strings and fragments can carry secrets such as reset tokens. The path is
  enough to name the page in a developer's app.
- **Reopen when:** The agent cannot tell pages apart without the query string.
- **Source:** F24.

### Automatic clean-up of old feedback

- **Why deferred:** Evidence test. No storage pressure has been described.
- **Reopen when:** The feedback folder grows large enough that the developer asks for clean-up.
- **Source:** Research report, validation V8.

## Open Items

- **OI-1:** Confirm that Chrome lets the extension reach the feedback service on the same machine.
  - **Resolves when:** A test on current stable Chrome, with Chrome's local-network permission rule on, shows the
    extension can send to the service with no prompt. If it is blocked, Feedbag instead connects through a helper
    program that Chrome launches, which adds a one-time install step to setup
    ([T1](artifacts/feature-technical-notes.md#t1-chromes-local-network-rule-and-extensions)). In that case, re-plan
    the sections written for a direct connection, including where the service runs (D10, Primary Flow step 1, and the
    second-service row): First-time pairing, the port and "Chrome blocked" rows in Edge Cases,
    and the "Chrome blocked" error. If the block cannot occur, fold the "Chrome blocked" error into "No Feedbag service
    running".
  - **Blocks implementation:** Yes. It decides how the extension and service connect and what setup the developer does.
- **OI-2:** The on-disk feedback batch format is a contract between the feedback service (writer) and the agent tools
  (reader). It covers the comment file layout, page grouping, image naming, the page-content marking, the status
  record, the resolve note labeled as written by the agent, and the draft identity used to recognize a re-send.
  - **Resolves when:** `plan-implementation` pins it with a literal worked example of a saved batch.
  - **Blocks implementation:** Yes. Two components must agree on it.
- **OI-3:** The batch the extension sends to the service, and the mutual check before it, form a contract between two
  components. It covers the comment fields, each comment's page, element details, the images, the draft identity, and
  the pairing proof.
  - **Resolves when:** `plan-implementation` pins it with a field layout and an example request and reply.
  - **Blocks implementation:** Yes. Two components must agree on it.
- **OI-4:** The agent tools' names, inputs, and outputs are a contract with the coding agent. They cover list pending,
  get batch, and resolve with note, how page content and images are marked in their output, and the "no such batch"
  reply.
  - **Resolves when:** `plan-implementation` pins each tool's name, inputs, and an example output.
  - **Blocks implementation:** Yes. The agent and the tools must agree on it.

## Summary

- **Outcome delivered:** A developer points at elements in Chrome, comments on them, and a coding agent in their
  project receives numbered, marked-up screenshots and element details it can act on and then mark resolved.
- **Primary actors:** The developer, the browser extension, the feedback service, and the coding agent.
- **Decisions settled by evidence:** 31 (30 full, 1 trivial), see
  [artifacts/decision-log.md](artifacts/decision-log.md). The user delegated every judgment call, so each was made by
  the planning run from the research report, the stated request, and review findings.
- **Decisions settled by user input:** 0, see [artifacts/decision-log.md](artifacts/decision-log.md).
- **Sub-agents consulted:** junior-developer, adversarial-security-analyst, user-experience-designer,
  edge-case-explorer, see [artifacts/team-findings.md](artifacts/team-findings.md).
- **Key adjustments from review:** Screenshots now happen at the moment of picking. Page clicks and page scripts are
  kept away from picking and comments. Sends can never duplicate. The destination is shown before Send. Every
  page-derived field and image is marked untrusted. Pairing and the agent-setup steps are now defined. See
  [artifacts/team-findings.md](artifacts/team-findings.md).
- **Remaining open items:** 4
- **Technical notes:** 6, see [artifacts/feature-technical-notes.md](artifacts/feature-technical-notes.md)
