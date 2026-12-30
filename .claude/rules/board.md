---
paths:
  - "src/board/**"
  - "src/web/board/**"
  - "src/web/letters/**"
  - "src/web/try/**"
  - "src/web/try.ts"
  - "src/engine/heights.ts"
  - "browser/board*"
  - "browser/ruler*"
  - "browser/try*"
  - "browser/walk*"
---

# The board

- **Color means somebody.** Everything is drawn in one ink (`src/skin/ink.ts`), and only other people and agents have a color (`PEOPLE` in `src/web/board/tint.ts`). So a new part of a board takes its colors from `Tint`, and has none of its own. What somebody can press says so with a bright edge.
- **In which light a board stands, only `Lamp` says** (`src/web/board/lamp.ts`), because an app can say it as well as the device. So nothing on a board asks the browser for `prefers-color-scheme`, and a page that somebody tries there gets a skin with only that side.
- **What a stroke costs is known before anybody shows it** (`src/board/limits.ts`): a page counts with its parts written out, and a board with all its letters, also those beside the drawing. So a new field with words or an address in it counts there, too. And between two changes, a room looks at its clock (`room.patience`).
- **A stroke's `id` only counts together with its `page`** (`src/board/ids.ts`), because everybody at the board hears it.
- **A board has no HTML that it could ask how big words are.** Its ruler (`src/board/letters.ts`) asks a canvas and has its own rules for where a line ends. `browser/ruler.spec.ts` says whether a browser still ends it there.
- **Whatever a hand does on the board is an `Act`** (`src/web/board/act.ts`): it moves once for each picture, shows what would happen, and only its end changes the drawing. So Escape and a second finger leave nothing behind.
- **What is selected can be several at once.** So whoever does something with it asks the surface for `names`, not only for `picked`, and does it for all of them in one stroke (`src/board/several.ts`). The names are those of `src/board/at-once.ts`: a page or a box by its address, and a sentence by its number with a `"` before it.
- **What a pull snaps to, `Snapping` says** (`src/web/board/snapping.ts`, with all numbers in `src/board/snap.ts`). Each `move` begins with `listen()`, because somebody can press Alt at any moment. The thin lines come from where the page or the box really ends up, so they never say anything else.
- **Somebody else can draw at any moment,** also while a hand is down. So whatever keeps an address over time has a `follow` (`Act`, `Field`, `Others`, `Following`), and `Surface.settle` calls it.
- **Which state of a box somebody looks at is only their own view** (`src/board/states.ts`). No stroke and no drawing says it. Whoever lays out a page of a board hands it on in `Means.states`, also for changes that a hand only thinks about (`layAfter`), and for paper.
- **The looks beside a part of a board are pictures of it** (`src/web/board/library.ts`), and only one's own window knows of them. Where they stand, `src/board/shelf.ts` says. Whoever draws the board gets them as smaller pages (`Surface.inPicture`). Everything else asks `Surface.sheets`, and never meets one. They come last: a hand has to be quick without them, and nothing moves out of their way.
- **A step of a walk names boxes, and never places, sizes or times.** What one sees there follows from that, once for all windows: `momentAt` says what is there (`src/board/walk.ts`), and `frame` how the view shows it (`src/board/framing.ts`). So whoever asks which states or arrows one sees asks `Surface.playing` first, and nothing of a step is kept anywhere else.
- **What stands around a board is away during a walk** (`.walks` in `src/web/board/walk-style.ts`). A new bar, sign or panel belongs into that line, and whatever listens to keys looks at `Surface.playing`.
- **While somebody tries a page, the board is away** (`src/web/board/trying.ts`): one can't see or press it, it asks for no frame, and lets go of the graphics card. So whatever is new on a board stands inside of `.board`, or it would lie over that page.
- **A page that somebody tries looks as it does in an app.** What stands around it (`src/web/try/style.ts`) is in the same shadow root, so each rule there names a class of its own, and never a bare `button`. `browser/try-same.spec.ts` compares every computed style.
- **A hand never waits for the board.** What takes longer than a few milliseconds on a full page goes on in the next picture, as `Search` does in `src/board/land.ts`.
- **What stays the same on a board stays on the graphics card,** for each list of shapes (`src/web/letters/blocks.ts`). So whoever changes a list begins it anew with `clear()`, and never changes only a number in it. What moves in every picture goes over the pages (`Over`), and into no list of theirs.
- **From the side of a board, height has a meaning** (`src/engine/heights.ts`): what holds others is a layer, what one can press stands out, and all else lies flat. All of it is drawn from the board up, so nothing has to ask what hides what. The front pays nothing for that. Its shader knows of no side, and the one for the side is made from its text (`src/web/letters/deep-shader.ts`).
- **From the side, everything is somewhere else in the window.** So whoever wants to know where asks `whereSeen` or `Surface.seen`, and never works it out from the view alone. And the way back to the front ends exactly where it began, until somebody moves the view themselves. A panel that covers a part of it, or moves it to make room, is no such move, and says so with `surface.angle.stay`.
