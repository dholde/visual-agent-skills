# Roadmap

Ideas, open points and planned features. Remove an item in the change that
resolves it.

## Visual review

1. **Highlight the exact lines a jump is about.** "Show the code" on a risk
   (and similar jumps) currently scrolls to the whole file or anchor block.
   Risks often name specific lines. A jump should scroll to those lines and
   highlight them for a few seconds. Fall back to the whole block when no
   line range is given.

2. **Never assume the reviewer knows IDs.** Review text should explain what
   an ADR, ticket, issue, PR or commit actually is. A bare "ADR 0011" or a
   commit hash is not enough; keep the ID only when it helps traceability.

3. **A rebuilt review should show what changed since it was approved.**
   Approvals stay on the step id, so a part whose text changed, or a step
   whose code changed, still looks approved. A changed part should drop its
   check, or show that it changed. Unchanged steps stay approved. Risks are
   one box, so solving some of them inside an acknowledged list does not
   show which ones went away.

4. **One agent chat for the whole tour.** Asking again opens that same chat.
   Along the side of the chat, mark which step and part each stretch of
   messages is about.

5. **A box can be enlarged to focus on it.** It moves, animated, to the
   center of the screen, with a margin on every side, not full screen. This
   is for boxes on every page: on the overview, the summary; on a tour step,
   the explanation on the left and a code block on the right.

6. **On a later round, the reviewer can send the review to the agent again.**
   After the first send, the overview only shows "Review sent to the agent".
   A rebuilt review that is still fully approved does not bring the button
   back. Changing a part does clear that state.

7. **Render Markdown in the chat and in the review boxes.** The agent's
   answers, the reviewer's questions, and the texts of the review (summary,
   motivation, what changed, risks, a step's what, why and test coverage)
   are shown as plain text with `whitespace-pre-wrap`, so `**bold**`,
   `-` lists and `` `inline code` `` appear as their source. They should be
   rendered: paragraphs, lists, bold and italic, inline code, and fenced
   code blocks with the same Shiki highlighting the diff uses. Inside a
   fenced block the content stays source code, even when it is Markdown.
   The agent is already told it may answer in simple Markdown
   (`src/review/prompt.ts`). The rendered output must be escaped, since the
   text comes from the agent and from the review file.

8. **Send a chat question with Enter, like ChatGPT.** In `ChatDrawer`,
   Enter currently inserts a line break, and only ⌘/Ctrl+Enter sends. Enter
   should send the question. Shift+Enter should insert a line break, on Mac
   and on Windows and Linux alike. Enter during IME composition (for
   example while choosing a Japanese or Chinese candidate) must not send.
   The hint under the field should say "Enter to send, Shift+Enter for a
   new line".

9. **Keep what was agreed in the chat for the rest of the review, and
   don't write it to the agent's memory.** A reviewer can discuss a risk
   with the agent and then acknowledge it without a comment. The finished
   review (`reviewSummary`) lists open points, notes and unanswered
   questions, but not the answered chat, so an agreement such as "fix this
   later, when I say so" is lost unless the reviewer repeats it as a
   comment. The finished review should include the answered questions and
   answers, grouped by part. The question prompt and `SKILL.md` should also
   say that the agent answers and changes nothing else: no files, and no
   entry in the agent's own memory or notes. "Keep it in mind" during a
   review means for this review, not a saved memory.

10. **Show when a question was handed out but the agent stopped.** After
    `vr wait` hands a question to the agent, the agent counts as listening
    for 15 minutes (`WORKING_MS` in `src/runtime/agent-channel.ts`), even
    if it left the wait loop. If the agent then does something else, for
    example asks the user to approve a file write and the user declines,
    and never runs `vr answer` or `vr wait` again, the chat keeps showing
    "Claude Code is listening." and "Waiting for the agent…" with no way
    to tell that nothing will arrive. The page should show that the
    question was handed out and when, and say so when no agent is waiting
    and no answer has come for a while. `SKILL.md` should say that after
    any interruption the agent answers the open question first, or at
    least runs `vr wait` again, so the question is handed out again.

11. **Keep the step timeline readable when steps have several labels.** In
    `StepRail`, each step shows all its label chips on one line, and the
    chips don't shrink. A step with two or three labels is wider than its
    share of the row, so its chips run into the next step's number and
    labels, and the line between steps disappears. With six steps and long
    label names this already happens at a normal window width. The row
    should stay legible: for example show the first label and "+2", wrap
    the chips, or let the timeline scroll sideways before chips collide.

12. **Keep the step timeline in view while reading a step.** `StepRail`
    scrolls away with the page, so on a long step the reviewer loses which
    step they are on and how far the tour is. It should stick below the
    header. Optionally it shrinks once the page is scrolled, with a short
    animation, into a simpler bar: the step numbers, the current step's
    title and the reviewed marks, without the labels and the two-line
    titles. Keep the full timeline if the smaller bar saves too little
    height to be worth the extra motion. Decide together with item 11,
    since the smaller bar has no room for label chips.

13. **Make the step texts quick to grasp: structure in the draft, rendering
    in the UI.** A step's summary, before, after, why, test coverage and
    risks are written as running sentences, and `review-format.md` asks for
    "one or two sentences" per field. Agents then pack many facts into one
    paragraph joined by semicolons and commas, as in a test coverage text
    that lists eight cases in a row. The reviewer has to read every word to
    find the one that matters. Two parts:
    - **The skill text.** Let these fields hold simple Markdown, and tell
      the agent how to write them: a one- or two-line lead, then bullets,
      one fact per bullet, with short bold labels where they help; several
      such groups when a text covers different topics. Say how long is too
      long. Keep the rules in `review-format.md`, `SKILL.md` and
      `review-checklist.md` in step, and update the sample review.
    - **The UI.** Render that Markdown in the boxes (item 7), with a type
      scale and spacing that keep bullets and bold readable in the narrow
      left column.

    Before deciding the structure, do a short piece of research on how
    current agent code review tools present findings to reviewers whose
    time is scarce: summaries first, severity, grouping, length limits,
    and what they leave out. Write down what applies here in
    `docs/decisions.md`.

14. **Answer explanation questions with the `/what-why` skill.** When the
    reviewer asks in the chat what something is or why it works that way,
    and the `/what-why` skill is installed, the agent should answer with
    that skill instead of a free-form reply. `SKILL.md` and the question
    prompt (`src/review/prompt.ts`) should say so, and say when it fits:
    questions that ask for an explanation, not questions about the review
    itself or simple factual ones. The skill's answer still has to follow
    the review's rules: it answers the question, changes no files, and is
    sent with `vr answer`. If the skill writes its explanation somewhere
    else, such as a file or a page, the agent sends the text of it as the
    answer. When the skill is not installed, the agent answers as today.

## Open decisions

These are also listed under "Open, decide later" in `docs/decisions.md`.

- Diagram rendering: a library such as React Flow with auto-layout, or a
  simple layout of our own.
- Reusing and importing an existing review for a PR.
- Name of the script command (`vr` is a placeholder).
- Command timeouts and background-task support in desktop agent apps.
