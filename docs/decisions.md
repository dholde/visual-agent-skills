# Decisions

Visual Code Review is a vendor-neutral **agent skill** with a browser UI on top. An agent reviews a change and structures it by meaning: a summary, labels for the components or features each change affects, a step-by-step **semantic tour** where each step pairs an explanation with only the code that belongs to it, and an optional diagram. The user reads the review in the browser, chats with the agent about it, and leaves notes.

Wireframes: `wireframe/overview.png` and `wireframe/semantic-tour.png` (tabs: Overview · Semantic-Tour · Diff).

_Last updated: 2026-12-07_

## Product and architecture

| # | Decision | Why |
|---|---|---|
| 1 | **Start from the agent:** the user runs `/visual-review` (optionally with a PR or branch) in any agent that supports skills (Claude Code, Codex, Cursor, opencode, …). | One skill for every vendor. |
| 2 | **Desktop apps are supported only where the agent runs locally with shell access** (e.g. Claude Desktop Code mode, the Codex app, Cursor). Plain chat apps (Claude Desktop/claude.ai chat) are **out of scope**. | Chat skills run in a cloud sandbox with no access to the local repo, localhost or the browser. Supporting them would need a separate MCP product. |
| 3 | **Local HTTP server plus a web app in the browser.** | The only option that works for all CLI and desktop agents, with full web visuals and nothing to install beyond Node. Rejected: a static HTML file (no chat or saving), Electron/Tauri (installs and per-OS builds), MCP Apps (CLI agents can't show it; possible later because the UI is a normal web app), TUI, editor extensions (vendor lock-in). |
| 4 | **The agent session that wrote or opened the review answers the UI chat, through a listening loop.** After `vr serve`, the agent runs `vr wait`, which blocks until the UI sends a question or the finished review, then `vr answer <id> <file>`, which replies and waits again. | Same session and context, with no vendor-specific adapters. Trade-off: the terminal is busy while the review is open. Where the harness supports background tasks (e.g. Claude Code `run_in_background`), waiting costs nothing; elsewhere use `wait --timeout` just under the tool's time limit. |
| 5 | **The agent never speaks HTTP itself.** It only runs the skill's script commands (`vr serve`, `vr wait`, `vr answer`, `vr build`, …). | Simple, identical instructions for every vendor. `vr` is a working name. |
| 6 | **Review first, then open the UI.** The agent writes a new review or reuses an existing one for the PR, then starts the server and opens the browser. | The UI only reads finished files, so no streaming of half-written reviews. Reusing or importing an existing review is detailed later. |
| 7 | **The server owns the session state and saves every change to disk immediately** (step status, notes, flags, chat, position). The UI loads the state from the server on every page load. | Survives reloads, and pending questions survive too. The server is the only writer and writes atomically (temp file, then rename). |
| 8 | **Resume from any agent:** another agent running `/visual-review` finds the session files, checks whether they are current, reads them, including the chat history and a handover summary, and takes over the listening loop. | The new agent doesn't inherit the old one's memory, only what is in the files. So the transcript is stored, and `vr status` prints the handover summary from the files: the review and whether it is current, the progress, the chat and whether a server and an agent are running. Only one agent listens at a time; the UI shows which. |
| 9 | **Server security:** bind to `127.0.0.1` on a random port, use a random token per session, and check the `Host` header. | Only the local machine can talk to it, and other websites can't reach it. |

## Data and storage

| # | Decision | Why |
|---|---|---|
| 10 | Files live in `.visual-review/<branch>/`: **`review.json`** holds the review: what the agent wrote (see #22–29) plus the facts from git (commits, fingerprint, file list, the diff). **`session.json`** holds the reviewer's progress, notes, chat transcript and handover summary. **`draft.json`** is the agent's intermediate file (#23). | A clean split between the shareable review and personal work. |
| 11 | **`review.json` is committed on the PR branch and kept after merge.** | Cloud agents can produce it, teammates see it, and `main` builds up a history of reviews. |
| 12 | **`session.json`, `draft.json`, `server.json` and `server.log` are local only.** `vr` writes `.visual-review/.gitignore` with these rules, so they stay out of git in any repository without touching its own `.gitignore`. | Conversations and notes stay private. |
| 13 | **The review excludes `.visual-review/` from the diff it works from,** and "is the review current?" compares the fingerprint (SHA-256) of the code diff (excluding `.visual-review/`), not commit IDs. | Committing the review creates a new commit, and the review must not review itself. |
| 14 | Steps have **stable semantic IDs**, and session data refers to them. | Notes and progress survive a regenerated review. |

## Code view

| # | Decision | Why |
|---|---|---|
| 18 | **Steps point at code, they never copy it.** Each step has anchors: a file, an optional line range in the new file, and a one-line note. The UI cuts those lines out of the diff; an anchor without a range means all changes of the file. | The agent can't introduce copy mistakes, and the review stays small. Anchors are checked against the diff, so a wrong one is reported instead of showing the wrong code. |
| 19 | **The diff comes from `git diff` text,** read by our own small parser in `src/shared/` (used by the UI now, by the server and `vr build` later). | The format is simple and stable; one parser for every part. |
| 20 | **One-column diff view of our own:** old and new line numbers, `+`/`−` markers, soft green and red rows. The diff colors are app tokens in `styles.css`, not part of `DESIGN.md`. **Syntax colors via Shiki**, loaded on demand, with a light and a dark theme. | Fits next to the step explanation and on narrow screens. Ready-made diff viewers show whole files and bring their own look. With Shiki's theme pair, a later dark theme is a CSS change. |
| 21 | **Steps can carry risks** (`risks` on the step): a text the agent wants the reviewer to look at closely (a security or correctness risk), with a severity (`critical`: must be fixed before merging, `required`: should be fixed, `consider`: optional suggestion; the same for the change-wide risks), optionally pointing at one of the step's anchors. Critical risks are shown first and solid everywhere, and the finished review tells the agent whether the reviewer acknowledged them. The UI shows them as "Risks" in the tour, on the code block, in the step lists and on the overview (#25). | Findings sit next to the code they are about, and the overview shows where they are before the tour starts. |

## Review format

The reference is `src/shared/review.ts`: `DraftSchema` for what the agent writes, `ReviewSchema` for `review.json`, version 1. The format and all code are our own; other review tools were looked at for comparison only.

| # | Decision | Why |
|---|---|---|
| 22 | **The agent writes only the meaning; `vr build` adds the facts.** The agent writes a draft (title, summary, motivation, labels, what changed, risks, diagram, steps, not-reviewed files, author). `vr build` runs `git diff` itself, checks the draft against it, adds branch, base, base and head commit, fingerprint, file list, creation time and the diff, and writes `review.json`. On problems it prints them and writes nothing; the agent fixes the draft and runs it again. Only committed changes are reviewed; `vr build` notes uncommitted ones. | Same instructions for every agent. The agent never copies a diff or types commit IDs, which is slow and where mistakes happen. |
| 23 | **The draft is one plain JSON file at `.visual-review/<branch>/draft.json`,** gitignored. `vr build` reads it from there by default and deletes it after a successful build. To update a review later, the agent starts from `review.json`, which contains all of the draft. | A fixed path that works the same on every OS; nothing is committed by accident. |
| 24 | **`review.json` stores the full diff** as plain `git diff` text, except files in the not-reviewed list: those keep only name, status and `+`/`−` counts. Base and head commit and the fingerprint are stored as information. | Every review stays viewable after a squash merge, a rebase or a deleted branch, even without git, and always shows exactly the code it was written for. Size is fine: the sample diff is 15 KB, a large PR (#6, 3,300 lines) about 145 KB, and git compresses text about 4×. |
| 25 | **Overview content:** Summary (1–2 sentences), Motivation (why the change is needed), What changed (labeled points), Risks, then affected areas, tour entry and diagram as before. **Risks** lists the change-wide risks first, then every step risk with a link to its step; the agent writes each risk once, on the step if it belongs to one. | Follows a common PR description structure. The reviewer sees every risk on the first page, and nothing is written twice. |
| 26 | **Motivation comes from what is written down** (PR description, commit messages, a linked issue). When the agent can only infer it from the code, it says so (`inferred: true`, shown in the UI). | The agent is a reviewer, not the author; a guessed reason must not look like a stated one. |
| 27 | **A tour step has four parts the reviewer judges one by one:** What (summary, before, after), Why (`why`, required), Risks (the step's `risks`) and Test coverage (`testCoverage`, required: a verdict `sufficient`, `insufficient` or `not-applicable` plus a text naming the tests, what they check, what is missing, and whether that is acceptable). Where a part does not really apply, the agent says so in one sentence. | A structured review: every step is checked for the same things. Required fields keep agents from skipping them; the verdict makes weak test coverage visible at a glance. (Replaces the earlier "no separate why field".) |
| 28 | **Every changed file is covered:** at least one step points at it, or it is in the not-reviewed list with a reason (lockfiles, generated files). `vr build` refuses otherwise. Coverage is per file, not per line. | A review can't silently skip files. Per-line coverage would push agents to write steps for trivial lines. |
| 29 | **The diagram is structured nodes and edges,** not Mermaid. A node has an id, its name as written in the code, its change (added, modified, removed, unchanged) and optionally the step that makes it; an edge joins two nodes with an optional short label. Keep it to the few nodes a reviewer needs. `vr build` checks that edges join real nodes and nodes point at real steps. | Nodes link to the tour and can be colored by change; it can be checked and drawn in our own look. |
| 30 | **The reviewer judges each part with the same three options below it:** "Looks good" (for risks "Acknowledged"), "Comment" and "Ask the agent", which opens the chat about that part. The parts are separated by hairlines, not boxed, to keep a step compact. Approving is the final action for a part: it collapses smoothly to its title with a green checkmark and can be expanded again. A step has three states: **reviewed** (every part approved: green panel and timeline card, a checkmark that stays in the timeline), **open points** (every part handled, at least one commented without approval: peach, the number of open points in an ember circle) and **in progress** (neutral). Approved means fine (a comment is then a note); **a comment without approval is an open point** (objection, question, change request); neither means not reviewed yet. The state is per step id and box and is saved by the server in `session.json` (#7; schema in `src/shared/session.ts`): approvals at once, comments when typing pauses, plus the step that was open last. A session keeps its notes when the review is regenerated with the same step ids (#14). | One simple model for every part, with no extra buttons. Open points are what the agent gets back when the review is handed over, and what the overview can count. |

## Server

| # | Decision | Why |
|---|---|---|
| 31 | **One server per worktree, running detached.** `vr serve` starts it in the background, prints the URL and returns. The server writes `.visual-review/server.json` (port, token, pid, branch; local only), which `vr wait`, `vr answer` and `vr stop` use to find it. A new `vr serve` replaces a running server; `vr stop` ends it, and it ends by itself after 4 hours without requests. | Works the same for every agent, with or without background tasks, and never leaves two servers fighting over one session file. |
| 32 | **Security details** (extends #9): port 0 on `127.0.0.1`; a random 32-byte token per server, given to the browser in the URL fragment (`#token=…`, never sent to servers or logs) and sent back as `Authorization: Bearer`; only the event stream accepts it as `?token=`, because `EventSource` can't send headers. Every request must name `127.0.0.1:<port>` or `localhost:<port>` as host; writes from a browser must come from that origin. The built UI is served without a token; every `/api` call needs it. Responses carry `nosniff`, `DENY` framing, `no-referrer` and a same-origin content security policy. | Other websites and other users' processes can neither read nor change a review. |
| 33 | **One bundled file:** `src/review/bin.ts` (the `vr` command) with the runtime (`src/runtime/`, #39) is bundled by esbuild into `vr.mjs`, using only Node's built-in modules plus Zod. The built UI sits next to it in `ui/`, where the server finds it: `dist/vr.mjs` + `dist/ui/` in this repo, `skills/visual-review/vr.mjs` + `skills/visual-review/ui/` in the skill. The bundle is minified but keeps its names, so error messages stay readable. | Nothing to install on users' machines besides Node (#16). |
| 34 | **Git facts:** the repo root from `git rev-parse --show-toplevel`, the branch from `git branch --show-current`, the base from `--base` or else the remote's default branch (`origin/HEAD`), `main`, `master`. The diff is `git -c core.quotePath=false diff --no-ext-diff --no-textconv --no-color -M <base>...HEAD -- . ':(exclude).visual-review'`, and the fingerprint is `sha256:` plus the SHA-256 of that text (#13). | The same diff for `vr build` and the freshness check, unaffected by the user's diff settings. |
| 35 | **The UI runs with or without the server:** with a token in the URL it loads the review and the session from the server, keeps the token for the tab and removes it from the address bar. The Vite dev server (`npm run dev`) without a token shows the bundled sample and saves nothing; the production build without a token says to open the address `vr serve` printed. | UI work stays quick, the sample never ships in the real UI, and the browser tests cover both. |
| 36 | **The chat with the agent** (details of #4): "Ask the agent" on a part opens a panel where the reviewer asks; questions get ids `q-1`, `q-2`, … and are stored with their answers in `session.json` (`chat`). `vr wait` long-polls the server (in rounds of 50 seconds) and prints `question <id>` with a complete prompt: the step, the part's text, the step's code anchors, earlier answers about the part, the question, and the instruction to answer briefly without changing files. `vr answer <id> <file>` stores the answer, which reaches the page live through server-sent events, then waits again. One agent listens at a time; a newer `vr wait` replaces an older one (which prints `replaced`). A fresh `vr wait` gets questions again that were handed out but never answered, and questions left open when the server stopped are handed out after a restart. The page shows whether and which agent (`--agent <name>`) is listening. | Questions never get lost, and the agent gets everything it needs in one block of text. |
| 37 | **Finishing a review:** the overview starts with the reviewer's progress (steps reviewed, open points, one bar segment per step) and **Finish review**, enabled once every step is reviewed or has open points. After a confirmation, the server records `finishedAt` and hands `vr wait` the event `review` with a text summary: open points with their comments, notes on approved parts, steps not reviewed, unanswered questions, and the instruction to treat open points like review comments from the user. Any later change reopens the review. | The agent gets the reviewer's result in one block, in the session it is already in. |
| 38 | **Is the review current?** The server and `vr status` compare the review's fingerprint with the diff from its base to HEAD now (#13, #34); the answer is cached until HEAD, the base branch or the review changes. Uncommitted work and commits to `.visual-review/` don't count. When the branch has moved on, the page shows a notice under the header and `vr serve` prints a note; a review whose commits are not in the repository counts as "can't tell". | The reviewer never judges code that is no longer there without knowing it. |

## Runtime and SDK

| # | Decision | Why |
|---|---|---|
| 39 | **A generic runtime, the review as one skill of it.** `src/runtime/` has everything a visual skill needs and knows nothing about reviews: the local server and its security (#32), the saved state with ordered atomic writes, the event stream, the line to the agent (`wait`/`answer`, #36) and the commands `serve`, `stop`, `status`, `wait`, `answer`, `help`. A skill is one `defineSkill({...})` (`src/runtime/skill.ts`): its data file (`review.json`) and state file (`session.json`) with Zod schemas, the actions its page can take, the texts for the agent, its lines for `status`, and its own commands (`build`). The review skill is `src/review/skill.ts`. A test fails if `src/runtime/` imports from a skill. | Later skills reuse the server instead of writing it again, and the agent and the user see no difference. |
| 40 | **Actions instead of skill endpoints.** The page reads `GET /api/data`, `GET /api/state`, `GET /api/status`, listens to the events `state` and `agent`, and changes the state only with `POST /api/actions/<name>` (for the review: `set-box`, `set-position`, `ask`, `finish`). The server checks each payload with the action's schema, applies the action, saves, tells the pages, then hands the agent the event the action returned. Events that need an answer (questions) are handed out again until answered; the others (the finished review) once. | One small, fixed API for every skill; all skill logic stays in plain functions that are easy to test. |

## Tech stack

| Area | Choice |
|---|---|
| UI | React, Vite, TypeScript, Tailwind CSS 4, with `DESIGN.md` tokens as Tailwind theme variables |
| Syntax highlighting | Shiki (JavaScript regex engine, languages loaded on demand) |
| Server | Node 22+ (Node 20 is end of life), Node's built-in `http`, server-sent events for push; no framework |
| Server bundle | esbuild, producing one `.mjs` file with no runtime dependencies |
| Shared schema | Zod (`review.json`, `session.json`, API payloads), used by the server, the UI and `vr build` validation |
| Repo layout | One `package.json`: `src/runtime/` (generic server and commands), `src/review/` (the review skill), `src/ui/`, `src/shared/`, `scripts/`, plus the skill folder `skills/visual-review/` |
| Package manager | npm |
| Lint and format | Biome |
| Tests | Vitest (unit), Playwright (browser tests in `e2e/` with the installed Google Chrome; later also server, reload, chat) |
| Runtime required on user machines | Node 22+ only. The skill stops with a clear message if Node is missing or too old. |

## Distribution

| # | Decision | Why |
|---|---|---|
| 15 | **Install with `npx skills add <owner>/visual-code-review`.** | The common cross-vendor way to share skills; the installer knows each vendor's skills folder. |
| 16 | **The skill folder `skills/visual-review/` is committed with its build:** `SKILL.md`, `review-checklist.md` and `review-format.md` (written by hand), `vr.mjs` and `ui/` (built by `npm run build:skill`). `npm run check:skill` fails when the built files don't match the sources (for CI). The folder sits in `skills/`, where the `skills` installer looks. | The installer takes the folder straight from GitHub; users never build anything. |
| 17 | An npm package with its own installer (`npx visual-code-review install`) is possible **later**, e.g. for real version numbers. | Same built folder, so nothing else changes. |

## Open, decide later

- **Diagram rendering:** a library such as React Flow with auto-layout, or a simple layout of our own.
- **Reusing and importing an existing review for a PR.**
- **Dark theme** for the whole UI (the code view is prepared for it).
- Name of the script command (`vr` is a placeholder).
- **Risk to test early:** command timeouts and background-task support in desktop agent apps.
