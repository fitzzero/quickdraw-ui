# Changelog

What changes for an app that uses this package, the newest first.

## [Unreleased]

- **The engine draws a page.** `play(element, fill(Chats, "Chats", { ... }), { skin: bones })` from `@fitzzero/quickdraw-ui/web` shows it as HTML first. As soon as it can, the engine draws the same page below, and the HTML stays on top, see-through, for the keyboard, the screen reader and everything else that browsers do well. Without a graphics card, on paper and in somebody's own colors, the HTML is the page. So far the page stands still: nobody listens to a press yet.
- **For whoever builds on the engine:** `layOut` works out where everything stands, without a browser. With `isLeast`, a page grows with what is in it. `prepare(tree, screen, skin, null)` is for a drawing that no code gives anything, such as one on a board.
- **`createPlayer` stays as it was,** for shapes of one's own. What it was made of is gone from `/engine`: `ShapeList`, `STRIDE` and `packShapes`.
- **`write` marks its style sheets,** with `data-qd`, so that `play` finds them.
- **Every drawing is a page.** `@fitzzero/quickdraw-ui/twin` writes a screen as HTML and CSS: `write(fill(Chats, "Chats", { ... }), bones)`. It needs no browser, so a build or a server can use it, and there is no script in what it writes. `sample` gives a drawing something to show before any code fills it.
- **How things look is a skin.** `@fitzzero/quickdraw-ui/skin` has the type for it, and `bones`, the first one. A skin can have a dark side, which holds colors only, and a page follows the device. `withoutNames(bones)` leaves out the names of the boxes.
- **A drawing that contradicts itself doesn't load.** A box that takes the `rest` can't also have a size or a place in that direction, and nothing takes the rest of a box that scrolls.
- **A drawing is code that the compiler checks.** `@fitzzero/quickdraw-ui/draw` has the words for it: `export default drawing({ Home: screen({ Save: button("Save").to("Ask", "opens") }) })`. An arrow into nowhere doesn't compile. `@fitzzero/quickdraw-ui/bones` has what comes out: a tree of plain data, with every box and its address.
- **Code fills a drawing.** `fill(Chats, "Chats", { New: ask, Chat: each(chats, ChatRow) })` gives a screen what its boxes leave open, and `each` makes the rows of a list. TypeScript asks for every value and refuses one too many. It also asks for the words of a button, a link, a field or a toggle that's drawn without any. Whatever lies over something can have an `onClose`.
- **The painter's boxes are shapes now,** because a box is a part of a drawing. In `@fitzzero/quickdraw-ui/engine`, `Box` is `Shape`, `BoxList` is `ShapeList` and `packBoxes` is `packShapes`.
- The first two parts. `@fitzzero/quickdraw-ui/web` draws rectangles with round corners on a canvas, with WebGL2: `createPlayer(canvas).draw(shapes)`. `@fitzzero/quickdraw-ui/engine` holds what the web shares with iOS.
