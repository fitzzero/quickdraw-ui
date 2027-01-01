---
paths:
  - "src/engine/**"
  - "src/web/checks.ts"
---

# The engine

Some of these files belong to another part as well:

- Rows that glide, and pictures (`src/engine/{moves,same,slip,frame,face}.ts`): [player.md](player.md)
- Whatever code draws (`src/engine/{sketch,places,round,lights,light-shader}.ts`): [charts.md](charts.md)
- What one hears, larger letters, long fields, and words that stand out (`src/engine/{heard,aloud,grow,around,lines,marks,linked}.ts`): [twin.md](twin.md)
- The two shaders, and `src/engine/flesh.ts`: [looks.md](looks.md)
- How high things stand, and which of them turned (`src/engine/{heights,tilted}.ts`): [board.md](board.md)

- **Two lay out a page, by one rule:** the browser with `src/twin/css.ts`, and the engine with `src/engine/layout.ts`. Whoever changes one changes the other, and `bun run test:browser` says whether they still agree.
- **Where a menu stands at its button, only `src/engine/beside.ts` says.** The engine lays out with it, and a page that runs writes the same numbers into the HTML (`src/web/stands.ts`). A browser stays on the side that it chose last, and the engine can't know which one that is. So a browser only finds the place by itself where nothing runs, and on paper (`src/twin/beside.ts`).
- **How wide a column is, only `src/engine/columns.ts` says,** for both layouts and for the board: what its head says, or else the widest thing in it. Which box says that, `tellersIn` knows, and a pull on a board changes that one (`src/board/columns.ts`). While a page runs, each row is a grid of its own with the same numbers (`src/web/tables.ts`): with one grid for all, every change would take longer than a picture. `browser/same.spec.ts` lays out random tables in all of these ways, and `browser/refilled.spec.ts` changes them while they're open.
- **A table, a choice and a slider bring along what only they need** (`src/engine/{table,choice,slider}-kit.ts`). So a file that every page loads asks `tableKit()`, `choiceKit()` or `sliderKit()`, and in an app without one nothing comes back. Their words in a drawing bring it, and one that comes as a text or as data has no such word. So whoever shows one here calls `bringThem` (`src/web/kits.ts`), or brings just what they need, as a board does (`src/board/kits.ts`). For an app, `writeData` and the doors `/draw/table`, `/draw/choice` and `/draw/slider` do that. Each kit has a door of its own, because a bundler gives a page all used files that its imports can reach: with one door for all, or from `/draw`, each page would load every kit.
- **What scrolls a box, `scrollerOf` says** (`src/engine/page.ts`), and nobody looks up a place in `scrollers`: what code gives a place has a number of its own behind those (`numberPlaced`), and what code draws comes after both.
- **Shapes count in pixels of the page, and only the painter rounds.** How many pixels the screen has and how far somebody zoomed in, only the table of places knows (`src/engine/places.ts`).
- **What only `watch` needs stands behind `/checks`:** `src/engine/checks.ts` for every player, and `src/web/checks.ts` for what only a browser can say. The player calls it and brings nothing of it, so an app that doesn't watch pays nothing. `src/web/loads.test.ts` holds that.
