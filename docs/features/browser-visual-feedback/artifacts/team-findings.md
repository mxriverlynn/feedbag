# Team Findings: Browser Visual Feedback for Coding Agents (Feedbag)

Findings raised by the review team for [../feature-specification.md](../feature-specification.md), and how each was
resolved. Decisions live in [decision-log.md](decision-log.md), and mechanics live in
[feature-technical-notes.md](feature-technical-notes.md).

Reviewers: junior-developer (JD), adversarial-security-analyst (SEC), user-experience-designer (UX), edge-case-explorer
(EC). The user delegated every decision ("for this, making all the decisions for me"), so every finding was resolved
by the planning run from evidence and judgment, and none was escalated.

## Major findings

### F1: Draft scope across pages was contradictory

- **Agent:** edge-case-explorer, user-experience-designer, junior-developer
- **Reviewer identifiers:** EC-3, UX-7, JD-4
- **Finding:** D2 said a batch is for one page, but the navigation flow let comments from other pages join the same draft. The tab rule, numbering, and markers on return were undefined.
- **Resolution:** One draft at a time that may span pages. Each comment records its page, the popup and agent output group by page, numbers continue, and markers are not redrawn (deferred).
- **Resolved by:** evidence
- **Affected decisions:** D2
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Alternate Flows and States; Deferred (YAGNI)

### F2: Renumbering conflicted with numbers drawn into screenshots

- **Agent:** edge-case-explorer, user-experience-designer, junior-developer
- **Reviewer identifiers:** EC-4, UX-15, JD-10
- **Finding:** Removing a comment promised to renumber and redraw screenshots, but no clean copy was kept (D5), so images and the list would disagree. Also a YAGNI candidate: fixed numbers with gaps meet the same need.
- **Resolution:** Simpler version adopted. Numbers never change, gaps allowed, nothing redrawn.
- **Resolved by:** evidence
- **Affected decisions:** D19, D5
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Alternate Flows and States

### F3: Screenshot taken at Save no longer matched what the developer pointed at

- **Agent:** user-experience-designer, edge-case-explorer
- **Reviewer identifiers:** UX-5, UX-2, UX-10, EC-5
- **Finding:** Capture at Save loses hover states and open menus, and the page can change or reload while the developer types. Capture failure had no end state, and typed text was lost on reload.
- **Unverified:** Edge-case-explorer could not inspect the research report or T3; Chrome capture timing was taken from D4's summary. Not treated as build-blocking.
- **Resolution:** Capture at the moment of picking, before the form appears. Capture failure means no comment is started and the developer picks again. On reload, an open form's text is saved to the draft. Hover-only elements are reached by pressing the shortcut without moving the pointer.
- **Resolved by:** evidence
- **Affected decisions:** D31, D15
- **Affected tech-notes:** T3
- **Changed in spec:** Primary Flow; Alternate Flows and States; Edge Cases and Failure Modes

### F4: Page received the picking click

- **Agent:** user-experience-designer
- **Reviewer identifiers:** UX-1
- **Finding:** The spec never said whether the page also receives the pick click, so picking a link would navigate away and end picking.
- **Resolution:** Clicks, Escape, and typing go to Feedbag only while picking. Hover still reaches the page.
- **Resolved by:** evidence
- **Affected decisions:** D21
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Edge Cases and Failure Modes

### F5: Move-to-parent had no trigger or way back

- **Agent:** user-experience-designer
- **Reviewer identifiers:** UX-3
- **Finding:** The control was named with no trigger, no reverse step, and no rule for the click, and elements under invisible layers were unreachable.
- **Resolution:** Keys named in the hover label move up and back down. The selection holds until the pointer leaves it, and a click picks what is outlined. Edge row for invisible layers added.
- **Resolved by:** evidence
- **Affected decisions:** D21, D3
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Edge Cases and Failure Modes; User Interactions

### F6: Escape had two meanings

- **Agent:** user-experience-designer
- **Reviewer identifiers:** UX-4
- **Finding:** Escape could lose typed text, leave picking, and close the page's own modal in one key press.
- **Resolution:** Escape in an empty form closes it. With text, it asks first. Escape with no form leaves picking. Escape never reaches the page. The form takes focus.
- **Resolved by:** evidence
- **Affected decisions:** D21
- **Affected tech-notes:** —
- **Changed in spec:** Alternate Flows and States

### F7: Draft panel had no way in

- **Agent:** user-experience-designer
- **Reviewer identifiers:** UX-6
- **Finding:** The toolbar button toggled picking, so nothing opened the draft panel, especially after navigation or on restricted pages.
- **Resolution:** The toolbar button opens a popup holding picking controls, the draft, Send, Discard, and pairing. The shortcut toggles picking directly.
- **Resolved by:** evidence
- **Affected decisions:** D22, D4
- **Affected tech-notes:** —
- **Changed in spec:** Actors and Triggers; Primary Flow; User Interactions

### F8: Destination shown only after the batch was saved

- **Agent:** user-experience-designer, junior-developer, edge-case-explorer
- **Reviewer identifiers:** UX-8, JD-6, EC-8
- **Finding:** The toast named the project only after delivery, and the name could come from an earlier check instead of the save itself.
- **Resolution:** Send names the destination before clicking. The toast uses the project from the save reply. A wrong send is undone by deleting the batch.
- **Resolved by:** evidence
- **Affected decisions:** D23, D16, D18
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Coordinations; Alternate Flows and States

### F9: Discard and Remove were unprotected

- **Agent:** user-experience-designer, junior-developer
- **Reviewer identifiers:** UX-9, JD-14
- **Finding:** One stray click on Discard, next to Send, would lose every comment.
- **Resolution:** Both ask for confirmation. Discard names the count and sits apart from Send.
- **Resolved by:** evidence
- **Affected decisions:** D30
- **Affected tech-notes:** —
- **Changed in spec:** Alternate Flows and States; User Interactions

### F10: Retried send created a duplicate batch

- **Agent:** edge-case-explorer
- **Reviewer identifiers:** EC-1
- **Finding:** A send that times out after the service saved it returns the draft to open, and the retry saves it again. Double-clicking had the same effect.
- **Resolution:** The draft is locked while sending, and the service recognizes a draft it already saved.
- **Resolved by:** evidence
- **Affected decisions:** D24
- **Affected tech-notes:** T4
- **Changed in spec:** Alternate Flows and States; Edge Cases and Failure Modes; Coordinations

### F11: Comments added during a send were cleared unsent

- **Agent:** edge-case-explorer
- **Reviewer identifiers:** EC-2
- **Finding:** Comments saved or edited while sending were cleared by the success reply.
- **Resolution:** The draft is locked while sending, so picking waits and editing is disabled.
- **Resolved by:** evidence
- **Affected decisions:** D24
- **Affected tech-notes:** —
- **Changed in spec:** Alternate Flows and States

### F12: Large drafts and storage failures had no outcome

- **Agent:** edge-case-explorer
- **Reviewer identifiers:** EC-6
- **Finding:** A comment could fail to store after appearing saved, and an oversized send had no defined result.
- **Unverified:** Could not inspect browser storage limits or service request-size behavior, because no code exists. Not treated as build-blocking.
- **Resolution:** A comment that cannot be stored is reported as not saved. An oversized send fails whole with the draft intact. No fixed maximum was invented (simpler version).
- **Resolved by:** evidence
- **Affected decisions:** D15
- **Affected tech-notes:** —
- **Changed in spec:** Edge Cases and Failure Modes; User Interactions

### F13: Extension reload and browser restart were unstated

- **Agent:** edge-case-explorer
- **Reviewer identifiers:** EC-7
- **Finding:** A locally loaded extension is reloaded routinely, and a draft could be stuck in sending.
- **Unverified:** Could not inspect Chrome's extension lifecycle documentation. Not treated as build-blocking.
- **Resolution:** The draft survives extension reload and Chrome restart. A draft caught sending returns to open, and F10 prevents duplicates.
- **Resolved by:** evidence
- **Affected decisions:** D15, D24
- **Affected tech-notes:** —
- **Changed in spec:** Alternate Flows and States

### F14: Resolve atomicity and partial batches

- **Agent:** edge-case-explorer
- **Reviewer identifiers:** EC-9
- **Finding:** Resolve was not all-or-nothing, a crash could leave an orphaned partial batch, and resolving a deleted batch was unspecified.
- **Resolution:** Resolve is all or nothing and the first wins. Partial batches are removed at the next start. Resolving a missing batch gets 'no such batch'.
- **Resolved by:** evidence
- **Affected decisions:** D13, D11
- **Affected tech-notes:** —
- **Changed in spec:** Edge Cases and Failure Modes; Coordinations

### F15: Agent tool setup had no flow

- **Agent:** junior-developer
- **Reviewer identifiers:** JD-1
- **Finding:** The Outcome depends on the agent tools being configured, but no flow or owner covered it.
- **Resolution:** The service shows one-time setup instructions the first time it runs in a project.
- **Resolved by:** evidence
- **Affected decisions:** D25
- **Affected tech-notes:** —
- **Changed in spec:** Actors and Triggers; Alternate Flows and States

### F16: Nobody told the agent to check, and edit approval was unrecorded

- **Agent:** junior-developer, adversarial-security-analyst
- **Reviewer identifiers:** JD-2, SEC-9
- **Finding:** 'The agent on its own' had no support, the handoff step was missing, and research V8's human-approval mitigation was dropped.
- **Unverified:** Junior-developer could not inspect how Claude Code decides to call tools unprompted, because no agent configuration exists. Not treated as build-blocking.
- **Resolution:** The developer asks the agent to check (new Primary Flow step). The agent edits under its own permission settings, and Feedbag approves nothing.
- **Resolved by:** evidence
- **Affected decisions:** D25
- **Affected tech-notes:** —
- **Changed in spec:** Actors and Triggers; Primary Flow; Out of Scope

### F17: First send would be rejected and version-control exclusion was missing from the spec

- **Agent:** junior-developer
- **Reviewer identifiers:** JD-3, JD-13
- **Finding:** The 'folder is missing' row rejected the first batch in a new project, and the commit-exclusion promise lived only in D11.
- **Resolution:** The service creates the folder at startup and excludes it from version control, stated in Primary Flow step 1. The row now covers 'cannot be created or written'.
- **Resolved by:** evidence
- **Affected decisions:** D11
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Edge Cases and Failure Modes

### F18: Pairing code lifecycle and extension identity were undefined

- **Agent:** junior-developer, adversarial-security-analyst
- **Reviewer identifiers:** JD-5, SEC-4, SEC-6
- **Finding:** The code was printed at every start with no rotation or storage rule, and nothing said how the service learns the extension's identity or keeps it stable across reloads.
- **Unverified:** Could not inspect how Chrome assigns IDs to locally loaded extensions; the research does not cover it. Not treated as build-blocking.
- **Resolution:** The code is created once, kept in the developer's own settings, shown only while unpaired or on request, and replaceable. It never appears in project files or replies. The extension's identity is fixed by the extension itself.
- **Resolved by:** evidence
- **Affected decisions:** D26, D9
- **Affected tech-notes:** T5
- **Changed in spec:** Alternate Flows and States; Edge Cases and Failure Modes

### F19: Page scripts could drive the extension

- **Agent:** adversarial-security-analyst
- **Reviewer identifiers:** SEC-1
- **Finding:** Nothing stopped a page script from reading, rewriting, saving, or sending a comment, which the agent trusts as the developer's instruction.
- **Resolution:** Page scripts cannot read or change comments or fake picks. Send lives only in the popup.
- **Resolved by:** evidence
- **Affected decisions:** D27
- **Affected tech-notes:** T6
- **Changed in spec:** Primary Flow; Edge Cases and Failure Modes

### F20: The untrusted marking covered only text and HTML

- **Agent:** adversarial-security-analyst
- **Reviewer identifiers:** SEC-2
- **Finding:** Selectors, attributes, the page address, and text inside screenshots were unmarked, the saved files carried no marking, and the resolve note was unlabeled.
- **Resolution:** Every page-derived field and both images are marked, in tool output and on disk. The resolve note is labeled as written by the agent.
- **Resolved by:** evidence
- **Affected decisions:** D14
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Edge Cases and Failure Modes; Open Items

### F21: Writes and reads were not confined to the feedback folder

- **Agent:** adversarial-security-analyst
- **Reviewer identifiers:** SEC-3
- **Finding:** Page-derived names or agent-supplied identifiers could point outside the folder.
- **Resolution:** The service names every file. The tools only touch existing batches in the folder.
- **Resolved by:** evidence
- **Affected decisions:** D28
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Edge Cases and Failure Modes; Coordinations

### F22: The extension did not check the service

- **Agent:** adversarial-security-analyst
- **Reviewer identifiers:** SEC-5
- **Finding:** Any program on the port would receive the pairing secret and screenshots.
- **Unverified:** Could not inspect the final extension-to-service channel, because OI-1 is unresolved. Not treated as build-blocking.
- **Resolution:** Mutual proof before anything is revealed.
- **Resolved by:** evidence
- **Affected decisions:** D9
- **Affected tech-notes:** T2
- **Changed in spec:** Primary Flow; Edge Cases and Failure Modes; Coordinations

### F23: Unauthenticated callers could learn about the service

- **Agent:** adversarial-security-analyst
- **Reviewer identifiers:** SEC-7
- **Finding:** Rejections could reveal the project name, path, or pairing state, and the project query was not said to pass the checks.
- **Resolution:** Every call passes all checks first, and every rejection is the same minimal reply.
- **Resolved by:** evidence
- **Affected decisions:** D9
- **Affected tech-notes:** T2
- **Changed in spec:** Edge Cases and Failure Modes

### F24: Where captured data ends up was understated

- **Agent:** adversarial-security-analyst
- **Reviewer identifiers:** SEC-8
- **Finding:** 'Never leaves the machine' was false once the agent reads a batch, page addresses can hold secrets, and the developer could not view full images before sending.
- **Resolution:** Out of Scope wording fixed. Query string and fragment are dropped (keeping them deferred). The popup opens full screenshots. Draft retention stated as 'until sent or discarded'.
- **Resolved by:** evidence
- **Affected decisions:** D29, D15
- **Affected tech-notes:** —
- **Changed in spec:** Out of Scope; Edge Cases and Failure Modes; Primary Flow; Deferred (YAGNI)

### F25: Sections depending on OI-1 were not marked, and OI-1 named mechanics

- **Agent:** junior-developer, user-experience-designer, edge-case-explorer
- **Reviewer identifiers:** JD-8, UX-17, EC mechanics note
- **Finding:** If OI-1 goes the other way, several sections become wrong. OI-1 named a specific messaging mechanism.
- **Resolution:** OI-1 now lists the sections to re-plan, and describes the fallback by its effect on setup.
- **Resolved by:** evidence
- **Affected decisions:** —
- **Affected tech-notes:** T1
- **Changed in spec:** Open Items

### F26: A taken port had no next step

- **Agent:** junior-developer
- **Reviewer identifiers:** JD-9
- **Finding:** The developer was told the port is taken but not what to do.
- **Resolution:** The message says to free the port and start again. A configurable port is deferred.
- **Resolved by:** evidence
- **Affected decisions:** D10
- **Affected tech-notes:** —
- **Changed in spec:** Edge Cases and Failure Modes; Deferred (YAGNI)

### F27: A partly finished batch dropped off the list

- **Agent:** junior-developer
- **Reviewer identifiers:** JD-7
- **Finding:** Resolving hid undone comments, and not resolving caused redone work.
- **Resolution:** The resolve note names undone comments, and the developer re-sends them. Extra statuses stay deferred.
- **Resolved by:** evidence
- **Affected decisions:** D13
- **Affected tech-notes:** —
- **Changed in spec:** Primary Flow; Alternate Flows and States; Deferred (YAGNI)

### F28: Reading without agent tools was a YAGNI candidate

- **Agent:** junior-developer, adversarial-security-analyst
- **Reviewer identifiers:** JD-11, SEC YAGNI-1
- **Finding:** Only Claude Code is named, the flow added a third reader to the file contract, and it bypassed the untrusted marking.
- **Resolution:** Moved to Deferred (YAGNI). OI-2 no longer lists direct readers.
- **Resolved by:** evidence
- **Affected decisions:** D12
- **Affected tech-notes:** —
- **Changed in spec:** Alternate Flows and States; Deferred (YAGNI); Open Items

## Minor edits

- F29: The separate 'Chrome blocked' error exists only while OI-1 is open; OI-1 now says to fold it into 'No Feedbag service running' if the block cannot occur (YAGNI candidate) — edge-case-explorer — Open Items
- F30: Picking stays on after Save, and the toolbar icon shows the picking-on state separately from the count — user-experience-designer (UX-11) — Primary Flow; User Interactions
- F31: Hover label flags embedded frames before the click, and the shortcut shows 'can't run on this page' on restricted pages — user-experience-designer (UX-13) — Edge Cases and Failure Modes; User Interactions
- F32: All Feedbag UI, including earlier markers, is hidden during capture, and markers do not block page clicks — user-experience-designer (UX-14) — Primary Flow; User Interactions
- F33: The rate-limit retry row was a mechanics leak and a YAGNI candidate; replaced by a 'capture failed, pick again' row — user-experience-designer (UX-17), junior-developer (JD-12) — Edge Cases and Failure Modes
- F34: Errors stay in the popup with a next step, and pairing can be entered from the error that blocked a send. Unverified: the final 'Chrome blocked' wording waits on OI-1 — user-experience-designer (UX-12) — User Interactions; Alternate Flows and States
- F35: Dropped the settings line showing which project's service the extension last spoke to (YAGNI candidate); Send now shows the destination — user-experience-designer (UX-16) — User Interactions

## Unaudited evidence classes

- Chrome platform behavior (local-network rule for extensions, unpacked extension identity, extension lifecycle,
  storage limits), supporting D8, D15, D26, T1, T5. No reviewer inspected primary Chrome documentation for these; they
  rest on the research report, and OI-1 plus the T5 note carry the follow-up.
