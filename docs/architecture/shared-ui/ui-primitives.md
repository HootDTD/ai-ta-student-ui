---
doc: shared-ui/ui-primitives
description: Accessible UI primitives (menu, sheet, popover, disclosure, tabs, notices, meters) and primitives.css
owns:
  - components/ui/Menu.tsx
  - components/ui/Popover.tsx
  - components/ui/Sheet.tsx
  - components/ui/Disclosure.tsx
  - components/ui/Fold.tsx
  - components/ui/SegmentedControl.tsx
  - components/ui/ConfirmInline.tsx
  - components/ui/Cards.tsx
  - components/ui/Notice.tsx
  - components/ui/Meter.tsx
  - components/ui/Tally.tsx
  - app/styles/primitives.css
related: [shell/layout-and-design-system, shell/app-chrome, apollo/chat-dock, apollo/report-panel]
last_verified: 2026-12-27
stub: false
---

# UI primitives (`components/ui/`)

All exports are named; all are client components using `framer-motion` where
they animate. Styling lives in `app/styles/primitives.css` (components layer).

## Interface
| Export | Props | Behavior |
|---|---|---|
| `Menu` (+ `MenuItem`) | `label`, `trigger`, `items`, `triggerClassName?` (`t-nav`), `disabled?` | `role="menu"` of `menuitem` buttons with roving tabindex; arrows, Home/End, Escape and outside click close and return focus. Below 680px it renders as a bottom sheet and shows `mobileOnly` items. `MenuItem`: `id`, `label`, `onSelect`, `icon?`, `current?` (`aria-current`), `groupStart?`, `mobileOnly?`. |
| `Popover` | `label`, `trigger`, `children`, `triggerClassName?`, `align?` (`start`/`end`) | Opens on focus/click as a `popover="manual"` group; Escape returns focus; flips/clamps to the viewport on scroll/resize; its clicks do not reach ancestors. Used by the voice bar's options. |
| `Sheet` | `open`, `onClose`, `title`, `side?` (`left`/`right`/`bottom`), `children` | Below 1200px: a native modal `<dialog>` (background inert, focus contained and restored; cancel calls `onClose`). At ≥1200px and side ≠ bottom: an in-layout `<aside class="rail">` (`rail rail--side` for right) inside a `.rail-clip` column whose width animates 0 ↔ auto (`DUR.rail`, `EASE.out`, content clipped and anchored to its outer edge) so open/close is one movement; no animation on first mount; closed renders nothing. |
| `Disclosure` | `summary`, `children`, `defaultOpen?`, `open?`, `onOpenChange?`, `landmark?` | Button summary (`aria-expanded`, `+` mark) and a `role="region"` panel that is `inert` while closed; `landmark={false}` makes it a group, for one that repeats down a page. |
| `Fold` | `open`, `children` | Opens and closes its content by height (`DUR.fold`), or by opacity with reduced motion. Its content stays mounted until it is closed. |
| `SegmentedControl<T>` | `label`, `options`, `value`, `onChange`, `children` | `tablist` of `tab`s; arrows activate, Home/End jump; one `tabpanel` holds `children`. |
| `ConfirmInline` | `question`, `confirmLabel`, `cancelLabel`, `onConfirm`, `onCancel`, `returnFocusRef?` | Inline `role="alertdialog"`; the safe (cancel) button gets focus. On close, focus goes back to `returnFocusRef` or the opener, unless something else already holds it. |
| `Notice` | `children`, `tone?` (`neutral`/`danger`/`warning`/`success`), `label?`, `title?`, `role?` | `.notice.fold[data-tone]` that folds in/out; wrap in `AnimatePresence` for exits; pass `role` explicitly to announce. |
| | | `fold={false}` skips its own fold so a caller can fold a wrapper (ConfirmInline does; the Hoot rail folds row and confirm across each other). |
| `CardGrid`, `Card` | `Card`: `title`, `meta?`, `footer?`, `current?`, `onOpen` | `ul.cards` of tonal `li.card`s. The title is a `<button>` stretched over the whole card (`onOpen`); `footer` sits above that target (text or its own link); `current` adds `aria-current` and the 8px ink square at the foot. Used by the Hoot Courses view and Apollo's course / concept pages. |
| `Meter` | `value`, `max?` (100), and `label` **or** `decorative: true` | Labelled `role="progressbar"`, or `aria-hidden` with no numeric ARIA when decorative. |
| `Tally` | `addressed`, `total` | Nothing for 0 total; a tick per topic up to 12 (`role="progressbar"`, "Topics addressed"); above 12 a labelled `Meter`. |

## primitives.css classes
`.btn(--sm,--block) .link(--ui,--strong,--chrome) .icon-btn(--sm) .actions
.field* .input .textarea .counter .seg* .menu-anchor .menu .menu__item
.popover .sheet(--left,--right,--bottom) .sheet__head .dialog .confirm*
.notice* .rows .row .row__label .row__body .band .disclosure* .meter*
.tally .chip .mark .cards .card*`. State hooks: `aria-busy/invalid/selected/expanded/current`,
`disabled`, `data-tone`, `data-open`, `data-over`, `data-addressed`,
`data-group-start`. `.chip[data-grade]` takes a `bandColorKey` value;
`.mark` takes `data-status=covered|partial|missing|unprobed` or
`data-conf=high|mid|low` and must be paired with an accessible word.

## Invariants & gotchas
- `Meter` with `decorative` is the only way to draw a grade-adjacent bar: it
  leaks no number through ARIA. XP, mastery and coverage use the labelled form.
- `Sheet` closed on wide screens is unmounted, not hidden; consumers must not
  rely on its DOM persisting.
- `sheetIsModal()` (exported from `Sheet.tsx`) reports whether a side sheet is
  currently a modal dialog rather than an in-layout rail. Call it from event
  handlers only (it reads `matchMedia`); owners use it to close on selection in
  sheet mode while leaving the in-layout rail open.
- Menu items have no per-item `aria-label`; the visible `label` is the name.
