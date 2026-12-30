# quickdraw-ui

One language for drawing an interface, and one engine that runs the drawing on the web and on iOS. [VISION.md](VISION.md) has the idea, the words and the road. [CONTRIBUTING.md](CONTRIBUTING.md) has the folders, and the way a change gets in.

**You build an app or a page with this package?** Then none of this is for you, and nothing of yours goes in here, not into `demo` either. [README.md](README.md) has a small app for an empty folder of your own.

## Commands

```bash
bun install
bun run dev            # the lab on http://localhost:3061: all that is drawn here, in all its looks
bun run check          # format:check, lint, typecheck, test, size, site and package, as CI runs them
bun run format         # puts right what format:check finds
bun run test:browser   # the demo pages in three browsers. For less: -- --project "firefox*" -g "nothing moves"
bun run browsers       # once: Chrome, Firefox and Safari's engine for that
bun run look office    # what is still wrong with a look in garden/, and pictures of it
bun run names          # all names that an app can import, into docs/names.md
bun run keep           # after a new word: boards that say it, for all later versions to read
bun run pictures       # the film in README.md and the pictures in docs/, made anew. It needs ffmpeg
```

Always `bun run <script>`. A bare `bun test` starts bun's own test runner instead of ours.

## Rules that hold everywhere

- **This repository is public.** Nothing from a private project goes in: no code, names, numbers or pictures. The same goes for commit messages and pull requests.
- **All of `src` but `src/web` and `src/node` also runs on iOS.** So it knows no browser, no network and no clock: the player passes in what it needs, the time included. Never add `dom` to `tsconfig.shared.json`, although the compiler advises it: whichever file asks for `document` or `window` is wrong then, and not the config.
- **No dependencies at run time.** Tools go into `devDependencies`.
- **The package is its source.** An app that takes it from GitHub compiles these files itself. So use nothing newer than TypeScript 5.9.
- **Import `#engine/shape`,** never `../engine/shape`, and never with an ending such as `.ts`. Every other form breaks in some app's tools.
- **Several people build at once.** So what changes for an app goes into a file of its own in `changes/`, never into `CHANGELOG.md`. And `size-limits.json` only changes when a budget is used up.

## Rules of each part

**Read those of a part before you change it.** Claude Code brings them along when it opens a single file there. After a search through many files, and with any other agent, you open them yourself.

| Part                                           | Its rules                                |
| ---------------------------------------------- | ---------------------------------------- |
| `src/bones`, `src/draw`, `src/code`, `glance`  | [language.md](.claude/rules/language.md) |
| `src/engine`                                   | [engine.md](.claude/rules/engine.md)     |
| `src/twin`, `src/marks`, `src/web`             | [twin.md](.claude/rules/twin.md)         |
| `src/web`                                      | [player.md](.claude/rules/player.md)     |
| `src/skin`, `src/flesh`, `src/solid`, `garden` | [looks.md](.claude/rules/looks.md)       |
| `src/sketch`, `src/chart`, `src/scene`         | [charts.md](.claude/rules/charts.md)     |
| `src/board`, `src/web/{board,letters,try}`     | [board.md](.claude/rules/board.md)       |
| `src/lab`, `src/web/lab`                       | [lab.md](.claude/rules/lab.md)           |
| `src/node`, `src/web/{pages,develop}`, `bin`   | [apps.md](.claude/rules/apps.md)         |
| `browser`                                      | [testing.md](.claude/rules/testing.md)   |
| `package.json`, `src/**/index.ts`, `changes`   | [release.md](.claude/rules/release.md)   |

**A new rule** goes into the file of its part, and only when no test can refuse the same.
