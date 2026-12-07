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
| 8 | **Resume from any agent:** another agent running `/visual-review` finds the session files, checks whether they are current, reads them, including the chat history and a handover summary, and takes over the listening loop. | The new agent doesn't inherit the old one's memory, only what is in the files. So the transcript and handover summary are stored. Only one agent listens at a time; the UI shows which. |
| 9 | **Server security:** bind to `127.0.0.1` on a random port, use a random token per session, and check the `Host` header. | Only the local machine can talk to it, and other websites can't reach it. |

## Data and storage

| # | Decision | Why |
|---|---|---|
| 10 | Files live in `.visual-review/<branch>/`: **`review.json`** holds the agent's review (summary, labels, steps with line anchors, diagram, covered commits, author agent, schema version). **`session.json`** holds the reviewer's progress, notes, chat transcript and handover summary. | A clean split between the shareable review and personal work. |
| 11 | **`review.json` is committed on the PR branch and kept after merge.** | Cloud agents can produce it, teammates see it, and `main` builds up a history of reviews. |
| 12 | **`session.json` is local only.** Add the ignore rule `.visual-review/**/session.json`. | Conversations and notes stay private. |
| 13 | **The review excludes `.visual-review/` from the diff it works from,** and "is the review current?" compares the code diff (excluding `.visual-review/`), not commit IDs. | Committing the review creates a new commit, and the review must not review itself. |
| 14 | Steps have **stable semantic IDs**, and session data refers to them. | Notes and progress survive a regenerated review. |

## Code view

| # | Decision | Why |
|---|---|---|
| 18 | **Steps point at code, they never copy it.** Each step has anchors: a file, an optional line range in the new file, and a one-line note. The UI cuts those lines out of the diff; an anchor without a range means all changes of the file. | The agent can't introduce copy mistakes, and the review stays small. Anchors are checked against the diff, so a wrong one is reported instead of showing the wrong code. |
| 19 | **The diff comes from `git diff` text,** read by our own small parser in `src/shared/` (used by the UI now, by the server and `vr build` later). | The format is simple and stable; one parser for every part. |
| 20 | **One-column diff view of our own:** old and new line numbers, `+`/`−` markers, soft green and red rows. The diff colors are app tokens in `styles.css`, not part of `DESIGN.md`. **Syntax colors via Shiki**, loaded on demand, with a light and a dark theme. | Fits next to the step explanation and on narrow screens. Ready-made diff viewers show whole files and bring their own look. With Shiki's theme pair, a later dark theme is a CSS change. |
| 21 | **Steps can carry concerns:** a text the agent wants the reviewer to look at closely (a security or correctness risk), optionally pointing at one of the step's anchors. The UI shows them as "Review closely" in the tour, on the code block, and in the step lists. | Findings sit next to the code they are about, and the overview shows where they are before the tour starts. |

## Tech stack

| Area | Choice |
|---|---|
| UI | React, Vite, TypeScript, Tailwind CSS 4, with `DESIGN.md` tokens as Tailwind theme variables |
| Syntax highlighting | Shiki (JavaScript regex engine, languages loaded on demand) |
| Server | Node 22+ (Node 20 is end of life), Node's built-in `http`, server-sent events for push; no framework |
| Server bundle | esbuild, producing one `.mjs` file with no runtime dependencies |
| Shared schema | Zod (`review.json`, `session.json`, API payloads), used by the server, the UI and `vr build` validation |
| Repo layout | One `package.json`: `src/ui/`, `src/server/`, `src/shared/`, plus the generated `skill/` |
| Package manager | npm |
| Lint and format | Biome |
| Tests | Vitest (unit), Playwright (browser tests in `e2e/` with the installed Google Chrome; later also server, reload, chat) |
| Runtime required on user machines | Node 22+ only. The skill stops with a clear message if Node is missing or too old. |

## Distribution

| # | Decision | Why |
|---|---|---|
| 15 | **Install with `npx skills add <owner>/visual-code-review`.** | The common cross-vendor way to share skills; the installer knows each vendor's skills folder. |
| 16 | **The built `skill/` folder is committed:** `SKILL.md`, the bundled server `.mjs`, the built UI and the fonts. A CI check keeps it in sync with the source. | The installer takes the folder straight from GitHub; users never build anything. |
| 17 | An npm package with its own installer (`npx visual-code-review install`) is possible **later**, e.g. for real version numbers. | Same built folder, so nothing else changes. |

## Open, decide later

- **Diagram format:** structured nodes and edges rendered with React Flow plus auto-layout, or Mermaid, or both.
- **Exact schemas** for `review.json` and `session.json`.
- **Reusing and importing an existing review for a PR.**
- **Dark theme** for the whole UI (the code view is prepared for it).
- Name of the script command (`vr` is a placeholder).
- **Risk to test early:** command timeouts and background-task support in desktop agent apps.
