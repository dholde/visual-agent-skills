---
name: visual-review
description: Write a structured review of a branch or pull request (summary, motivation, risks, a step-by-step tour where each step shows only the code it is about, test coverage, a diagram) and open it in a local browser UI. There the user approves each part, comments, and asks you questions, and finally sends the review back to you. Use when the user asks for a visual review, a review tour, a guided or step-by-step review of a branch, PR or diff, or runs /visual-review.
---

# Visual review

You review a change and explain it by meaning; the user reads your review in
the browser, judges it part by part and talks to you from there.

The work is split:

- **You** write the meaning of the review: a draft file in JSON.
- **The `vr` command** shipped with this skill does the mechanics: it reads the
  diff from git, checks your draft against it, adds the facts (commits, files,
  the diff itself), serves the review in the browser and passes the user's
  questions and the finished review to you.

Never write `review.json` yourself and never copy the diff into the draft; `vr
build` does that, and a hand-copied diff is where reviews go wrong.

Everything this skill ships is in the folder this `SKILL.md` was loaded from,
called `$skill` below:

- `review-format.md`: how to write the draft (read it before step 3)
- `vr.mjs`: the command, run as `node "$skill/vr.mjs" <command>`
- `ui/`: the browser UI that `vr` serves

`vr` needs Node 22 or newer. Check with `node --version`; if Node is missing or
older, stop and tell the user to install a current Node. Do not fall back to
writing a review by hand.

Run every `vr` command inside the checkout whose branch you review.

## 1. Is there a review already?

    node "$skill/vr.mjs" status

If it shows a review for this branch, tell the user what it says (current or
not, how far they got) and ask whether to **open it** (go to step 5) or **write
a new one** (go on with step 2; the new review replaces the old one, and the
user's approvals and comments carry over for steps that keep their id). Skip
the question when the user already said which they want.

## 2. Find the change

The review covers what the checked-out branch adds on top of its base:

- For a pull request, the base is its target branch (`gh pr view --json
  baseRefName`, or the equivalent of the user's hosting). Check the PR out
  first if it isn't.
- Otherwise the base is the branch this one started from, usually the default
  branch. `vr` uses `origin/HEAD`, `main` or `master` unless you pass `--base`.

Only committed changes are reviewed. If there are uncommitted changes that
belong to the change, say so and let the user decide whether to commit them.

Read the change, and whole files where a hunk alone doesn't explain enough:

    git diff --no-ext-diff -M <base>...HEAD -- . ':(exclude).visual-review'

## 3. Write the draft

Follow `$skill/review-format.md` exactly. Write the draft to
`.visual-review/<branch>/draft.json` at the top of the checkout (a branch like
`feature/x` becomes the folders `feature/x/`). Use your file-writing tool, not
a shell `echo`: code is full of quotes.

## 4. Build the review

    node "$skill/vr.mjs" build --base <base>

On success it prints `Wrote .visual-review/<branch>/review.json: …` and
removes the draft. Otherwise it prints exactly what doesn't fit (a field with
the wrong shape, a line range that isn't part of the diff, a changed file no
step covers). Fix exactly those problems in the draft and run it again until it
passes.

## 5. Open the review

    node "$skill/vr.mjs" serve

This starts the review server in the background (it replaces one that already
runs for this checkout), prints the address and opens the browser. In a
headless or remote session add `--no-open` and give the user the address.

Tell the user that the review is open and what they can do there: approve each
part of a step ("Looks good" or, for risks, "Acknowledged"), leave a comment
(a comment without approval is an open point), ask you about any part with
"Ask the agent", and send the review back to you with "Finish review".

## 6. Stay with the user while they review

    node "$skill/vr.mjs" wait --agent "<your name, e.g. Claude Code>"

`vr wait` blocks until something arrives, prints it and exits. Waiting can take
as long as the user reads, so make it cost nothing: if your harness can run a
command in the background and call you back when it ends, do that and end your
turn. Otherwise run it in the foreground with `--timeout <seconds>` just under
your tool's time limit, and run it again after `idle`.

The first line says what arrived:

- `question <id>`: the user asked about a part of the review. The text after it
  is a complete prompt; answer it as it says (briefly, without changing any
  files). Write the answer to a file outside the repository, then send it:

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
