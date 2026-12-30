---
paths:
  - "src/web/*.ts"
  - "src/engine/face*.ts"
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

- **A picture that code gives is an `<img>` in the HTML, and one more piece in the store of letters** (`Pictures.show`), as large as it is on the screen and cut to its corners there. So neither the painter nor a shader knows of it. `src/web/faces.ts` loads it, and `src/engine/face.ts` says where it lies and which letter stands there until then, once for both. `browser/faces-picture.spec.ts` lays ours onto the browser's.
- **What a browser shows of a picture stays until the engine has it.** Such a box says `data-picture="shown"`, and the engine doesn't begin to draw the page before it has all of those (`isAhead` in `src/web/faces.ts`). `browser/ahead.spec.ts` looks at each frame, and at all that somebody does on a page before its code comes.
- **What draws comes behind the page** (`src/web/engine.ts`): the painter, the letters, the layout of the engine, and the rows that glide. Only `src/web/easel.ts` asks for it, with `import()`, and it may never come. So whatever a page needs to work stands in the first script, and nothing in there imports more than types from `painter.ts` or `picture.ts`. `src/web/loads.test.ts` holds that. `browser/later.spec.ts` says what one sees until it comes, and `browser/later-moment.spec.ts` that nobody loses anything in that moment.
- **After a press, the HTML is right before the event is over.** An iPhone opens its keyboard only then. So nothing between a press and the HTML waits for a frame or a promise. The picture may come with the next frame.
- **A row that glides takes its element along.** Where it is right now, only `src/engine/moves.ts` says, and `src/web/gliding.ts` moves the element there. So a browser that is asked for a place says where one sees the row, and a press belongs to that one. Whoever wants to know where it's going to be asks inside of `atRest`.
- **A row glides from where one saw it to where one sees it,** and both are places on the screen. So whoever scrolls a list to hold its place moves nobody, and nobody counts how far a row is from the beginning of its list. When a list jumps to its end, for one's own message, nothing flies by.
- **All lists in one box belong together** (`src/engine/same.ts`). Which row is which, what has pushed them, who goes past whom and whether the page has jumped is decided once for all of them. So a message that goes from the list of those that wait into the list of all others is still the same row. And the list with the highest row lies over the others, in the picture (`inTurn` in `src/engine/frame.ts`) and in the HTML (`raiseLists` in `src/web/gliding.ts`), so that a press belongs to the row that one sees there.
- **Where a row was, its words say, and never its edge** (`src/engine/slip.ts`), for one that glides and for a list that holds its place (`Scroller.seen`). The first message from somebody says who that is, and it loses that line when older ones of the same person come in above it. Its words stay where one reads them.
- **What somebody types is there at once, with all that it moves** (`grow` in `src/web/play.ts`), and only then code hears of it. So nothing glides behind a new line, and whatever is on its way already goes on from where one sees it.
- **Nothing runs while nothing changes,** and one change is one picture. Only rows that glide take as many as fit into their time, and then it's quiet again. `browser/counts.spec.ts` counts.
