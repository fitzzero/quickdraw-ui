# quickdraw-ui

One language for drawing an interface, and one engine that runs the drawing on the web and on iOS. [VISION.md](VISION.md) has the idea, the words and the road. [README.md](README.md) has the folders. [CONTRIBUTING.md](CONTRIBUTING.md) has the way a change gets in.

## Commands

```bash
bun install
bun run dev            # the lab on http://localhost:3061: every drawing as a page
bun run check          # the five below, as CI runs them
bun run format:check   # `bun run format` puts it right
bun run lint
bun run typecheck      # once for everything, once for the shared files without a browser
bun run test
bun run size           # what an app downloads for each part, against size-limits.json
```

Always `bun run <script>`. A bare `bun test` starts bun's own test runner instead of ours.

## Rules

- **This repository is public.** Nothing from a private project goes in: no code, names, numbers or pictures. The same goes for commit messages and pull requests.
- **Everything in `src` except `src/web` also runs on iOS,** whose player comes later. So it knows no browser, no network and no clock: the player passes in what it needs, the time included. `tsconfig.shared.json` has no browser types, and lint says what to do instead.
- **Never add `dom` to `tsconfig.shared.json`.** TypeScript suggests it when a shared file uses `document` or `window`. The file is wrong then, not the config.
- **No dependencies at run time.** Tools go into `devDependencies`.
- **The package is its source.** Nothing gets built, and apps compile these files themselves. So use nothing newer than TypeScript 5.9.
- **Import `#engine/shape`,** never `../engine/shape` and never with an ending such as `.ts` or `.js`. Every other form breaks in some app's tools.
- **A drawing file** holds its imports and `export default drawing({ ... })`, nothing else. No remarks either: the next tool that writes the file would drop them.
- **A skin's dark side holds colors only,** and the twin keeps sizes and colors in two style sheets. So nothing moves when the light changes, or when the engine takes over.
- **No CSS rule such as `* ~ *`.** With one, a browser looks at the whole page again for every new row.
- **A new part** is a folder in `src`, a line under `exports` in `package.json`, and a limit in `size-limits.json`.
