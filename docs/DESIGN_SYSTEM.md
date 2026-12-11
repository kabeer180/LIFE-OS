# Design system: Chronograph

LifeOS is about time: what is due, what is next, how the day is going. The visual language borrows from a dive watch at night: a true black dial, graphite surfaces, a brass hand for the present moment, and luminous paint for what is done. Tokens live in `src/app/globals.css`.

## Colour

Each accent has one meaning. Do not use an accent for decoration.

| Token | Hex | Meaning |
| --- | --- | --- |
| `canvas` | `#000000` | Page background, true black |
| `surface-1` / `-2` / `-3` | `#121316` / `#1a1c20` / `#24262b` | Panels, hovered and selected rows, raised controls |
| `line` / `line-strong` | `#2a2c31` / `#3a3d44` | Dividers and borders |
| `ink-1` … `ink-4` | `#ececee`, `#a3a5ad`, `#8a8c95`, `#81838c` | Primary text, secondary, tertiary, faint |
| `brass` | `#d3b47c` | Attention: the focus pick, the primary action, the "now" hand, active navigation |
| `lume` | `#8fe3cf` | Completion and progress: checked tasks, progress ring, tracked focus |
| `signal` | `#f2786b` | Overdue, exams and deadlines, destructive actions |
| `sky` | `#8ea8f5` | Calendar events |
| `iris` | `#b49cf0` | Knowledge: notes and the second brain, and actions not taken by you |

Text on brass uses `brass-ink` (`#1a1408`, 9.2:1). Every text colour, including the faintest ink and all accents, has at least 4.5:1 contrast on `canvas`, `surface-1` and `surface-2` (WCAG AA for body text).

## Type

One family, **Archivo** (variable, with a width axis), used in two cuts:

- **Wide** (`font-wide`, width 118): display moments only: the greeting, page titles, the focus pick. Light weight at large sizes.
- **Normal width**: everything else, at 13–15px for interface text.
- **Numerals** (`font-numeric`): tabular figures at width 112 for clocks, counts and times, so digits do not jitter as they change.

Sentence case everywhere. No all-caps labels, no monospace labels, no arrows appended to button text, and no middle-dot separators in metadata (use commas).

## Shape and space

- Radii encode hierarchy: controls 7px, panels 12px, overlays (dialogs, palette) 16px.
- Most content sits in lists separated by hairlines rather than in cards. Panels are used for the few things that are a single object: the focus pick, today's progress, the brief, settings sections.
- Content width is capped (960px for module pages) so lines stay readable.

## Signature element: the day ribbon

The Home timeline is the one memorable element. It shows the user's waking hours as a dial strip: past time shaded, events as sky blocks (signal for exams and deadlines), timed deadlines as signal ticks, tracked focus as a lume trace, and a brass hand at the current minute. On first load the hand sweeps from the start of the day to now, once. On narrow screens the ribbon scrolls horizontally and opens with the current time in view.

Everything around it stays quiet.

## Motion

- One page-load moment: the ribbon's hand sweep.
- Otherwise motion only answers an action: dialogs fade in, checkboxes fill, toasts confirm.
- `prefers-reduced-motion` turns the sweep and transitions off.

## Components

`src/components/ui` holds the primitives: `Button` (primary, secondary, ghost, danger, link), `Input`, `Textarea`, `Select`, `Field` with label, hint and error, `Dialog`, `Panel`, `EmptyState`, `Skeleton`, `Kbd`, `PriorityMark` (four-bar signal meter) and `ProgressRing`. Radix provides dialog, alert dialog, dropdown, popover and tabs behaviour; cmdk provides the command palette.

## Writing

- Name things by what they do for the user: "Start focus session", "Export all data as JSON", "Keep it" and "Delete task".
- A confirmation uses the same verb as its button: "Delete task" leads to the toast "Deleted …".
- Empty states say what goes here and offer the action that fills it.
- Errors say what happened and what to do next, without apologising.
- Planned features say which phase brings them. Nothing pretends to work.

## Accessibility

- Visible brass focus ring on every interactive element.
- Keyboard: `C` opens capture (when not typing), `⌘K`/`Ctrl+K` opens the palette, `Esc` closes overlays.
- Checkboxes are real `role="checkbox"` buttons with names; icon buttons have labels; the ribbon has a text summary.
- Landmarks: one `main` per page, a labelled navigation, and headings in order.
