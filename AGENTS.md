# AGENTS.md

Visual Agent Skills: agent skills with a browser UI on one shared runtime (`src/runtime/`, `src/sdk/`). The first skill is Visual Code Review (`src/review/`, `skills/visual-review/`): a UI that guides a reviewer through a code change step by step.

## Design system

- `DESIGN.md` (repo root) is the **single source of truth** for visual design. Read it before any UI work.
- **Use only this one design.** Do not add, mix in or switch to other design systems. That means no other files from awesome-design-md or getdesign.md, no `npx getdesign add`, and no getdesign MCP.
- `DESIGN.md` analyzes a **marketing site**. Reuse its tokens (colors, typography, radius, spacing, elevation) and component styling, adapted to app screens such as the diff view, step navigation and comments. Don't copy marketing layouts like heroes, bento tiles or testimonials.
- **Fonts:** the original typeface is proprietary. Use **Inter** with the same negative tracking, and **JetBrains Mono** for mono kickers and code (see "Note on Font Substitutes" in `DESIGN.md`).
- **Don't use the analyzed brand's name or logo,** and don't imitate it closely enough to be confused with it.

### Provenance

| | |
|---|---|
| Source | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md), `design-md/<brand>/DESIGN.md` |
| Pinned commit | `dd50aa80080529ed23ef8e5a908e3fbd298ce625` (2026-12-02) |
| License | getdesign.md License: https://getdesign.md/license |

- `DESIGN.md` is copied unchanged. Keep its `analyzedBy`, `source` and `license` front-matter lines.
- **License constraint:** the file may live in this repo only while the repo is **private**. Remove it before making the repo public.
- **To update deliberately,** replace `<SHA>` with a newer commit and record that commit above:
  ```sh
  gh api -H "Accept: application/vnd.github.raw" \
    "repos/voltagent/awesome-design-md/contents/design-md/<brand>/DESIGN.md?ref=<SHA>" > DESIGN.md
  ```

## Commands

Node 22+ and npm. The built `vr` also runs on Bun 1.2+ and Deno 2.0+ (docs/decisions.md #42).

- `npm install`: install dependencies
- `npm run dev`: start the UI with sample data
- `npm test`: run the unit tests (Vitest)
- `npm run test:e2e`: run the browser tests in `e2e/` (Playwright with the installed Google Chrome). Project `sample` runs against the Vite dev server with the bundled sample; project `server` builds the UI and `vr` and runs against the real server with `e2e/fixtures/sample-review.json` (regenerate it with `UPDATE_FIXTURES=1 npm test` after changing the sample).
- `npm run lint` / `npm run format`: check / fix code style (Biome; only `src/`, `e2e/`, `scripts/` and config files, never markdown)
- `npm run typecheck`: TypeScript check
- `npm run build`: production build of the UI (`dist/ui/`) and the `vr` command (`dist/vr.mjs`)
- `npm run build:server`: bundle only the `vr` command
- `npm run build:skill`: build the skill's `vr.mjs` and `ui/` into `skills/visual-review/`; `npm run check:skill` fails if the committed build is out of date
- `npm run smoke:runtimes`: run the built skill's `vr.mjs` (`build`, `serve`, `wait`, `answer`, `stop`, …) on every installed runtime: Node, Bun and Deno (`deno run -A`); missing runtimes are skipped. Run it after `npm run build:skill` when you change `src/runtime/`.
- `npm run vr -- <command>`: run the built `vr` command (`build`, `serve`, `status`, `stop`, `wait`, `answer`, `help`); run it inside the repository whose branch you review

Before committing, run `npm run lint && npm run typecheck && npm test`, and `npm run test:e2e` after UI changes. After changing anything in `src/`, run `npm run build:skill` and commit the rebuilt `skills/visual-review/` with it.

## Project docs

- `docs/decisions.md`: architecture and stack decisions. Read it before structural changes.
- `wireframe/`: wireframes of the UI screens.
- `skills/visual-review/`: the skill users install. `SKILL.md` (the agent's instructions), `review-checklist.md` (what to look for) and `review-format.md` (how to write the draft) are written by hand; `vr.mjs` and `ui/` are built.

## Working rules

- Never push or open a pull request unless explicitly asked.
- Don't store project knowledge in tool-specific memory. Put shared knowledge in this repo (`AGENTS.md`, `docs/`) so every tool has it.
