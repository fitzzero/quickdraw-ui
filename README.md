# quickdraw-ui

One language for drawing an interface, and one engine that runs the drawing on the web and on iOS. People and agents draw an app together, as boxes first. The same drawing then becomes the app.

This has just started: a drawing opens as a page, but the engine can't draw it yet. [VISION.md](VISION.md) says where it goes.

## Open the lab

You need [Node 24](https://nodejs.org) and [bun](https://bun.sh).

```bash
bun install
bun run dev
```

Open http://localhost:3061. It shows every drawing of this repository as a page: swipe through them, or use the arrow keys. A press follows the arrow of the drawing, so "New" opens its dialog. Below the page you pick its states, and above it light or dark, with the names of the boxes or without.

All of it is plain HTML that the browser lays out. What the engine draws by itself so far is one violet box, behind the last link in the list of pages.

## The folders

| Folder       | What is in it                                                                          |
| ------------ | -------------------------------------------------------------------------------------- |
| `drawings`   | Three drawings: a chat with its pages, a back end, and one with solid things.          |
| `src/draw`   | The words of a drawing as typed code, and `fill`, with which code gives it its data.   |
| `src/bones`  | A drawing as plain data: one tree, which layout, painter, board and app all read.      |
| `src/skin`   | How things look: one typed object, in the light and in the dark. The first is `bones`. |
| `src/engine` | The engine. An iOS player will use it too, so it knows no browser, network or clock.   |
| `src/twin`   | A page as HTML and CSS, before the engine draws it. It only writes text.               |
| `src/web`    | The web player. It draws what the engine hands it, with WebGL2.                        |
| `demo`       | The lab, and the chat page that it opens with.                                         |
| `scripts`    | The size check: what an app downloads for each part, against `size-limits.json`.       |
| `glance`     | A test, run by hand: do agents understand a drawing from its text alone?               |

## How an app gets it

The package is its own source: TypeScript files, without a build and without npm. An app pins a commit of this repository and compiles the files like its own.

```json
"@fitzzero/quickdraw-ui": "github:fitzzero/quickdraw-ui#<full commit>"
```

It imports one part at a time, such as `@fitzzero/quickdraw-ui/draw` or `@fitzzero/quickdraw-ui/web`.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) has the steps, and [CLAUDE.md](CLAUDE.md) has the rules of the code. The license is [MIT](LICENSE).
