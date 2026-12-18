# Roadmap

Ideas, open points and planned features. Remove an item in the change that
resolves it.

## Visual review

1. **Highlight the exact lines a jump is about.** "Show the code" on a risk
   (and similar jumps) currently scrolls to the whole file or anchor block.
   Risks often name specific lines. A jump should scroll to those lines and
   highlight them for a few seconds. Fall back to the whole block when no
   line range is given.

2. **Give change-wide risks the same actions as step risks.** Risks of the
   whole change appear on the overview with no "Acknowledged", "Comment" or
   "Ask the agent". They should be judged the same way as a step's risks, and
   a comment without acknowledgement should count as an open point.

3. **Never assume the reviewer knows IDs.** Review text should explain what
   an ADR, ticket, issue, PR or commit actually is. A bare "ADR 0011" or a
   commit hash is not enough; keep the ID only when it helps traceability.

4. **A rebuilt review should show what changed since it was approved.**
   Approvals stay on the step id, so a part whose text changed, or a step
   whose code changed, still looks approved. A changed part should drop its
   check, or show that it changed. Unchanged steps stay approved. Risks are
   one box, so solving some of them inside an acknowledged list does not
   show which ones went away.

5. **The agent chat on the right should collapse,** so the page beside it
   can be seen.

6. **One agent chat for the whole tour.** Asking again opens that same chat.
   Along the side of the chat, mark which step and part each stretch of
   messages is about.

7. **A box can be enlarged to focus on it.** It moves, animated, to the
   center of the screen, with a margin on every side, not full screen. This
   is for boxes on every page: on the overview, the summary; on a tour step,
   the explanation on the left and a code block on the right.

8. **On a later round, the reviewer can send the review to the agent again.**
   After the first send, the overview only shows "Review sent to the agent".
   A rebuilt review that is still fully approved does not bring the button
   back. Changing a part does clear that state.

## Open decisions

These are also listed under "Open, decide later" in `docs/decisions.md`.

- Diagram rendering: a library such as React Flow with auto-layout, or a
  simple layout of our own.
- Reusing and importing an existing review for a PR.
- Name of the script command (`vr` is a placeholder).
- Command timeouts and background-task support in desktop agent apps.
