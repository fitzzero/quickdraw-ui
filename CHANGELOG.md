# Changelog

What changes for an app that uses this package, the newest first.

## [Unreleased]

- **A drawing has a short text, for boards and for agents.** `writeText(tree)` writes one line a box, and `readText(text)` reads it back without losing anything. It never throws: every mistake has its line, and everything else is still read. Both are in `@fitzzero/quickdraw-ui/bones`, together with `PAGE`, which explains the text to an agent on one page, and `equal`, which compares two drawings.
- **Small changes that can be taken back.** `change(tree, changes)` takes them as lines, such as `add Print: button, after Question`, or as data. Lines that are indented below an `add` are what is inside the new box, and all of it is one change. For each change the answer has a sentence about what it did, the change as it was done, and what takes it back. A change costs its own page, however big the drawing is, and every box that it doesn't touch stays the same object.
- **From one box to another there is one arrow, and on each side a box stands beside one other box.** A second arrow and a second `rightOf` are mistakes in a drawing now, because nobody could tell which of the two counts. Where one of several places can't be, only that one is left out.
- `entries(tree)` lists the boxes in order, so a box's number is its place in the list. `Entry` has no `index` of its own any more.
- **Every drawing is a page.** `@fitzzero/quickdraw-ui/twin` writes a screen as HTML and CSS: `write(fill(Chats, "Chats", { ... }), bones)`. It needs no browser, so a build or a server can use it, and there is no script in what it writes. `sample` gives a drawing something to show before any code fills it.
- **How things look is a skin.** `@fitzzero/quickdraw-ui/skin` has the type for it, and `bones`, the first one. A skin can have a dark side, which holds colors only, and a page follows the device. `withoutNames(bones)` leaves out the names of the boxes.
- **A drawing that contradicts itself doesn't load.** A box that takes the `rest` can't also have a size or a place in that direction, and nothing takes the rest of a box that scrolls.
- **A drawing is code that the compiler checks.** `@fitzzero/quickdraw-ui/draw` has the words for it: `export default drawing({ Home: screen({ Save: button("Save").to("Ask", "opens") }) })`. An arrow into nowhere doesn't compile. `@fitzzero/quickdraw-ui/bones` has what comes out: a tree of plain data, with every box and its address.
- **Code fills a drawing.** `fill(Chats, "Chats", { New: ask, Chat: each(chats, ChatRow) })` gives a screen what its boxes leave open, and `each` makes the rows of a list. TypeScript asks for every value and refuses one too many. It also asks for the words of a button, a link, a field or a toggle that's drawn without any. Whatever lies over something can have an `onClose`.
- **The painter's boxes are shapes now,** because a box is a part of a drawing. In `@fitzzero/quickdraw-ui/engine`, `Box` is `Shape`, `BoxList` is `ShapeList` and `packBoxes` is `packShapes`.
- The first two parts. `@fitzzero/quickdraw-ui/web` draws rectangles with round corners on a canvas, with WebGL2: `createPlayer(canvas).draw(shapes)`. `@fitzzero/quickdraw-ui/engine` holds what the web shares with iOS.
