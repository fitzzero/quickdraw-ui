---
paths:
  - "src/twin/**"
  - "src/marks/**"
  - "src/web/*.ts"
  - "src/engine/aloud*.ts"
  - "src/engine/around.ts"
  - "src/engine/grow*.ts"
  - "src/engine/heard*.ts"
  - "src/engine/lines*.ts"
  - "src/engine/linked.ts"
  - "src/engine/marks.ts"
  - "browser/aloud*"
  - "browser/choice*"
  - "browser/fields*"
  - "browser/files*"
  - "browser/heard*"
  - "browser/larger*"
  - "browser/marks*"
  - "browser/onward*"
  - "browser/picked*"
  - "browser/reach*"
  - "browser/redrawn*"
  - "browser/ticks*"
  - "browser/written*"
---

# The twin: a page as HTML

- **Two lay out a page, by one rule.** So whoever changes `src/twin/css.ts` changes `src/engine/layout.ts` as well. [engine.md](engine.md) has that, where a menu stands, and how wide a column is.
- **What an element says about its box stands in `saidOf`** (`src/twin/says.ts`), once for both: the page as text, and the page that runs. What a field says to a browser beside that stands in `src/twin/field.ts`.
- **A box only gets `position` where the engine draws it later as well** (`isRaised` in `src/engine/page.ts`). A browser draws such a box after its neighbors, and boxes that lie over each other have to look alike.
- **No CSS rule such as `* ~ *`.** With one, a browser looks at the whole page again for every new row.
- **A page whose drawing changes keeps the element of every box that is still there** (`src/web/stay.ts`), with the focus, the cursor and the scrolling. `browser/redrawn.spec.ts` says whether it's still what a new one would be.
- **Once somebody else writes into the HTML, as a translator does, the browser draws the page** (`src/web/foreign.ts`). From then on, we only write what is new, and never what an element says otherwise than we would.

## The focus and a press

- **Where the focus goes when something goes, only `src/web/onward.ts` says,** for a press of one's own and for what others change. So no other file gives it to a field that has just come. A new way to lose the focus belongs into `browser/onward-walk.ts`, which goes through a page at random.
- **A row that goes elsewhere takes nobody along, not even whoever has the focus in it.** Chrome would scroll after it. So whoever moves an element does it with `moveBefore` of `src/web/focus.ts`, which takes that back at once. Only whoever types in the row goes along, and whoever has pressed it with a key (`goAlong` in `src/web/onward.ts`), as long as they see it. `browser/ticks.spec.ts` has all hands.
- **What somebody uses with a press on an element, only `usedAt` says** (`src/web/focus.ts`). On a label, it's what that is for, and the browser presses that once more by itself.
- **What an arrow does on a page without code, only `stepsFrom` says** (`src/twin/steps.ts`), for whoever tries a page on a board or in the lab.

## Fields

- **Nobody ever sees a password.** It gets into no HTML, no picture, no message and no check. So whoever does something with what stands in a field asks `isSecret` first (`src/bones/takes.ts`). `browser/fields.spec.ts` looks for one everywhere.
- **Which field is for many lines, and how high that makes it, only `src/engine/lines.ts` says,** for both layouts and for the board. It's a box with a `<textarea>` in it. So whoever wants the field itself asks `Fields.elementAt`, and whoever looks for an `input` wants a `textarea` as well (`isField` in `src/web/focus.ts`).
- **A choice is a field in which nobody types** (`src/twin/choice.ts`, `src/web/choices.ts`). So whoever means both asks `looksLikeField` for the kind, or `isEntry` for the box, and whoever looks for an `input` mostly wants a `select` as well. `Part.words` has its hint, and never what is chosen, or somebody would hear "Medium" as the name of it.
- **A day, a time and a color are the browser's own elements** (`src/twin/picked.ts`), and one only sees them where somebody types. Else one reads what lies on them (`readOn`). `Cell.picks` says which ones. Of many, most have no `type` at first (`src/web/waiting.ts`). A browser throws when one puts a cursor there, so only `setCursor` does that (`src/web/focus.ts`).
- **Files come onto a page in two ways, and `src/web/files.ts` has both:** out of the window that a browser opens, and dropped. The field forgets them at once, so nobody ever reads there which ones somebody has given. A browser leaves the page for a file that falls beside a field. Only that file holds it back, and only when nobody else on the page has taken the file by then.

## Words that stand out, and links

- **They bring along all that they need** (`src/marks`), and the browser's half is `src/web/marks-kit.ts`. So an app without any loads nothing of it, and `link` for a drawing brings none of it along either (`src/engine/linked.ts`).
- **Their HTML goes into a page as it is.** So only `isMarked` says what counts as such words (`src/engine/marks.ts`): by a symbol, because no JSON from a server can hold one. What they look like, only `src/marks/look.ts` says, for the style sheet and for the engine, and `browser/marks-picture.spec.ts` compares them. And whoever hears, finds or counts words takes `Part.words`: these are the plain ones, without any HTML.
- **Any stranger can have written the address of a link.** So one only gets into HTML where `isSafe` lets it (`src/twin/says.ts`): for a box in `usedOf`, and for a text in `joined` (`src/marks/words.ts`), through which all such words go. Whether a link says another address than it leads to, only `check` in `src/marks/typed.ts` says, for the finished line, because several links can say an address together.
- **Strangers write as much as they like.** So nothing in `src/marks/typed.ts` goes through a line more than a few times, and nobody goes through all pieces of a text for each one of them, or somebody would send one that takes minutes. `src/marks/links.test.ts` and `browser/marks-links.spec.ts` try to get something past all of that.
- **A link in a text is no box.** So whoever asks what an element does, or which box it's in, asks `src/web/links.ts`, and finds one with `isLink`. In a button or a link of the drawing, it's only its words (`marksIn` in `src/engine/given.ts`): whoever reads HTML in which a link stands in another one tears the two apart.

## What scrolls

- **Of a long table, only rows count that somebody has seen.** So a column can get wider while one scrolls, and never narrower. Whatever brings a row into sight ends in `Twin.reach`, which lets the tables look.
- **What one sees in a box that scrolls as a whole, `Scroller` says** (`src/web/scroller.ts`), and nobody goes by its class `w`. Such a box goes down when it's a dialog, or a page with large letters, and to the side when a table stands in it. The element with `role="table"` is what is in that box, and never the box itself: a keyboard can stop there, and in a table there may only be rows.

## Whoever can't see the page, or needs it larger

- **What a box is called, only `src/engine/heard.ts` says,** and which one says nothing at all. `browser/heard.txt` has what Chrome tells a screen reader on each page of the starter's drawing. Whoever changes a name writes it anew with `bun run test:browser -- heard --project "chromium 1x" --update-snapshots`, and reads what has become of it.
- **What comes by itself is said in one place** (`src/web/aloud.ts`): a note on top, what others write in a chat, and what is wrong with a field. What counts as one, `src/engine/aloud.ts` says for every player. So nothing else on a page has a `role="status"` or an `aria-live`, or somebody would hear it twice. Only what stands around one has its own, such as the bars of a board.
- **All letters count from the size that somebody has set** (`src/web/letter-size.ts`). `larger` in `src/skin/skin.ts` does the sum, `src/engine/grow.ts` says what grows with them, and `src/twin/ahead.ts` says the same for a page that a build has written. So whoever changes one changes the others. `browser/larger.spec.ts` looks at every page and every look, and `browser/written.spec.ts` holds a written page against the one that runs.
- **With larger letters, a page scrolls as a whole, and what scrolls in it keeps some room** (`src/engine/around.ts`). So other boxes scroll then, and a page that gets letters of another size is written anew (`Sheets.keeps`). `browser/reach.spec.ts` goes to everything on each page, on small phones and with very large letters.
- **In a contrast theme, all shadows are gone, and our edges are shadows.** `src/twin/contrast.ts` draws them once more as outlines. So a new kind of box that one has to see there belongs into it.
