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
- **Calm by default, orange for action.** Pages are mostly warm off-white
  and near-black text. Orange marks what the reviewer can do next (primary
  buttons, focus rings) and what needs attention (risks). Don't use it for
  decoration.
- **Quiet motion.** Animations are short and only show that something
  appeared or changed. All of them switch off, or hold still, under
  `prefers-reduced-motion`.

## Color

### Surfaces

| Token | Use |
|---|---|
| `canvas` | Page background, a warm off-white |
| `surface` | Cards, panels, the diff, the selected tab |
| `surface-soft` | Quiet blocks inside a page: summaries, the chat input, hovered rows |
| `surface-chip` | Fill of small option buttons and the "consider" severity chip |
| `surface-toggle`, `surface-segment` | The tab track and a hovered tab |
| `surface-stone`, `surface-mist` | Neutral label tones |
| `graphite` | Dot of the neutral label tone |
| `tint-slate` | Pale blue-grey fill for renamed files and one label tone |
| `surface-sand`, `surface-dark`, `tint-warm` | Spare: defined, not used yet |

### Text

| Token | Use |
|---|---|
| `ink` | Body text |
| `ink-heading`, `ink-display` | Headings |
| `ink-soft`, `ink-muted`, `ink-faint` | Secondary text, captions, disabled hints, in falling contrast |
| `ink-option`, `ink-chip` | Unselected tabs and option buttons |
| `ink-warm` | Dark brown text on warm tints, such as risk text and notes on a blush background |
| `ink-slate` | Dark blue text on `tint-slate` |

### Orange

| Token | Use |
|---|---|
| `primary`, `on-primary` | Primary buttons and focus outlines, with white text |
| `primary-deep` | Hovered primary button |
| `accent-ember` | Risk text, the "critical" chip, mono labels that need attention |
| `accent-coral`, `accent-peach`, `accent-apricot` | Rings and dots on warm chips; frames around highlighted code |
| `badge-blush` | Light fill of risk badges and warm notes; also the text selection color |

### Lines

`hairline` divides parts of a page. `hairline-chip`, `-filter`, `-card` and
`-cool` are the borders and rings of chips and labels in the matching tone;
`hairline-soft` is spare.

### Diff

`diff-add` / `diff-del` tint changed rows, `diff-*-gutter` the line-number
column, `diff-*-ink` the `+`/`−` markers and the change counts. These are the
only greens and reds in the palette.

## Type

Inter (variable) for text and JetBrains Mono for code, file paths, chips and
small labels, both loaded from Fontsource in `src/ui/main.tsx`. Larger sizes
are set with negative letter spacing so headings stay tight.

| Token | Size / line height | Use |
|---|---|---|
| `text-heading` | 48 / 48, −2.88px | Page title of the overview |
| `text-heading-sm` | 32 / 40, −1.28px | Step and section titles |
| `text-name` | 20 / 28, −0.4px | Panel titles, such as the chat |
| `text-lead` | 18 / 27 | The summary paragraph |
| `text-body` | 16 / 24, −0.32px | Running text |
| `text-button` | 14 / 20, −0.28px | Buttons and tabs |
| `text-nav` | 14 / 20 | Spare, for navigation links |
| `text-small` | 13 / 19.5 | Notes, risk text, options |
| `text-caption` | 12 / 18 | Chips, line numbers, metadata |
| `text-eyebrow` | 13 / 16, +1.56px | Small mono labels above sections, upper case |

## Shape and depth

- **Radius:** `rounded-sm` (6px) for chips and small buttons, `rounded-md`
  (8px) for buttons and tabs, `rounded-lg` (16px) for inner panels,
  `rounded-xl` (20px) for code blocks and the progress card, `rounded-xxl`
  (24px) for the large page cards.
- **Depth:** pages are flat. Separation comes from fills and hairlines, not
  shadows. The one shadow, `shadow-ring`, is a thin inset ring that marks a
  selected tab or step.

## Components

- **Primary button:** `primary` fill, white `text-button`, `rounded-md`,
  34–38px high, `primary-deep` on hover, 40% opacity when disabled.
- **Tabs:** a `surface-toggle` track with 32px tabs; the selected tab is
  white with `shadow-ring`. Arrow keys move between tabs.
- **Option buttons** (approve, comment, ask): 27px chips on `surface-chip`
  with a `hairline-chip` border.
- **Severity chips:** mono `text-caption`; critical is solid `accent-ember`,
  required is white with an ember ring, consider is grey.
- **Labels:** the UI gives each label a tone from a fixed list in
  `src/ui/labels.ts`, in order of appearance.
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
