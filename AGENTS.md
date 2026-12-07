# AGENTS.md

Visual Code Review: a UI that guides a reviewer through a code change step by step.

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
