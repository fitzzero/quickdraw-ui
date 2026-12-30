---
paths:
  - "src/engine/**"
  - "src/web/checks.ts"
---

# The engine

- **Two lay out a page, by one rule:** the browser with `src/twin/css.ts`, and the engine with `src/engine/layout.ts`. Whoever changes one changes the other, and `bun run test:browser` says whether they still agree.
- **Where a menu stands at its button, one file says** (`src/engine/beside.ts`). The engine lays out with it, and a page that runs writes the same numbers into the HTML (`src/web/stands.ts`). A browser could find the place by itself, but it stays on the side that it chose last, and the engine can't know which one that is. So it only does that where nothing runs, and on paper (`src/twin/beside.ts`).
- **What code gives a place has a number of its own in the table of places** (`numberPlaced` in `src/engine/page.ts`), behind the boxes that scroll, and what code draws comes after both. So whoever wants to know what scrolls a box asks `scrollerOf`, and never looks up a place in `scrollers`. The picture brings such a box to its place (`viewsIn` in `src/engine/frame.ts`), and its element goes along by `translate` (`src/web/seating.ts`).
- **A table brings along what only it needs** (`src/engine/table-kit.ts`), as a sketch does. The word `table` takes that from `#table-kit`, and in a browser that's `src/web/table-kit.ts`: which boxes are its rows, their rules in the style sheet, what their elements say, and how wide its columns are while the page runs. So a file that every page loads asks `tableKit()`, and in an app without a table nothing comes back. A drawing that comes as a text has no such word. So whoever shows one brings it in with `bringThem`: a board, the page that somebody tries, and a build that writes one.
- **How wide a column is, only `src/engine/columns.ts` says,** for both layouts and for the board: what its head says, or else the widest thing in it. Which box says that, `tellersIn` knows, and a pull on a board changes that one (`src/board/columns.ts`). A browser measures the rows (`src/web/tables.ts`), and then each of them is a grid of its own with the same numbers: with one grid for all, every change would take longer than a picture. In a page as a build writes it, all rows do share one, because nobody has measured anything yet. `browser/same.spec.ts` lays out random tables in all of these ways, and `browser/refilled.spec.ts` changes them while they're open.
- **What only `watch` needs stands behind `/checks`:** `src/engine/checks.ts` for every player, and `src/web/checks.ts` for what only a browser can say. The player calls it and brings nothing of it, so an app that doesn't watch pays nothing. `src/web/loads.test.ts` holds that, too.
- **Shapes count in pixels of the page.** They know neither how many pixels the screen has nor how far somebody zoomed in. Only the table of places does, and only the painter rounds.
