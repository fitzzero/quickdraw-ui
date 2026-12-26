# Changelog

What changes for an app that uses this package, the newest first.

## [Unreleased]

- **A drawing is code that the compiler checks.** `@fitzzero/quickdraw-ui/draw` has the words for it: `export default drawing({ Home: screen({ Save: button("Save").to("Ask", "opens") }) })`. An arrow into nowhere doesn't compile. `@fitzzero/quickdraw-ui/bones` has what comes out: a tree of plain data, with every box and its address.
- **Code fills a drawing.** `fill(Chats, "Chats", { New: ask, Chat: each(chats, ChatRow) })` gives a screen what its boxes leave open, and `each` makes the rows of a list. TypeScript asks for every value and refuses one too many. Whatever lies over something can have an `onClose`. Whatever somebody can use has words, from the drawing or from code: a button, a link, a field and a switch.
- **The painter's boxes are shapes now,** because a box is a part of a drawing. In `@fitzzero/quickdraw-ui/engine`, `Box` is `Shape`, `BoxList` is `ShapeList` and `packBoxes` is `packShapes`.
- The first two parts. `@fitzzero/quickdraw-ui/web` draws rectangles with round corners on a canvas, with WebGL2: `createPlayer(canvas).draw(shapes)`. `@fitzzero/quickdraw-ui/engine` holds what the web shares with iOS.
