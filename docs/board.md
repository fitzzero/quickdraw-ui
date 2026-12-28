# A board in an app

A board is one call. It brings its own tools and keys, and it needs an element with a size:

```ts
import { alone } from "@fitzzero/quickdraw-ui/board";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";

const board = openBoard(element, { wire: alone(), skin: bones });
```

`alone()` is a board without a server, for one person. It can begin with a drawing as text, or with what you have kept of a board. For more people, the app writes a `Wire`: [A server for boards](server.md).

What people can do there is on a page of its own: [Drawing by hand](by-hand.md). An app has nothing to do for any of it. It only has to know that trying a page adds one entry to the browser's history, so the back button of a phone leads back to the board and not out of the app.

## What you can say about it

- **`ink: ink("violet")` says what all of it is drawn in,** also one's own hand. `ink` and the list `INKS` come from `/skin`. Without one, the bones are in `bone`: off-black on off-white, and the other way round at night. The drawing stays as it is, and everybody sees it in an ink of their own. Only other people and agents have colors, and nobody gets one that looks like one's own ink.
- **With `onInk`, people choose their ink in the board's menu,** and the app hears each time that it's another one, so that it can keep its `name`. Without `onInk` there is nothing to choose, because it would be gone the next time.
- **`corners: { start, end }` puts an element of the app into each upper corner,** such as its menu with the name of the board, and a button to share it. They stand there with the board's own things, and lie over nothing. That's inside of the board's shadow root: their buttons and links look like those of the board, words in a `span` end with dots where there is no room, and no style sheet of the app reaches them. Because they share that shadow root, an unprefixed class name of the app can meet one of the board's own rules, so ids or a prefix spare one that.
- **`cover: { top: 60 }`** says how much of the upper edge the app itself lies over. Nothing of the board hides behind that.
- **In a frame of another site,** the board's buttons for copy and paste need `allow="clipboard-read; clipboard-write"`.

## What you can ask it

- **`board.look("Home.Save")`** brings a page or a box into sight, and `board.look("all")` the whole board.
- **`board.where("Home.Save")`** says where one sees it right now, in pixels of the element.
- **`board.setInk(ink)`** draws all of it in another ink, while the board is open.
- **`board.close()`** ends it.

## A drawn page without a board

A page that somebody has drawn also [works like an app](by-hand.md#try-it) where there is no board, for instance beside what an agent has just written:

```ts
import { readText } from "@fitzzero/quickdraw-ui/bones";
import { tryPage } from "@fitzzero/quickdraw-ui/web/try";

const { tree } = readText(text);
const page = tryPage(element, { tree, page: "Shop", skin: bones, onLeave: () => page.close() });
```

`page.show(tree)` is for a drawing that has changed, and `page.at()` says which page one is on by now. `leastOf: (name) => ({ wide: 616, high: 400 })` says how large a page is at least. That's for a part, which often says nothing about it itself.
