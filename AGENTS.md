# AGENTS.md

Visual Agent Skills: agent skills with a browser UI on one shared runtime (`src/runtime/`, `src/sdk/`). The first skill is Visual Code Review (`src/review/`, `skills/visual-review/`): a UI that guides a reviewer through a code change step by step.

## Design system

- `docs/design.md` is the **reference for visual design**: the palette, type scale, radii, motion and component patterns, as defined in `src/ui/styles.css`. Read it before any UI work, and update it when you add or change a token.
- **Use only this one design.** Use only the theme tokens (Tailwind's default colors are removed), and don't add other design systems or styled component libraries.
- **Fonts:** **Inter** for text, with the negative tracking of the type scale, and **JetBrains Mono** for code and small mono labels.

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
- `npm run record:demos [-- <name> ...]`: build, then record the README's GIFs (`overview`, `risks`, `tour`, `chat`) into `docs/media/` from the sample review (Chrome and ffmpeg). Run it after UI changes that show in them.
- `npm run vr -- <command>`: run the built `vr` command (`build`, `serve`, `status`, `stop`, `wait`, `answer`, `help`); run it inside the repository whose branch you review

Before committing, run `npm run lint && npm run typecheck && npm test`, and `npm run test:e2e` after UI changes. After changing anything in `src/`, run `npm run build:skill` and commit the rebuilt `skills/visual-review/` with it.

## Project docs

- `docs/decisions.md`: architecture and stack decisions. Read it before structural changes.
- `docs/design.md`: the visual design (tokens and component patterns).
- `docs/roadmap.md`: ideas, open points and planned features.
- `wireframe/`: wireframes of the UI screens.
- `skills/visual-review/`: the skill users install. `SKILL.md` (the agent's instructions), `review-checklist.md` (what to look for) and `review-format.md` (how to write the draft) are written by hand; `vr.mjs`, `ui/` and `THIRD-PARTY-NOTICES.md` are built (the notices by `scripts/third-party-notices.mjs`, from the production dependencies and the Shiki grammars and themes the UI loads).

## Working rules

- Never push or open a pull request unless explicitly asked.
- Don't store project knowledge in tool-specific memory. Put shared knowledge in this repo (`AGENTS.md`, `docs/`) so every tool has it.
