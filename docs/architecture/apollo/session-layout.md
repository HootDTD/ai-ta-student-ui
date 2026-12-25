---
doc: apollo/session-layout
description: apollo-layout.css, the two-pane Apollo session grid and the problem pane
owns:
  - app/styles/apollo-layout.css
related: [apollo/session-page, apollo/problem-panel, apollo/chat-dock, apollo/tutor-chat, shell/layout-and-design-system]
last_verified: 2026-12-24
stub: false
---

# Apollo session layout

One stylesheet for every level (grid, problem pane, type scale, composer), imported after the other Apollo sheets. Every
rule is scoped under `.apollo-session` or `.apollo-browse`, so Hoot and the
progress page are untouched.

## Interface
`.shell.apollo-session > .main.apollo-main` holds the top bar,
`.apollo-problem` and `.apollo-stage-wrap`.

| Window | Layout |
|---|---|
| 960px and wider, or 840px and wider when 600px high or less | problem pane `clamp(320px, 30%, 560px)` left, conversation right |
| anything narrower | one pane; the problem is a 44px bar, opening in the transcript's place |
| above 1920px | the frame is capped at 1920px and centred |

`.composer__room` holds the Enter-key sentence: a size container, so the words
show only from 270px of free row, and it is gone under 680px and on coarse
pointers. Send keeps `margin-left: auto`.

The document never scrolls: the problem pane, the step list, the transcript and
the composer's textarea each scroll on their own. The top bar is 44px.

## Type
Body 15px (textarea 16px on coarse pointers, or iOS zooms), mono labels and
chrome 13px, nothing below 13px except KaTeX script levels and the 12px cite
numeral. The shared roles (`type.css`, `prose.css`, `composer.css`,
`primitives.css`) are overridden here under `.apollo-session`, never edited.
Prose lines stop at `--measure` (640px) inside a column up to 920px; tables and
display maths use the whole bubble, with an edge shadow where they still
overflow (`--bubble-bg` names the surface for the cover).

## Invariants & gotchas
- The two media queries are exact opposites; change them together.
- In a short window the problem pane is a flex column, not a grid: the step
  list gives way first (down to 88px, 72px at 600px high or less) and only when
  the statement needs the room.
- `math.css` is unlayered, so display-maths spacing is overridden here with
  `!important`.
- On touch, a citation number's hit area is -6px sideways: wider covers the
  number beside it and opens the wrong source.
- Open on narrow, the transcript is collapsed with `height: 0; visibility:
  hidden`, not `display: none`, so it keeps its scroll position.
- The shell's height is `var(--apollo-h, 100dvh)`; `SessionShell` sets
  `--apollo-h` for coarse pointers when the keyboard covers the page. Write any
  viewport-height cap inside the session as a fraction of it.
- The conversation column is `--folio` re-declared on `.apollo-stage-wrap`, not
  on the shell, so the loading, error and ended notes keep the site's column.
- A citation's note keeps the rule `.cite .popover { line-height: 1.4 }`: `.cite`
  itself has line-height 0.
- No new container query context on the conversation pane: `.popover` and
  `.sheet` are `position: fixed`.

## Related
- [session-page.md](session-page.md), [problem-panel.md](problem-panel.md),
  [chat-dock.md](chat-dock.md).
