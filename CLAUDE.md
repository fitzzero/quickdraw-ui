# quickdraw-ui

One language for drawing an interface, and one engine that runs the drawing on the web and on iOS. [VISION.md](VISION.md) has the idea, the words and the road. [CONTRIBUTING.md](CONTRIBUTING.md) has the folders, and the way a change gets in.

**You build an app or a page with this package?** Then none of this is for you, and nothing of yours goes in here, not into `demo` either. Begin in an empty folder outside of this repository: [README.md](README.md) has the three files and the two commands for it. All of the following is for whoever changes the package itself.

## Commands

```bash
bun install
bun run dev            # the lab on http://localhost:3061: all that is drawn here, in all its looks
bun run check          # the seven below, as CI runs them
bun run format:check   # `bun run format` puts it right
bun run lint
bun run typecheck      # once for everything, once for the shared files without a browser
bun run test
bun run size           # what an app downloads for each part, since `dev` and against its budget
bun run site           # the public page into site/: the same demos, as files. A release sends it out
bun run package        # what npm gets, into npm/, and a try of it in an empty app. A release sends that out, too

bun run look office    # what is still wrong with a look in garden/, and pictures of it
bun run names          # the list of all names that an app can import, into docs/names.md

bun run browsers       # once: Chrome, Firefox and Safari's engine for the next one
bun run test:browser   # the demo pages in all three. For less: -- --project "firefox*" -g "nothing moves"

bun run pictures       # the film in README.md and the pictures in docs/, made anew. It needs ffmpeg

bun run keep           # after a new word: boards that say it, for all later versions to read

bun run changes        # for whoever cuts a release: the files in changes/ go into CHANGELOG.md, and the version goes up
```

Always `bun run <script>`. A bare `bun test` starts bun's own test runner instead of ours.

## Rules

- **This repository is public.** Nothing from a private project goes in: no code, names, numbers or pictures. The same goes for commit messages and pull requests.
- **Everything in `src` except `src/web` and `src/node` also runs on iOS,** whose player comes later. So it knows no browser, no network and no clock: the player passes in what it needs, the time included. `tsconfig.shared.json` has no browser types, and lint says what to do instead.
- **Never add `dom` to `tsconfig.shared.json`.** TypeScript suggests it when a shared file uses `document` or `window`. The file is wrong then, not the config.
- **No dependencies at run time.** Tools go into `devDependencies`.
- **The package is its source.** Nothing gets built here, and an app that takes it from GitHub compiles these files itself. So use nothing newer than TypeScript 5.9.
- **Import `#engine/shape`,** never `../engine/shape` and never with an ending such as `.ts` or `.js`. Every other form breaks in some app's tools.
- **Several people build at once,** so a pull request leaves alone what all of them would touch. What changes for an app goes into a file of its own in `changes/`, never into `CHANGELOG.md`. And `size-limits.json` only changes when a budget is used up. How much larger a part got stands in the summary of the pull request's `check` job.
