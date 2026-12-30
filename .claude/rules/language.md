---
paths:
  - "src/bones/**"
  - "src/draw/**"
  - "src/code/**"
  - "drawings/**"
  - "glance/**"
  - "kept/**"
  - "scripts/keep*"
---

# The language

- **A stored board says which words it can have in it** (`KNOWS` in `src/board/stored.ts`), so an older version leaves it alone and never stores it without them. Whoever adds a word, a kind of change or a field of a remark raises it: [kept/README.md](../../kept/README.md) has the three steps, and `scripts/keep.test.ts` asks for them.
- **A name comes back from the short text as somebody has written it.** Which signs in it would be read as something else, only `src/bones/names.ts` says, for whoever writes one and for whoever reads it.
- **What is worked out once for a page comes from `remembered`** (`src/bones/remembered.ts`), and never from a `WeakMap` of its own. A server keeps old drawings for hundreds of strokes, and only lets go of the lists that it can find there: they take twenty times what the drawings do. What a board takes, `src/board/weight.ts` says, and `src/board/weight.test.ts` measures it.
- **A change makes its page anew, and a stroke can have hundreds of them. So whoever wants one or two boxes lists none of the others.** `entryAt`, `entriesIn`, `fits` and `onPage(page).those` find them (`src/bones/on-page.ts`). A list that is only worth it for a page that stays comes from `afterFew`, and whoever makes a page anew says so with `renewed`: that way, a change costs its own page, and never the board. In all of these, a box has one and the same `Entry`, because `src/bones/resolve.ts` compares them. `src/board/limits.test.ts` is red when a stroke lists its page for each change.
- **A drawing file** holds its imports and `export default drawing({ ... })`, nothing else. No remarks either: the next tool that writes the file would drop them.
- **What a field takes has the names of the standards,** and one table has all of it (`src/bones/takes.ts`): what HTML and schema.org call it, and which keys a phone shows. Both notations, the HTML and the board's editor ask there. So one more word is one more line, and one in the table of `docs/drawing.md`. `takes.test.ts` has the lists of both standards.
- **Which field a text is for, only `FieldFinder` says** (`src/bones/field-finder.ts`): the nearest one that is called so. A drawing can have thousands of such texts, and anybody can send one. So whoever reads or writes it makes one finder for all of them, and that looks for each name once. `field-finder.test.ts` holds it against the clock.
- **That something is wrong is a state of the field, and never of the box around it.** Whether a text says so, only `isMistake` knows (`src/bones/tree.ts`). `statesOf` leaves that out, and `saidStates` has all that a box says. So whoever takes `for` away from a text says `forNobody`, or it would wait for a state that nobody knows.
