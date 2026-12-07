# Design

This is the visual system behind the To-Do app. It is written from the code in `src/app/globals.css`,
`src/components/ui/styles.ts` and the components that use them.

## Concept: the daybook

The app is a record of commitments. Its look borrows from a printed daybook: cool ledger paper,
ruled rows, serif dates and titles, and figures that line up in columns. Nothing is a floating card
unless it is a menu, toast, sheet or modal.

One element carries the personality: **the progress rule**. A task's progress is a thin ink line under
its title. Completed tasks are struck through. Nothing else in the list is decorative.

## Colour

All colours are CSS variables, so dark mode is one block of overrides. Components never use raw hex values.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#edf0f2` | `#0e131a` | Page background |
| `--paper-2` | `#e1e6eb` | `#18212c` | Hover and quiet fills |
| `--surface` | `#f9fafb` | `#141c26` | Panels, inputs, menus, sheets |
| `--ink` | `#16202c` | `#e6ebf2` | Primary text (14:1 on paper) |
| `--muted` | `#55606e` | `#9aa6b5` | Secondary text and meta (5.4:1 on paper, light) |
| `--rule` | `#d2d9e1` | `#283342` | Hairlines between rows and panel edges (decorative, 1.4:1 on surface) |
| `--edge` | `#7b8592` | `#6f7d8e` | Control edges: inputs, outline buttons, checkbox rings (3.6:1 and 4.1:1 on surface, meets WCAG 1.4.11) |
| `--accent` | `#2148b8` | `#8db0ff` | Primary actions, links, focus, progress fill (7.5:1 on surface light, 8.0:1 dark) |
| `--accent-hover` | `#1a3b9a` | `#aac5ff` | Hover on accent |
| `--accent-soft` | `#dde5f7` | `#1b2b4d` | Selected states |
| `--on-accent` | `#ffffff` | `#07142e` | Text on accent |
| `--danger` | `#b42318` | `#ff8a7a` | Overdue and destructive actions only (6.3:1 and 7.5:1 on surface) |

Rules:
- Accent is ink blue. It marks what to act on, not what is decorative.
- Danger is reserved for overdue work and destructive actions. Do not use it for emphasis.
- Contrast figures are for body text. Check any new token against both `--paper` and `--surface`.
- Why ink blue: it was the strongest of five candidates tested on the same neutrals (teal, indigo, ink green, oxblood). Oxblood is too close to the danger red, green and teal fall below 6:1 in light mode, and indigo reads as generic SaaS. Ink blue keeps the contrast margin and the daybook feel.
- Decorative lines use `--rule`. Anything a user must see to operate (an edge, a control, a focus ring) uses `--edge` or `--accent`.

The theme colour in `src/app/layout.tsx` must match `--paper` in each mode.

## Type

| Role | Family | Where |
|---|---|---|
| Display | Newsreader (`--font-display`) | Page titles, dates, the wordmark, the landing headline |
| Interface | IBM Plex Sans (`--font-sans`) | Everything else |

Figures that line up (times, counts, percentages) use `tabular-nums`. Titles use sentence case.

Scale (rem): 0.75 meta, 0.875 body and controls, 1 section headings, 1.5 to 2.25 page titles,
3 to 3.75 landing headline. Serif body text is not used.

## Shape

- **Radius:** controls and panels use 4px (`rounded-sm`). Floating layers (menus, toasts, the invitation
  bell) use 6px (`rounded-md`). Nothing uses larger radii. Pills are used only for tag chips.
- **Shadow:** only floating layers (menus, toasts, sheets, modals) have a shadow. Rows and panels separate
  with hairlines, not shadows.
- **Borders:** the lists use hairlines between rows, not boxes around them.

## Layout

- Text is left-aligned. Centred layouts are used only for empty states and the auth card.
- Line length stays under about 80 characters for body text (`max-w-md` or `max-w-prose` on paragraphs).
- The app shell is a sidebar plus content on desktop, and a drawer on phones. Views are single columns.

## Motion

- One orchestrated moment: on the landing page the headline and example list settle in on load. Auth and
  404 pages have one short entrance each.
- Motion that answers an action (a sheet opening, a toast) is allowed. Hover transitions are colour only.
- Everything motion-related sits under `prefers-reduced-motion: no-preference`. Reduced-motion users get
  static pages.

## Writing

- Buttons say what they do: "Save changes", not "Submit".
- Errors say what went wrong and how to fix it, and do not apologise.
- Empty states invite the next action.
- Avoid template tells: all-caps eyebrow labels, middle dots between phrases ("A · B"), arrows after
  links, and "WORD: fragment" labels. Use commas, or a second sentence.

## Accessibility baseline

- Visible focus on every interactive element (`focus-visible:outline-accent`).
- Checkboxes, buttons and inputs have labels. Icons used as decoration are `aria-hidden`.
- Colour is never the only signal: overdue text says "Overdue", and completed tasks are struck through.
- Touch-target sizes have not been audited on phones yet.

## Checklist for a new screen

1. Uses only tokens, no raw colours.
2. Uses `cardClass`, `btnPrimary`, `btnSecondary`, `inputClass` from `src/components/ui/styles.ts`.
3. Lists are ruled rows. No boxes inside boxes.
4. Radius is 4px or 6px; shadow only on floating layers.
5. No all-caps labels, middle dots or arrows in text.
6. Works in dark mode and under reduced motion.
