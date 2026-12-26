# quickdraw-ui

One language for drawing an interface, and one engine that runs the drawing on the web and on iOS. People and agents draw an app together, as boxes first. The same drawing then becomes the app.

This has just started: the engine draws a box, and nothing here is ready to use. [VISION.md](VISION.md) says where it goes.

## Run the demo

You need [Node 24](https://nodejs.org) and [bun](https://bun.sh).

```bash
bun install
bun run dev
```

Open http://localhost:3061. One violet box sits in the middle of the page, drawn with WebGL2.

## The folders

| Folder       | What is in it                                                                        |
| ------------ | ------------------------------------------------------------------------------------ |
| `drawings`   | Three drawings: a chat with its pages, a back end, and one with solid things.        |
| `src/draw`   | The words of a drawing as typed code, and `fill`, with which code gives it its data. |
| `src/bones`  | A drawing as plain data: one tree, which layout, painter, board and app all read.    |
| `src/engine` | The engine. An iOS player will use it too, so it knows no browser, network or clock. |
| `src/web`    | The web player. It draws what the engine hands it, with WebGL2.                      |
| `demo`       | The demo page.                                                                       |
| `scripts`    | The size check: what an app downloads for each part, against `size-limits.json`.     |
| `glance`     | A test, run by hand: do agents understand a drawing from its text alone?             |

## How an app gets it

The package is its own source: TypeScript files, without a build and without npm. An app pins a commit of this repository and compiles the files like its own.

```json
"@fitzzero/quickdraw-ui": "github:fitzzero/quickdraw-ui#<full commit>"
```

It imports one part at a time, such as `@fitzzero/quickdraw-ui/draw` or `@fitzzero/quickdraw-ui/web`.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) has the steps, and [CLAUDE.md](CLAUDE.md) has the rules of the code. The license is [MIT](LICENSE).
