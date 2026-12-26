# quickdraw-ui

One language for drawing an interface, and one engine that runs the drawing on the web and on iOS. People and agents draw an app together, as boxes first. The same drawing then becomes the app.

This has just started, and the first page works: a list of chats that our engine draws from a drawing. [VISION.md](VISION.md) says where it goes.

## Open the lab

You need [Node 24](https://nodejs.org) and [bun](https://bun.sh).

```bash
bun install
bun run dev
```

Open http://localhost:3061. It shows every drawing of this repository as a page: swipe through them, or use the arrow keys. Above the page you pick light or dark, with the names of the boxes or without.

The first page, "Chats", has code behind it and works: make a chat, send a message, watch who comes online. All others show an example. There, a press follows the arrow of the drawing, and below the page you pick its states. http://localhost:3061/chats/ is the chat page alone, which is best on a phone. With `?count=1000&costs` it has 1,000 chats, and says what a picture costs.

The engine draws the page in the middle, with WebGL2. "Drawn by" gives it to the browser, which lays out the same page as plain HTML, and nothing moves.

http://localhost:3061/board/ is a board to draw on, with a mouse or with fingers. Pull a rectangle to begin a page, then one for each box in it, and a line across a box to cut it in two. The browser keeps what you draw, and http://localhost:3061/board/?new begins with an empty board.

http://localhost:3061/same/ shows how well the two agree on whatever device opens it: first in numbers, with 2,000 random screens, then as pages that blink between both.

## The folders

| Folder          | What is in it                                                                              |
| --------------- | ------------------------------------------------------------------------------------------ |
| `drawings`      | Three drawings: a chat with its pages, a back end, and one with solid things.              |
| `src/draw`      | The words of a drawing as typed code, and `fill`, with which code gives it its data.       |
| `src/bones`     | A drawing as plain data: one tree, its short text, and changes that can be taken back.     |
| `src/code`      | Reads a drawing file and writes one, without running it, for the board and other tools.    |
| `src/board`     | One board, many hands: where a box lands, whose stroke comes first, and undoing my own.    |
| `src/skin`      | How things look: one typed object, in the light and in the dark. The first is `bones`.     |
| `src/engine`    | The engine: a screen's state, where everything stands, and which shapes that makes.        |
| `src/twin`      | A page as HTML and CSS: there first, and later see-through on top. It only writes text.    |
| `src/web`       | The web player. It runs a page: the HTML, what a person does with it, and the picture.     |
| `src/web/board` | A board in the browser: hands, keys and a bar, and what one sees while something is drawn. |
| `demo`          | The lab, a board, the working chat page, browser and engine compared, and test pages.      |
| `browser`       | Tests that open the demo pages in Chrome, Firefox and Safari's engine.                     |
| `scripts`       | What an app downloads, against `size-limits.json`, and how fast a board finds a place.     |
| `glance`        | A test, run by hand: do agents understand a drawing from its text alone?                   |

## How an app gets it

The package is its own source: TypeScript files, without a build and without npm. An app pins a commit of this repository and compiles the files like its own.

```json
"@fitzzero/quickdraw-ui": "github:fitzzero/quickdraw-ui#<full commit>"
```

It imports one part at a time. This is a whole page, with its state:

```ts
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const chats: Screen<State> = {
  // What is true when it opens.
  start: () => ({ chats: [], draft: "" }),
  // Live data. What it gives back runs when the page closes.
  follow: (set) => server.onChats((chats) => set(() => ({ chats }))),
  // What the boxes of the drawing hold for a state.
  show: ({ chats, draft }, set) =>
    fill(Chats, "Chats", {
      Chat: each(chats, ChatRow, set),
      Draft: { value: draft, onType: (text) => set(() => ({ draft: text })) },
    }),
};
play(element, chats, { skin: bones });
```

- **`show` is called again whenever the state has changed.** The page then changes where something is different, and nowhere else.
- **A row runs again only when its item is another one,** or the third value of `each`, which all rows share. So an item gets replaced, never changed.
- **Give the rows of a long list a height,** such as `row.many.high(72)`. From 200 rows on, only those around what one sees exist then, so a page with 1,000 chats is as quick as one with 20. That works for rows below each other. The browser's own search only finds words in rows that exist.
- **While you develop, let the page say what is wrong with it:** `play(element, chats, { skin: bones, checks: watch(console.warn) })`, with `watch` from `/checks`. It names rows that run for nothing, a button without words, and a style sheet that reaches in. Leave it out of what you ship.
- **An app that keeps its state somewhere else** hands over a page instead of a screen: `const page = play(element, fill(...), { skin: bones })`, and then `page.show(fill(...))` for every change.

A board in an app is one call. It brings its own bar and its keys, and it needs an element with a size:

```ts
import { alone } from "@fitzzero/quickdraw-ui/board";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";

const me = { id: "ada", name: "Ada" };
const board = openBoard(element, { wire: alone(), me, skin: bones });
```

`alone()` is a board without a server, for one person. With a server, the app writes a `Wire` once: it sends strokes, and it hears them from everybody.

An app with style sheets of its own puts the element into a shadow root. Otherwise a rule such as `button { padding: 8px }` moves things on the page, and the engine doesn't know about it.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) has the steps, and [CLAUDE.md](CLAUDE.md) has the rules of the code. The license is [MIT](LICENSE).
