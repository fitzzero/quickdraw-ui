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
- **Everything in `src` except `src/web` also runs on iOS,** whose player comes later. So it knows no browser, no network and no clock: the player passes in what it needs, the time included. `tsconfig.shared.json` has no browser types, and lint says what to do instead.
- **Never add `dom` to `tsconfig.shared.json`.** TypeScript suggests it when a shared file uses `document` or `window`. The file is wrong then, not the config.
- **No dependencies at run time.** Tools go into `devDependencies`.
- **The package is its source.** Nothing gets built, and apps compile these files themselves. So use nothing newer than TypeScript 5.9.
- **Only npm gets JavaScript,** and `bun run package` makes that in `npm/`, with a `package.json` of its own. It takes the parts from `exports`, so a new one comes along by itself, and `exports` here always leads to `src`. [docs/releasing.md](docs/releasing.md) has the rest.
- **No script called `prepare`, `build` or `install`** in `package.json`. An app takes the package from GitHub, and with one of these npm 10 and pnpm refuse it, and npm 11 loads all of our tools first. bun runs `postprepare` in a checkout, so that's where ours stand.
- **Import `#engine/shape`,** never `../engine/shape` and never with an ending such as `.ts` or `.js`. Every other form breaks in some app's tools.
- **Color means somebody.** Everything is drawn in one ink (`src/skin/ink.ts`), and only other people and agents have a color (`PEOPLE` in `src/web/board/tint.ts`). So a new part of a board takes its colors from `Tint`, and has none of its own. What somebody can press says so with a bright edge.
- **A stored board says which words it can have in it** (`KNOWS` in `src/board/stored.ts`), so an older version leaves it alone and never stores it without them. Whoever adds a word, a kind of change or a field of a remark raises it: [kept/README.md](kept/README.md) has the three steps, and `scripts/keep.test.ts` asks for them.
- **A name comes back from the short text as somebody has written it.** Which signs in it would be read as something else, only `src/bones/names.ts` says, for whoever writes one and for whoever reads it.
- **What a stroke costs is known before anybody shows it** (`src/board/limits.ts`): a page counts with its parts written out, and a board with all its letters, also those beside the drawing. So a new field with words or an address in it counts there, too. And between two changes, a room looks at its clock (`room.patience`).
- **What is worked out once for a page comes from `remembered`** (`src/bones/remembered.ts`), and never from a `WeakMap` of its own. A server keeps old drawings for hundreds of strokes, and only lets go of the lists that it can find there: they take twenty times what the drawings do. What a board takes, `src/board/weight.ts` says, and `src/board/weight.test.ts` measures it.
- **A stroke's `id` only counts together with its `page`** (`src/board/ids.ts`), because everybody at the board hears it.
- **A drawing file** holds its imports and `export default drawing({ ... })`, nothing else. No remarks either: the next tool that writes the file would drop them.
- **A skin's dark side holds colors only,** and the twin keeps sizes and colors in style sheets of their own. So nothing moves when the light changes, or when the engine takes over.
- **Two lay out a page, by one rule:** the browser with `src/twin/css.ts`, and the engine with `src/engine/layout.ts`. Whoever changes one changes the other, and `bun run test:browser` says whether they still agree.
- **Where a menu stands at its button, one file says** (`src/engine/beside.ts`). The engine lays out with it, and a page that runs writes the same numbers into the HTML (`src/web/stands.ts`). A browser could find the place by itself, but it stays on the side that it chose last, and the engine can't know which one that is. So it only does that where nothing runs, and on paper (`src/twin/beside.ts`).
- **Which field is for many lines, and how high that makes it, only `src/engine/lines.ts` says,** for both layouts and for the board. It's a box with a `<textarea>` in it, so whoever wants the field itself asks `twin.fields.elementAt`, and whoever looks for an `input` wants a `textarea` as well (`isField` in `src/web/focus.ts`).
- **Two draw a look, by one table:** the browser with `src/flesh/css.ts`, and the engine with `src/flesh/shader.ts`. The numbers that both need stand in `src/flesh/numbers.ts`. Whoever changes one changes the other, and `browser/garden-picture.spec.ts` compares them.
- **A picture that code gives is an `<img>` in the HTML, and one more piece in the store of letters** (`Pictures.show`), as large as it is on the screen and cut to its corners there. So neither the painter nor a shader knows of it. `src/web/faces.ts` loads it, and `src/engine/face.ts` says where it lies and which letter stands there until then, once for both. `browser/faces-picture.spec.ts` lays ours onto the browser's.
- **What a browser shows of a picture stays until the engine has it.** Such a box says `data-picture="shown"`, and the engine doesn't begin to draw the page before it has all of those (`isAhead` in `src/web/faces.ts`). `browser/ahead.spec.ts` looks at each frame, and at all that somebody does on a page before its code comes.
- **Nothing imports `src/flesh` but a look,** and `src/solid` only one with things. Everything else asks `skin.flesh?.` (`src/engine/flesh.ts`), so an app in `bones` loads none of it. `src/web/loads.test.ts` counts.
- **What only `watch` needs stands behind `/checks`:** `src/engine/checks.ts` for every player, and `src/web/checks.ts` for what only a browser can say. The player calls it and brings nothing of it, so an app that doesn't watch pays nothing. `src/web/loads.test.ts` holds that, too.
- **What comes toward a hand does so in the finished picture** (`src/solid/raise.ts`). It gets a place of its own there, and so does all that is on it. So no box is laid out or drawn anew while something leans, and it also works on the way from one look to another.
- **Its element goes along** (`src/web/leaning.ts`), or one would press what isn't there. So whoever measures where a box is does that inside of `atRest`, or of `flat` when a row that glides has to stay where one sees it.
- **Two draw the side of a thing as well:** the browser as shadows without any softness (`sideIn` in `src/solid/css.ts`), and the engine in its shader. One sees the HTML first, so nothing may jump in when the engine takes over. Whoever changes `SIDE` in `src/solid/shader.ts` changes `colorOf` as well, and `browser/garden-picture.spec.ts` compares them.
- **Every file in `garden/` is a look,** and by being there it gets all its tests. [garden/README.md](garden/README.md) says how to add one, and [docs/looks.md](docs/looks.md) has the words.
- **A board has no HTML that it could ask how big words are.** Its ruler (`src/board/letters.ts`) asks a canvas and has its own rules for where a line ends. `browser/ruler.spec.ts` says whether a browser still ends it there.
- **A browser draws a box with `position` after its neighbors.** So the twin only has that where the engine does the same (`isRaised` in `src/engine/page.ts`), and boxes that lie over each other look alike.
- **Shapes count in pixels of the page.** They know neither how many pixels the screen has nor how far somebody zoomed in. Only the table of places does, and only the painter rounds.
- **After a press, the HTML is right before the event is over.** An iPhone opens its keyboard only then. So nothing between a press and the HTML waits for a frame or a promise. The picture may come with the next frame.
- **Whatever a hand does on the board is an `Act`** (`src/web/board/act.ts`): it moves once for each picture, shows what would happen, and only its end changes the drawing. So Escape and a second finger leave nothing behind.
- **What is selected can be several at once.** So whoever does something with it asks the surface for `names`, not only for `picked`, and does it for all of them in one stroke (`src/board/several.ts`). The names are those of `src/board/at-once.ts`: a page or a box by its address, and a sentence by its number with a `"` before it.
- **What a pull snaps to, `Snapping` says** (`src/web/board/snapping.ts`, with all numbers in `src/board/snap.ts`). Each `move` begins with `listen()`, because somebody can press Alt at any moment. The thin lines come from where the page or the box really ends up, so they never say anything else.
- **Somebody else can draw at any moment,** also while a hand is down. So whatever keeps an address over time has a `follow` (`Act`, `Field`, `Others`, `Following`), and `Surface.settle` calls it.
- **Where the focus goes when something goes, only `src/web/onward.ts` says,** for a press of one's own and for what others change. So no other file gives it to a field that has just come. With which step a box has come, `Twin.since` knows, and `src/web/leaving.ts` needs that as well: it says when somebody has left a field. A new way to lose the focus belongs into `browser/onward-walk.ts`, which goes through a page at random.
- **Nobody follows a row that goes elsewhere, not even their own.** Chrome does when that has the focus, so `moveBefore` in `src/web/focus.ts` takes it back at once. Whoever types in the row goes along, and so does whoever has pressed it with a key (`goAlong` in `src/web/onward.ts`), but only as long as they see it. `browser/ticks.spec.ts` has all hands.
- **Which state of a box somebody looks at is only their own view** (`src/board/states.ts`). No stroke and no drawing says it. Whoever lays out a page of a board hands it on in `Means.states`, also for changes that a hand only thinks about (`layAfter`), and for paper.
- **What an arrow does on a page without code, only `stepsFrom` says** (`src/twin/steps.ts`), for whoever tries a page on a board or in the lab. `Trial` beside it keeps what they do there, and knows no browser.
- **What a part can look like, only `looksOf` says** (`src/lab/looks.ts`), and which boxes are parts, only `appOf` (`src/lab/pieces.ts`). The lab, its addresses, the text for an agent and the board all ask there.
- **The looks beside a part of a board are pictures of it** (`src/web/board/library.ts`), and only one's own window knows of them. Where they stand, `src/board/shelf.ts` says. Whoever draws the board gets them as smaller pages (`Surface.inPicture`). Everything else asks `Surface.sheets`, and never meets one. They come last: a hand has to be quick without them, and nothing moves out of their way.
- **The lab is a page like any other** (`src/web/lab/drawing.ts` with a look and a `fill`), and all that somebody chooses there stands in its address. So the same address is always the same picture: nothing in there comes from the clock, from chance or from what was there before.
- **A step of a walk names boxes, and never places, sizes or times.** What one sees there follows from that, once for all windows: `momentAt` says what is there (`src/board/walk.ts`), and `frame` how the view shows it (`src/board/framing.ts`). So whoever asks which states or arrows one sees asks `Surface.playing` first, and nothing of a step is kept anywhere else.
- **What stands around a board is away during a walk** (`.walks` in `src/web/board/walk-style.ts`). A new bar, sign or panel belongs into that line, and whatever listens to keys looks at `Surface.playing`.
- **While somebody tries a page, the board is away** (`src/web/board/trying.ts`): one can't see or press it, it asks for no frame, and lets go of the graphics card. So whatever is new on a board stands inside of `.board`, or it would lie over that page.
- **A page that somebody tries looks as it does in an app.** What stands around it (`src/web/try/style.ts`) is in the same shadow root, so each rule there names a class of its own, and never a bare `button`. `browser/try-same.spec.ts` compares every computed style.
- **A page whose drawing changes keeps the element of every box that is still there** (`src/web/stay.ts`), with the focus, the cursor and the scrolling. `browser/redrawn.spec.ts` says whether it's still what a new one would be.
- **A row that glides takes its element along.** Where it is right now, only `src/engine/moves.ts` says, and `src/web/gliding.ts` moves the element there. So a browser that is asked for a place says where one sees the row, and a press belongs to that one. Whoever wants to know where it's going to be asks inside of `atRest`.
- **A row glides from where one saw it to where one sees it,** and both are places on the screen. So whoever scrolls a list to hold its place moves nobody, and nobody counts how far a row is from the beginning of its list. When a list jumps to its end, for one's own message, nothing flies by.
- **All lists in one box belong together** (`src/engine/same.ts`). Which row is which, what has pushed them, who goes past whom and whether the page has jumped is decided once for all of them. So a message that goes from the list of those that wait into the list of all others is still the same row. And the list with the highest row lies over the others, in the picture (`inTurn` in `src/engine/frame.ts`) and in the HTML (`raiseLists` in `src/web/gliding.ts`), so that a press belongs to the row that one sees there.
- **Where a row was, its words say, and never its edge** (`src/engine/slip.ts`), for one that glides and for a list that holds its place (`Scroller.seen`). The first message from somebody says who that is, and it loses that line when older ones of the same person come in above it. Its words stay where one reads them.
- **What somebody types is there at once, with all that it moves** (`grow` in `src/web/play.ts`), and only then code hears of it. So nothing glides behind a new line, and whatever is on its way already goes on from where one sees it.
- **A hand never waits for the board.** What takes longer than a few milliseconds on a full page goes on in the next picture, as `Search` does in `src/board/land.ts`.
- **Nothing runs while nothing changes,** and one change is one picture. Only rows that glide take as many as fit into their time, and then it's quiet again. `browser/counts.spec.ts` counts.
- **What stays the same on a board stays on the graphics card,** for each list of shapes (`src/web/letters/blocks.ts`). So whoever changes a list begins it anew with `clear()`, and never changes only a number in it. What moves in every picture goes over the pages (`Over`), and into no list of theirs.
- **From the side of a board, height has a meaning** (`src/engine/heights.ts`): what holds others is a layer, what one can press stands out, and all else lies flat. All of it is drawn from the board up, so nothing has to ask what hides what. The front pays nothing for that. Its shader knows of no side, and the one for the side is made from its text (`src/web/letters/deep-shader.ts`).
- **From the side, everything is somewhere else in the window.** So whoever wants to know where asks `whereSeen` or `Surface.seen`, and never works it out from the view alone. And the way back to the front ends exactly where it began, until somebody moves the view themselves. A panel that covers a part of it, or moves it to make room, is no such move, and says so with `surface.angle.stay`.
- **What an element says about its box stands in `saidOf`** (`src/twin/html.ts`), once for both: the page as text, and the page that runs.
- **What a box is called for whoever can't see it, `src/engine/heard.ts` says,** and which one says nothing at all. `browser/heard.txt` has all of that for each page of the starter's drawing, as Chrome tells it to a screen reader. Whoever changes a name writes it anew with `bun run test:browser -- heard --project "chromium 1x" --update-snapshots`, and reads what has become of it.
- **What comes by itself is said in one place, and nobody sees that** (`src/web/aloud.ts`): a note on top, and what others write in a chat. What counts as one, `src/engine/aloud.ts` says for every player. So nothing else has a `role="status"` or an `aria-live`, or somebody would hear it twice.
- **All letters count from the size that somebody has set** (`src/web/letter-size.ts`), and `larger` in `src/skin/skin.ts` does the sum. What grows with them, `src/engine/grow.ts` says for both layouts. A page that a build has written says the same in letters (`src/twin/ahead.ts`), because nobody can ask before its code comes. So whoever changes one changes the other. `browser/larger.spec.ts` looks at every page and at every look.
- **Once somebody else writes into the HTML, the browser draws the page** (`src/web/foreign.ts`), as with a translator. From then on, we only write what is new, and never what an element says otherwise than we would.
- **In a contrast theme, all shadows are gone, and our edges are shadows.** `src/twin/contrast.ts` draws them once more as outlines. So a new kind of box that one has to see there belongs into it.
- **HTML that a build has written says which version did, and for which drawing** (`src/twin/made.ts`). With another one, `play` writes the page anew. So nobody has to think of old HTML when they change ours.
- **No CSS rule such as `* ~ *`.** With one, a browser looks at the whole page again for every new row.
- **A new part** is a line under `exports` in `package.json`, and a budget in `size-limits.json`. Most have a folder of their own in `src`.
- **Whatever an app can import is a promise.** So a part hands out only what an app needs, and our own code, the demos included, takes everything else from where it stands: `#engine/page`. [docs/names.md](docs/names.md) has every name, and a test is red when one comes, goes or gets another part. Whoever means it runs `bun run names`. What only the starter borrows from the inside of a board is in `/unstable`, and nothing else is.
- **A browser test waits for the thing itself, and never for a time.** On a busy machine, whatever takes 200 ms elsewhere isn't there yet, and then a job is red although nothing is broken. `browser/waits.ts` has what one waits for: `quiet`, `stops`, `wheel` and `focus`. Whoever says that nothing happens takes `nothingFor`, and `scripts/waits.test.ts` refuses all else.
- **A test compares a photo once it's on the screen.** Firefox hands a canvas on with the next real picture of its screen, and a test that has stopped the clock of a page doesn't wait for one. So a photo comes from `photoOf` (`browser/pictures.ts`), also the one that others are compared with. With `"layout.frame_rate": 10` in `browser/playwright.config.ts`, Firefox shows for certain who has forgotten that.
- **Several people build at once,** so a pull request leaves alone what all of them would touch. What changes for an app goes into a file of its own in `changes/`, never into `CHANGELOG.md`. And `size-limits.json` only changes when a budget is used up. How much larger a part got stands in the summary of the pull request's `check` job.
