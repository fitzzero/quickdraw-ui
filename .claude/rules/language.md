---
paths:
  - "src/bones/**"
  - "src/draw/**"
  - "src/code/**"
  - "glance/**"
  - "kept/**"
  - "scripts/keep*"
---

# The language

What each word means stands in [docs/drawing.md](../../docs/drawing.md), and the same as short text in [docs/short-text.md](../../docs/short-text.md). A new word goes through [the glance test](../../glance/README.md) first.

- **A new word raises `KNOWS`** (`src/board/stored.ts`), and so does a new kind of change or a new field of a remark. A stored board carries that number, so an older version leaves it alone, and never stores it without them. [kept/README.md](../../kept/README.md) has the three steps, and `scripts/keep.test.ts` asks for them. Raise it also when something can be a name that couldn't until now: no test sees that.
- **A name comes back from the short text as somebody has written it.** Which signs in it would be read as something else, only `src/bones/names.ts` says, for whoever writes one and for whoever reads it.
- **What is worked out once for a page, such as where each of its boxes is, comes from `remembered`** (`src/bones/remembered.ts`), and never from a `WeakMap` of its own. A server keeps old drawings for hundreds of strokes, and only lets go of the lists that it can find there: they take twenty times what the drawings do. `src/board/weight.test.ts` measures it.
- **A stroke can have hundreds of changes, and each of them makes its page anew. So whoever wants one or two boxes lists none of the others.** `entryAt`, `entriesIn` and `fits` find them (`src/bones/address.ts`), and `onPage(page).those` (`src/bones/on-page.ts`). A list that is only worth it for a page that stays comes from `afterFew`, and whoever makes a page anew says so with `renewed` (both in `src/bones/remembered.ts`). In all of these, a box has one and the same `Entry`, because `src/bones/resolve.ts` compares them. `src/board/limits.test.ts` is red when a stroke lists its page for each change.
- **Which field a text is for, only `FieldFinder` says** (`src/bones/field-finder.ts`): the nearest one that is called so. Anybody can send a drawing with thousands of such texts. So whoever reads or writes one makes a single finder for all of them, and that looks for each name once. `src/bones/field-finder.test.ts` holds it against the clock.
- **What one sees in a box is not all that is written in it.** A page can show a part always in one state (`as`), and then the boxes of another one are never there. So whoever goes through a box, or asks which parts a page shows, asks `src/bones/shown-as.ts`, and never `insideOf` alone. That goes for the engine, a board and the lab as well. And a menu whose button is never there isn't there either, so whoever says what one can open asks `src/engine/lost.ts`.
- **That something is wrong is a state of the field, and never of the box around it.** Whether a text says so, only `isMistake` knows (`src/bones/tree.ts`). `statesOf` leaves that out, and `saidStates` has all that a box says. So whoever takes `for` away from a text says `forNobody` (`src/bones/fields.ts`), or it would wait for a state that nobody knows.
