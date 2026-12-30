# Contributing

1. Make a branch from `dev`, one for each change.
2. Run `bun run check` before you push. A git hook runs it on every push, too. For a change to how a page looks, run `bun run test:browser` as well. CI runs both.
3. Open a pull request into `dev`.

`main` gets everything at once, when a release brings `dev` over. Never open a pull request into it for a change of your own.

**Commit messages** are [conventional](https://www.conventionalcommits.org): `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`.

**The changelog:** when your change makes a difference to an app that uses the package, write that into a file of its own, `changes/<short-name>.md`, as one line or a few: `- **What it is.** What changes for an app.` So two pull requests never conflict there. When it asks something of an app, [one line begins with `- **To change:**`](changes/README.md). Whoever cuts a release runs `bun run changes`, and that puts all of them into [CHANGELOG.md](CHANGELOG.md) and raises the version.

**The pages:** what an app needs to know for your change goes onto its page in [docs](docs), and not into the README. Each fact stands in one place. A test compiles every example, and `bun run pictures` makes the pictures and the film anew.

**Names:** whatever an app can import is a promise, and stands in [docs/names.md](docs/names.md). A test is red when a name comes or goes. When that's what you want, run `bun run names`.

**Sizes:** each part has a budget in `size-limits.json`, with room. Touch it only when it's used up, and say why in the pull request. The summary of the `check` job says how much larger or smaller each part got.

**A red job** means that something is broken, so nobody starts it again to see whether it's green the next time. At the job stand its files: for each failed test a photo of the last moment, both pictures when it compares two, and all that it did, for `bunx playwright show-trace <file>`. When the same test is green on your machine, make that one as busy: `CI=1 taskset -c 0 bun run test:browser -- --workers 2 --repeat-each 5 -g "nothing moves"` (on Linux).

**Nobody publishes by hand.** A release into `main` does that by itself, and `"private": true` in `package.json` makes sure that nobody sends out this repository instead of the package. [Releasing](docs/releasing.md) has all of it.

**The rules of the code** are for people as much as for agents. [CLAUDE.md](CLAUDE.md) has the commands and what holds everywhere, and [`.claude/rules`](.claude/rules) has a file for each part. A new rule goes into the file of its part, and only when no test can refuse the same. `scripts/rules.test.ts` is red when one of them names something that is gone.

## The folders

| Folder          | What is in it                                                                                |
| --------------- | -------------------------------------------------------------------------------------------- |
| `drawings`      | Some drawings: a chat with its pages, a back end, solid things, and the garden's page.       |
| `garden`        | Looks for one and the same page, each in a file of its own, and how to add another.          |
| `src/draw`      | The words of a drawing as typed code, and `fill`, with which code gives it its data.         |
| `src/bones`     | A drawing as plain data: one tree, its short text, and changes that can be taken back.       |
| `src/code`      | Reads a drawing file and writes one, without running it, for the board and other tools.      |
| `src/board`     | One board, many hands: where a box lands, whose stroke comes first, and a line that breaks.  |
| `src/skin`      | How things look: one typed object, in the light and in the dark. `bones` come in five inks.  |
| `src/flesh`     | What goes beyond flat colors: runs, shadows, light, and the way from one look to another.    |
| `src/solid`     | Things that one can press: their side, and how they come toward a hand, lean and give way.   |
| `src/marks`     | Words that stand out in a text: bold ones, code and links, also in what people type.         |
| `src/engine`    | The engine: a screen's state, where everything stands, and which shapes that makes.          |
| `src/sketch`    | What code draws into a box by itself: one pencil for the engine, and one that writes an SVG. |
| `src/chart`     | The chart for all that changes over time, and its small forms: a ring, a meter and a sign.   |
| `src/scene`     | Things that stand in space: their places, who is in front of whom, their names, the camera.  |
| `src/twin`      | A page as HTML and CSS: there first, and later see-through on top. And one without code.     |
| `src/lab`       | Which parts and pages an app has, and what each can look like. An agent gets it as text.     |
| `src/web`       | The web player. It runs a page: the HTML, what a person does with it, and the picture.       |
| `src/web/board` | A board in the browser: hands, keys and a bar, and what one sees while something is drawn.   |
| `src/web/try`   | A drawn page that fills the window and works, although no code is behind it.                 |
| `src/web/pages` | Several pages: which one stands at an address, the way there and back, and code for later.   |
| `src/web/lab`   | The lab in the browser: a list, some switches and the looks. All but the looks is a drawing. |
| `src/node`      | The program: an app's files, each answer, finished files. And `serve`, for an app's server.  |
| `bin`           | Where `quickdraw-ui` begins. It finds the app's own copy of the package, and its esbuild.    |
| `src/unstable`  | What only the starter borrows from the inside of a board. No app can rely on it.             |
| `demo`          | [The lab](docs/lab.md#the-lab-of-this-repository), a board, apps, parts to take, test pages. |
| `browser`       | Tests that open the demo pages in Chrome, Firefox and Safari's engine.                       |
| `kept`          | Boards that real versions have written. [Every later one has to read them](kept/README.md).  |
| `scripts`       | Sizes, speed, pictures, checks, the log, the public page, and the package for npm.           |
| `changes`       | What the next release changes for an app, in one file for each pull request.                 |
| `glance`        | A test, run by hand: do agents understand a drawing from its text alone?                     |
| `docs`          | The pages for whoever uses the package, each about one thing, and their pictures.            |
