# Design

How the skills' browser pages look. The tokens live in `src/ui/styles.css`
as Tailwind theme variables; this file explains what they are for. Read it
before UI work, and keep the two in step when you change either.

## Rules

- **Tokens only.** `styles.css` removes Tailwind's default colors
  (`--color-*: initial`), so a class like `bg-blue-500` does not exist. Pick
  from the tokens below; add a token only when none fits, and describe it
  here.
- **One look across skills.** Every skill's page uses this palette, type
  scale and these component patterns. Don't bring in another design system
  or a component library with its own styling.
- **Dark, but never black.** Pages are a dark charcoal gray with light,
  slightly warm gray text. Moonstone blue marks what the reviewer can do next
  (primary buttons, focus rings); peach marks what needs attention (risks).
  Don't use either for decoration.
- **Readable first.** Body and secondary text keep a contrast of at least
  7:1 against the page (WCAG AAA), faint hints at least 4.5:1. Check new text
  colors against `canvas` and `surface`.
- **Dense, not cramped.** Reviewers should see the whole change at a glance:
  small type, tight spacing, tiles instead of long sections. The overview's
  top part (progress, title, the four tiles) fits a 1280×800 screen.
- **Quiet motion.** Animations are short and only show that something
  appeared or changed. All of them switch off, or hold still, under
  `prefers-reduced-motion`.

## Color

### Surfaces

| Token | Use |
|---|---|
| `canvas` | Page background, dark charcoal gray (`#262a29`) |
| `surface` | Cards, tiles, panels, the diff, the selected tab; a step lighter than `canvas` |
| `surface-soft` | Quiet blocks inside a page: summaries, the chat input, hovered rows |
| `surface-chip` | Fill of small option buttons and the "consider" severity chip |
| `surface-toggle`, `surface-segment` | The tab track and a hovered tab |
| `surface-stone`, `surface-mist` | Neutral label tones |
| `graphite` | Dot of the neutral label tone |
| `tint-slate` | Deep blue fill (Police Blue) for renamed files and one label tone |
| `surface-sand`, `surface-dark`, `tint-warm` | Spare: defined, not used yet |

### Text

| Token | Use |
|---|---|
| `ink` | Body text, a light warm gray |
| `ink-heading`, `ink-display` | Headings, nearly white |
| `ink-soft`, `ink-muted`, `ink-faint` | Secondary text, captions, disabled hints, in falling contrast |
| `ink-option`, `ink-chip` | Unselected tabs and option buttons |
| `ink-warm` | Light peach text on warm tints, such as risk text and notes on `badge-blush` |
| `ink-slate` | Light blue text on `tint-slate` |

### Action and attention

| Token | Use |
|---|---|
| `primary`, `on-primary` | Primary buttons and focus outlines in moonstone blue, with dark text |
| `primary-deep` | Hovered primary button, a lighter blue |
| `accent-ember` | Peach: risk labels, the "critical" chip, mono labels that need attention |
| `accent-coral`, `accent-peach`, `accent-apricot` | Warm dots, rings and fills of chips; frames around highlighted code |
| `badge-blush` | Dark warm fill of risk badges and warm notes; also the text selection color |

### Lines

`hairline` divides parts of a page. `hairline-chip`, `-filter`, `-card` and
`-cool` are the borders and rings of chips and labels in the matching tone;
`hairline-soft` is spare.

### Diff

`diff-add` / `diff-del` tint changed rows, `diff-*-gutter` the line-number
column, `diff-*-ink` the `+`/`−` markers and the change counts. These are the
only greens and reds in the palette, muted to sit on the dark page. Code uses
Shiki's GitHub Dark colors (`--shiki-dark` on every token).

## Type

Inter (variable) for text and JetBrains Mono for code, file paths, chips and
small labels, both loaded from Fontsource in `src/ui/main.tsx` (SIL Open Font
License). Both are built for reading on screens, with tall lowercase letters.
Inter turns on its slashed zero and tailed `l` (`cv05`, `zero`), so `0/O` and
`l/I/1` are easy to tell apart. Don't use condensed fonts: narrow letters crowd
and slow down reading. Headings are set with slightly negative letter spacing.

| Token | Size / line height | Use |
|---|---|---|
| `text-heading` | 24 / 30, −0.5px | Page title of the overview |
| `text-heading-sm` | 17 / 22, −0.2px | Step title, section titles |
| `text-name` | 15 / 20, −0.1px | Panel titles, such as the chat |
| `text-lead` | 15 / 22 | Lead paragraphs |
| `text-body` | 13 / 19 | Running text: summary, motivation, what and why of a step |
| `text-button` | 12.5 / 17 | Buttons and tabs |
| `text-nav` | 12.5 / 17 | Spare, for navigation links |
| `text-small` | 12 / 17 | Notes, risk text, before/after, step descriptions |
| `text-caption` | 11 / 15 | Label chips, line numbers, metadata, the tour's step bar |
| `text-eyebrow` | 10.5 / 13, +1.1px | Small mono labels above sections, upper case |
| `text-micro` | 9 / 9 | Only the count inside the 14px open-points circle |

**Sizes come only from these tokens.** Don't write one-off sizes such as
`text-[11px]` or `tracking-[1.3px]` in components: change a token here and in
`styles.css`, or add one, so every screen stays consistent. Overriding the line
height (`leading-none`) for a chip or badge is fine.

## Shape and depth

- **Radius:** `rounded-sm` (6px) for chips and small buttons, `rounded-md`
  (8px) for buttons and tabs, `rounded-lg` (16px) for inner panels,
  `rounded-xl` (20px) for tiles, code blocks and the progress bar,
  `rounded-xxl` (24px) for the large page cards.
- **Depth:** pages are flat. Separation comes from fills and hairlines, not
  shadows. The one shadow, `shadow-ring`, is a thin inset ring that marks a
  selected tab or step.

## Components

- **Primary button:** `primary` fill, white `text-button`, `rounded-md`,
  dark `on-primary` text, 32–38px high, `primary-deep` on hover, 40% opacity
  when disabled.
- **Tabs:** a `surface-toggle` track with 32px tabs; the selected tab is
  raised on `surface` with `shadow-ring`. Arrow keys move between tabs.
- **Option buttons** (approve, comment, ask): 27px chips on `surface-chip`
  with a `hairline-chip` border.
- **Severity chips:** mono `text-caption`; critical is solid `accent-ember`,
  required is white with an ember ring, consider is grey.
- **Labels:** the UI gives each label a tone from a fixed list in
  `src/ui/labels.ts`, in order of appearance. Dense places (the overview, the
  step timeline) use the small chip size.
- **Overview tiles:** `surface` tiles with a `hairline` border, `rounded-xl`,
  in a 2×2 grid: Summary | Motivation, then What changed with Affected areas |
  Risks. Each part is a mono label with its content right below.
- **Risk rows:** no boxes; severity chip, where the risk is and "Open the
  step" on one line, the text below, rows split by hairlines. The risks of
  the whole change sit in a judged part with the same options as a step's
  risks: Acknowledged, Comment, Ask the agent. That part sits by its most
  severe risk, so critical step risks stay above it.
- **Mono labels:** `font-mono text-eyebrow uppercase`, in `ink-muted`, or
  `accent-ember` when they point at a risk.

## Motion

| Token | What it does |
|---|---|
| `animate-rise` | Cards fade in and rise 8px (420ms) |
| `animate-fade` | Plain fade in (240ms) |
| `animate-slide-in` | The chat panel slides in from the right (220ms) |
| `animate-spotlight` | A picked code block pulses twice and fades (3.2s) |
| `animate-check-pop`, `animate-check-draw` | The circle and checkmark of an approved part |

Under reduced motion, all of these are off except the spotlight, which stays
lit for a moment instead of pulsing.
