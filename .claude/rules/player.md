---
paths:
  - "src/web/*.ts"
  - "src/engine/face*.ts"
  - "src/engine/frame*.ts"
  - "src/engine/moves*.ts"
  - "src/engine/same*.ts"
  - "src/engine/slip*.ts"
  - "browser/ahead*"
  - "browser/counts*"
  - "browser/faces*"
  - "browser/glide*"
  - "browser/later*"
---

# The player

The HTML on top of the picture has rules of its own, with the focus, fields and links: [twin.md](twin.md). And some of these files belong to another part as well:

- What code draws, and what lies behind a page (`src/web/{kit,sketched,behind}.ts`): [charts.md](charts.md)
- What leans or stands at an angle (`src/web/{leaning,angles}.ts`): [looks.md](looks.md)
- `src/web/try.ts`: [board.md](board.md), `src/web/{again,early,first}.ts`: [apps.md](apps.md), and `src/web/checks.ts`: [engine.md](engine.md)

- **After a press, the HTML is right before the event is over.** An iPhone opens its keyboard only then. So nothing between a press and the HTML waits for a frame or a promise. The picture may come with the next frame.
- **Nothing runs while nothing changes,** and one change is one picture. Only rows that glide take as many as fit into their time, and then it's quiet again. `browser/counts.spec.ts` counts.
- **What draws is loaded after the page,** with an `import()` of `src/web/engine.ts`, and it may never come. So whatever a page needs to work stands in the first script, and nothing in there imports more than types from `src/web/painter.ts` or `src/web/picture.ts`. `src/web/loads.test.ts` holds that. `browser/later.spec.ts` says what one sees until it comes, and `browser/later-moment.spec.ts` that nobody loses anything in that moment.
- **Whoever asks the browser where a box is asks while it's at rest.** Rows glide, things lean toward a hand, panels stand at an angle, and each element goes along, or one would press what isn't there. So one asks inside of `atRest`, or of `flat` when a row that glides has to stay where one sees it. Both are in `src/web/play.ts`. Where nobody has these, `lying` lays the panels flat (`src/web/angles.ts`).
- **Whatever is new over a page has to be something that `isCovered` finds** (`src/web/behind.ts`). Otherwise a hand gets through it to what lies behind the page.
- **What somebody types is there at once, with all that it moves** (`grow` in `src/web/play.ts`), and only then code hears of it. So nothing glides behind a new line.
- **A slider is an `input`, and no field.** So whoever looks for one in which somebody types leaves `[type=range]` out, as `isField` does (`src/web/focus.ts`). Its keys belong to the browser, and what a hand does there, only `src/web/sliders.ts` says. How far its knob is, `--at` on what lies on it says, for the style sheets and for the engine.

## Rows that glide

- **Where a row is right now, only `src/engine/moves.ts` says,** and `src/web/gliding.ts` moves its element there. So a press belongs to the row that one sees.
- **A row glides from where one saw it to where one sees it,** and both are places on the screen. So whoever scrolls a list to hold its place moves nobody, and nobody counts how far a row is from the beginning of its list. When a list jumps to its end, for one's own message, nothing flies by.
- **All lists in one box belong together** (`src/engine/same.ts`). Which row is which, what has pushed them, who goes past whom and whether the page has jumped is decided once for all of them. The list with the highest row lies over the others, in the picture (`inTurn` in `src/engine/frame.ts`) and in the HTML (`raiseLists` in `src/web/gliding.ts`). So whoever changes one changes the other.
- **Where a row was, its words say, and never its edge** (`src/engine/slip.ts`), for one that glides and for a list that holds its place (`Scroller.seen`). The first message from somebody says who that is, and loses that line when an older one of the same person comes in above it. Its words stay where one reads them.

## Pictures that code gives

- **Each is one more piece in the store of letters** (`Pictures.show`), so neither the painter nor a shader knows of it. Where it lies, and which letter stands there until it has come, `src/engine/face.ts` says once for the HTML and the engine. `browser/faces-picture.spec.ts` lays ours onto the browser's.
- **What a browser shows of one stays until the engine has it.** Before that, the engine doesn't begin to draw the page (`isAhead` in `src/web/faces.ts`). `browser/ahead.spec.ts` looks at each frame, and at all that somebody does on a page before its code comes.
