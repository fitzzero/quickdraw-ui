# quickdraw-ui

One language for drawing an interface, and one engine that runs the drawing on the web and on iOS. People and agents draw an app together, as boxes first. The same drawing then becomes the app.

This has just started: the engine draws a page now, but the page stands still. [VISION.md](VISION.md) says where it goes.

## Open the lab

You need [Node 24](https://nodejs.org) and [bun](https://bun.sh).

```bash
bun install
bun run dev
```

Open http://localhost:3061. It shows every drawing of this repository as a page: swipe through them, or use the arrow keys. A press follows the arrow of the drawing, so "New" opens its dialog. Below the page you pick its states, and above it light or dark, with the names of the boxes or without.

The engine draws the page in the middle, with WebGL2. "Drawn by" gives it to the browser, which lays out the same page as plain HTML, and nothing moves.

http://localhost:3061/same/ shows how well the two agree on whatever device opens it: first in numbers, with 2,000 random screens, then as pages that blink between both.

## The folders

| Folder       | What is in it                                                                           |
| ------------ | --------------------------------------------------------------------------------------- |
| `drawings`   | Three drawings: a chat with its pages, a back end, and one with solid things.           |
| `src/draw`   | The words of a drawing as typed code, and `fill`, with which code gives it its data.    |
| `src/bones`  | A drawing as plain data: one tree, its short text, and changes that can be taken back.  |
| `src/code`   | Reads a drawing file and writes one, without running it, for the board and other tools. |
| `src/board`  | One board, many hands: puts strokes in order, keeps pages in step, and undoes my own.   |
| `src/skin`   | How things look: one typed object, in the light and in the dark. The first is `bones`.  |
| `src/engine` | The engine: where everything stands, and which shapes that makes. iOS will use it too.  |
| `src/twin`   | A page as HTML and CSS: there first, and later see-through on top. It only writes text. |
| `src/web`    | The web player. It runs a page: the HTML, and below it the engine's picture, in WebGL2. |
| `demo`       | The lab, the chat page that it opens with, and the comparison of browser and engine.    |
| `browser`    | Tests that open the demo pages in Chrome, Firefox and Safari's engine.                  |
| `scripts`    | The size check: what an app downloads for each part, against `size-limits.json`.        |
| `glance`     | A test, run by hand: do agents understand a drawing from its text alone?                |

## How an app gets it

The package is its own source: TypeScript files, without a build and without npm. An app pins a commit of this repository and compiles the files like its own.

```json
"@fitzzero/quickdraw-ui": "github:fitzzero/quickdraw-ui#<full commit>"
```

It imports one part at a time. This is a whole page:

```ts
import { fill } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

play(element, fill(Chats, "Chats", { ... }), { skin: bones });
```

An app with style sheets of its own puts the element into a shadow root. Otherwise a rule such as `button { padding: 8px }` moves things on the page, and the engine doesn't know about it.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) has the steps, and [CLAUDE.md](CLAUDE.md) has the rules of the code. The license is [MIT](LICENSE).
