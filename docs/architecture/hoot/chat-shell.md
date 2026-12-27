---
doc: hoot/chat-shell
description: Hoot home layout shell, sidebar (courses + recents), Courses and Chats views and staged thinking body, plus hoot.css
owns:
  - components/hoot/HootShell.tsx
  - components/hoot/HootHistoryRail.tsx
  - components/hoot/HootCourses.tsx
  - components/hoot/HootChats.tsx
  - components/hoot/HootThinking.tsx
  - app/styles/hoot.css
related: [hoot/chat-home-page, shared-ui/chat-kit, shared-ui/ui-primitives, shared-ui/wait-line]
last_verified: 2026-12-27
stub: false
---

# Hoot chat shell pieces

Presentation-only parts extracted from `app/page.tsx`; the page keeps all
state, SSE handling and handlers.

## Interface
- **`HootShell({ topBar, rail, railOpen, onCloseRail, scrollerRef, onScroll?,
  children, overlay?, dock? })`** — `.shell.hoot` grid: a rail slot whose
  `ui/Sheet side="left"` (title "Courses and chats") is an in-layout column at
  ≥1200px and a left sheet below; `<main class="main">` = `topBar`, `.scroller` (ref + scroll
  handler for follow mode) wrapping `.folio`, and a `.dock` whose
  `.folio.dock__inner` holds `overlay` then `dock`. No `dock` (Courses / Chats
  view) ⇒ no `.dock` at all.
- **`HootHistoryRail({ classes, chats, currentClassId, currentChatId, view,
  loading, classesLoading, loadingChatId, onNewChat, onOpenChats(classId |
  null), onOpenCourses, onTeachApollo?, onSelectClass(classId),
  onLoadChat(chatId), onDeleteChat })`** — "Courses and chats", built from
  the `shell/SideNav` kit ([app-chrome.md](../shell/app-chrome.md)):
  1. actions: "New chat" (current course; disabled with none), "Chats" and
     "Courses" (`aria-current="page"` while `view` is theirs), "Teach Apollo"
     (only when `onTeachApollo` is passed);
  2. "Your courses": one row per course, the current one `aria-current`;
  3. "Recents": the **current course's** 10 newest chats (`RECENT`), title
     only; the open chat is `aria-current` in chat view; a delete icon over
     the row's right end (hover/focus reveal) opens `ui/ConfirmInline`; past
     the cap a "View all N" link calls `onOpenChats(currentClassId)`.
  Notes: "Loading courses…", "Loading chats…", "No chats yet". Exports
  `HootChatSummary` (carries `search_space_id`).
- **`HootCourses({ classes, chatCounts, currentClassId, loading, onSelect,
  onOpenChats(classId) })`** — the Courses view: `h1` "Courses" and a grid of
  `ui/Cards`. The card opens the chatbot (`onSelect`); its footer is the
  "N chats" link (`onOpenChats`; plain "No chats yet" at zero).
- **`HootChats({ classes, chats, filterClassId, onFilterChange, currentChatId,
  loading, loadingChatId, onLoadChat(chatId, classId) })`** — the Chats view:
  `h1` "Chats", a title search (`input.input`, local state), a `ui/Menu`
  course filter ("All courses" + each course), a `role="status"` count line,
  then one group per course (course order, API order within) of hairline rows
  (title + relative time). Search keeps the grouping; courses with no match
  drop out. No delete here (the rail has it).
- **`HootThinking({ message, stages, work? })`** — `aria-hidden` wait body: rolling
  sentence (`...` → `…`) + `StageTrail`; with `work`, "Still working" after 20 s. `HOOT_STAGE_WORDS` maps SSE
  `status.stage` → trail word (understanding →
  "Reading", vision → "Reading images", retrieving →
  "Searching", analyzing → "Analyzing", formatting → "Preparing"); unknown
  stages add nothing. The page appends "Writing" on the first token.

## Invariants & gotchas
- `.jump-latest` needs `z-index: 2`: a citation number's tap overlay
  (`.cite > button::before`, `shell.css`, `z-index: 1`) would otherwise take the
  click when the number is scrolled under "Jump to latest".
- `.hoot .scroller` is positioned: `MathMarkdown` ends an answer that has footnotes with a visually
  hidden, absolutely positioned heading, which would otherwise lengthen the document and let the
  whole shell scroll off the screen.
- `.hoot .transcript` clips downwards: rows slide into place by a transform, and its overflow would lengthen
  the scroller for a moment, move the end that follow mode pins to and stop the following.
- `HootThinking` is visual only; the page's `Transcript` `status` carries the
  announcement.
- Fold state of "Your courses" / "Recents" persists under
  `hoot_rail_folded_v1` (`useSideNavFolds`).
- `hoot.css` keeps only the chat row (`.hoot-rail__row`, delete over the
  row's right end) and the Courses / Chats page layout; rows and cards are
  styled by `shell.css` (`.sidenav*`) and `primitives.css` (`.cards`).
- Rail visibility follows the page's `sidebarOpen` (open by default at
  ≥1200px, closed below). Any rail action closes it only while it is a modal
  sheet (`sheetIsModal()`, below 1200px); as the in-layout column it stays open
  until the top-bar sidebar button is pressed.
