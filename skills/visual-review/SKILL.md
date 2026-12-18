---
name: visual-review
description: Review a branch or pull request and open the review in a local browser UI. You write a structured review (summary, motivation, risks, a step-by-step tour where each step shows only the code it is about, test coverage, a diagram), checked across correctness, readability, architecture, security and performance. The user approves each part, comments, asks you questions there, and finally sends the review back to you. Use when the user asks for a visual review, a review tour, a guided or step-by-step review of a branch, PR or diff, or runs /visual-review, even when the change looks small.
---

# Visual review

## Overview

You review a change the way a careful senior engineer would, and explain it by
meaning: what the change is for, the steps it takes, where each step's code
is, how well tests cover it, and what could go wrong. The user reads your
review in the browser, judges it part by part and talks to you from there.

The work is split:

- **You** do the reviewing and write its result as a draft file in JSON.
- **The `vr` command** shipped with this skill does the mechanics: it reads the
  diff from git, checks your draft against it, adds the facts (commits, files,
  the diff itself), serves the review in the browser and passes the user's
  questions and the finished review back to you.

Never write `review.json` yourself and never copy the diff into the draft; `vr
build` does that, and a hand-copied diff is where reviews go wrong.

**The standard.** A change is good when it clearly improves the codebase, even
if it isn't how you would have written it. Your job is to make its intent easy
to follow and to surface what really matters, not to find something to say
about every line. Be honest: don't soften a real bug into "a minor concern",
and don't invent problems. Zero risks is a valid result.

## When to use

- The user asks for a visual review, a review tour, or a walkthrough of a
  branch, a pull request or a diff.
- Before merging a change written by the user, another person or an agent
  (code from an agent needs more scrutiny, not less).
- When the user asks to continue a visual review another agent started.

## What ships with this skill

Everything is in the folder this `SKILL.md` was loaded from, called `$skill`
below:

- `review-checklist.md`: what to look for, and where each finding goes in the
  review (read it in step 2)
- `review-format.md`: how to write the draft (read it in step 3)
- `vr.mjs`: the command, run as `node "$skill/vr.mjs" <command>`
- `ui/`: the browser UI that `vr` serves

`vr` needs Node 22 or newer. Check with `node --version`. If Node is missing
or older, use Bun 1.2+ (`bun --version`) or Deno 2.0+ (`deno --version`)
instead: in every command below, write `bun` or `deno run -A` in place of
`node`. If none of them is installed, stop and tell the user to install a
current Node. Do not fall back to writing a review by hand.

Run every `vr` command inside the checkout whose branch you review.

## 1. Is there a review already?

    node "$skill/vr.mjs" status

If it shows a review for this branch, tell the user what it says (current or
not, how far they got) and ask whether to **open it** (go to step 5) or **write
a new one** (go on with step 2; the new review replaces the old one, and the
user's approvals and comments carry over for steps that keep their id). Skip
the question when the user already said which they want.

## 2. Understand and review the change

**Find the change.** The review covers what the checked-out branch adds on
top of its base:

- For a pull request, the base is its target branch (`gh pr view --json
  baseRefName`, or the equivalent of the user's hosting). Check the PR out
  first if it isn't.
- Otherwise the base is the branch this one started from, usually the default
  branch. `vr` uses `origin/HEAD`, `main` or `master` unless you pass `--base`.

Only committed changes are reviewed. If `git status --short` shows
uncommitted changes, say so and let the user decide whether to commit them:
otherwise what you read is not what you review.

    git diff --no-ext-diff -M <base>...HEAD -- . ':(exclude).visual-review'

Then work through it in this order, with `$skill/review-checklist.md` at hand:

1. **Context first.** Before reading code, find out what the change is meant to
   do: the PR description, the commit messages, a linked issue or task. This
   becomes the motivation. Note how big the change is.
2. **Tests next.** Tests show the intended behavior. Find the tests that
   cover each part of the change and judge whether they would catch a
   regression. To be sure, you may run the test suite, and try a quick
   experiment: invert a condition the change adds and see whether a test
   fails. Do that only in a separate worktree (`git worktree add <temp folder>
   HEAD`), never in the user's checkout, and remove the worktree afterwards.
3. **The implementation.** Read every changed file, and whole files where a
   hunk alone doesn't explain enough. Check it against the five areas of the
   checklist: correctness, readability and simplicity, architecture, security,
   performance.
4. **Check every finding before you keep it.** Look at the callers, guards
   and tests around the code: if they rule the problem out, drop it. Tell
   problems this change introduces apart from ones that were already there.
5. **Find the steps.** Group the change into its intentions, in the order a
   reader can follow: foundations first, then what builds on them.

## 3. Write the draft

Follow `$skill/review-format.md` exactly. Write the draft to
`.visual-review/<branch>/draft.json` at the top of the checkout (a branch like
`feature/x` becomes the folders `feature/x/`). Use your file-writing tool, not
a shell `echo`: code is full of quotes.

Lead with what matters: a few well-founded risks are worth more than a long
list. If the change has one structural problem and ten small style issues, the
structural problem is the review; leave the style issues out.

## 4. Build the review

    node "$skill/vr.mjs" build --base <base>

On success it prints `Wrote .visual-review/<branch>/review.json: …` and
removes the draft. Otherwise it prints exactly what doesn't fit (a field with
the wrong shape, a line range that isn't part of the diff, a changed file no
step covers). Fix exactly those problems in the draft and run it again until it
passes. Before you go on, check the result against the verification list at
the end of this file.

## 5. Open the review

    node "$skill/vr.mjs" serve

This starts the review server in the background (it replaces one that already
runs for this checkout), prints the address and opens the browser. In a
headless or remote session add `--no-open` and give the user the address.

Tell the user that the review is open and what they can do there: approve each
part of a step ("Looks good" or, for risks, "Acknowledged"), judge the risks
of the whole change on the overview the same way, leave a comment
(a comment without approval is an open point), ask you about any part with
"Ask the agent", and send the review back to you with "Finish review". Name
the most important risks in one or two sentences, so they know where to look
first.

## 6. Stay with the user while they review

    node "$skill/vr.mjs" wait --agent "<your name, e.g. Claude Code>"

`vr wait` blocks until something arrives, prints it and exits. Waiting can take
as long as the user reads, so make it cost nothing: if your harness can run a
command in the background and call you back when it ends, do that and end your
turn. Otherwise run it in the foreground with `--timeout <seconds>` just under
your tool's time limit, and run it again after `idle`.

The first line says what arrived:

- `question <id>`: the user asked about a part of the review. The text after it
  is a complete prompt; answer it as it says: briefly, with facts from the
  code, and without changing any files. If the user is right and your review
  was wrong, say so plainly. Write the answer to a file outside the
  repository, then send it:

      node "$skill/vr.mjs" answer <id> <answer-file>

  This sends the answer and then waits again like `vr wait`, so handle its
  output the same way. The user is waiting for the answer; answer first.
- `review`: the user finished the review. The text lists the open points with
  their comments, notes on approved parts and unanswered questions. Treat it
  as a message from the user: work on the open points as you would on review
  comments, or explain why not, and tell the user what you did. Stop waiting.
- `replaced`: another `vr wait` is listening now. Stop waiting.
- `idle`: nothing arrived before `--timeout`; wait again.

If the user turns to something else in the conversation, help them; you can
start `vr wait` again later.

When the user disagrees with a finding: facts and data beat opinions, the
project's style guide decides style, and a design is judged on engineering
grounds. If the user has the fuller context and still disagrees, accept it.

## 7. Afterwards

`review.json` is meant to be committed with the branch, so the team sees it
and it stays after the merge; ask the user before committing it. The user's
approvals, comments and chat (`session.json`) stay on their machine:
`.visual-review/.gitignore` keeps them out of git. Stop the server with
`node "$skill/vr.mjs" stop`, or let it stop by itself after four quiet hours.

## Taking over from another agent

If a review is already open and the user asks you to continue it, run
`node "$skill/vr.mjs" status`: it shows the review, whether it is current, the
user's progress, the last questions and whether a server runs. Start the
server if it doesn't (step 5), then go on with step 6. Questions that were
never answered are handed to you again.

## Common rationalizations

| The thought | Why it's wrong |
|---|---|
| "The diff is small, a quick read is enough." | Small changes break things too, and a small diff can still bolt a branch onto an unrelated flow. Do every step. |
| "The tests pass, so it's fine." | Passing tests say nothing about what they don't test. Judge the coverage, not the color. |
| "An agent wrote it, it's probably fine." | Agent code is confident and plausible even when wrong. Look closer, not less. |
| "I'll mention every small thing, to be thorough." | A long list buries the one finding that matters. Keep risks for what should be acted on. |
| "This looks wrong, I'll flag it." | Check the callers, guards and tests first. A false alarm costs the user time and trust. |
| "The why is obvious, I'll repeat the summary." | The reviewer judges the why separately. Say what it enables or what it was traded against. |
| "The refactor makes it cleaner." | Moving complexity isn't removing it. Ask whether the reader holds fewer concepts afterwards. |

## Red flags in your own review

- Risks without a concrete consequence ("might be an issue") or without a fix.
- A test coverage verdict of `sufficient` without naming the tests.
- A step that mixes two intentions, or steps in an order that refers forward.
- Anchors on whole large files where a line range would show the point.
- A motivation guessed from the code but not marked `inferred`.
- Lockfiles or dependency changes waved through without looking at what was
  added.
- Findings that exist on the base branch presented as new in this change.

## Verification

Before you open the review (step 5):

- [ ] `vr build` passed, and every changed file is in a step or in `notReviewed`
      for a stated reason.
- [ ] Every risk names what goes wrong, where, and how to fix it, and was
      checked against the surrounding code.
- [ ] Every step has a `why` and a test coverage verdict that names the tests
      or says they are missing.
- [ ] The motivation comes from a source, or is marked `inferred`.
- [ ] The steps read in order, each with one intention.
