---
paths:
  - "src/board/**"
  - "src/web/board/**"
  - "src/web/letters/**"
  - "src/web/try/**"
  - "src/web/try.ts"
  - "src/engine/heights.ts"
  - "src/engine/tilted.ts"
  - "browser/board*"
  - "browser/ruler*"
  - "browser/try*"
  - "browser/walk*"
---

# The board

What people do there stands in [docs/by-hand.md](../../docs/by-hand.md), and what an app and its server do in [docs/board.md](../../docs/board.md) and [docs/server.md](../../docs/server.md). For its shaders (`src/web/letters/{shader,deep-shader}.ts`), [looks.md](looks.md) counts as well.

- **Color means somebody.** Everything is drawn in one ink (`src/skin/ink.ts`), and only other people and agents have a color (`PEOPLE` in `src/web/board/tint.ts`). So a new part of a board takes its colors from `Tint`, and has none of its own. What somebody can press says so with a bright edge.
- **In which light a board stands, only `Lamp` says** (`src/web/board/lamp.ts`), because an app can say it as well as the device. So nothing on a board asks the browser for `prefers-color-scheme`, and a page that somebody tries there gets a skin with only that side.
- **A board has no HTML that it could ask how big words are.** Its ruler (`src/board/letters.ts`) asks a canvas and has its own rules for where a line ends. `browser/ruler.spec.ts` says whether a browser still ends it there.
- **What stays the same stays on the graphics card,** for each list of shapes (`src/web/letters/blocks.ts`). So whoever changes a list begins it anew with `clear()`, and never changes only a number in it. What moves in every picture goes over the pages (`Over`), and into no list of theirs.

## A hand

- **Whatever it does is an `Act`** (`src/web/board/act.ts`): it moves once for each picture, shows what would happen, and only its end changes the drawing. So Escape and a second finger leave nothing behind.
- **It never waits for the board.** What takes longer than a few milliseconds on a full page goes on in the next picture, as `Search` does in `src/board/land.ts`.
- **What is selected can be several at once.** So whoever does something with it asks the surface for `names`, not only for `picked`, and does it for all of them in one stroke (`src/board/several.ts`).
- **What a pull snaps to, `Snapping` says** (`src/web/board/snapping.ts`, with all numbers in `src/board/snap.ts`). Each `move` begins with `listen()`, because somebody can press Alt at any moment. The thin lines come from where the page or the box really ends up, so they never say anything else.

## Others, and what is stored

- **Somebody else can draw at any moment,** also while a hand is down. So whatever keeps an address over time has a `follow` (`Act`, `Field`, `Others`, `Following`), and `Surface.settle` calls it.
- **A stroke's `id` only counts together with its `page`** (`src/board/ids.ts`), because everybody at the board hears it.
- **What a stroke costs is known before anybody shows it** (`src/board/limits.ts`): a page counts with its parts written out, and a board with all its letters. And between two changes, a room looks at its clock (`Room.patience`).
- **Two rules of the language count here, too:** a new kind of change or a new field of a remark raises `KNOWS`, or an older version would store a board without it. And whoever takes `for` away from a text says `forNobody`. [language.md](language.md) has both.

## What one sees

- **Which state of a box somebody looks at is only their own view** (`src/board/states.ts`). No stroke and no drawing says it. Whoever lays out a page of a board hands it on in `Looking.states`, also for changes that a hand only thinks about (`layAfter`), and for paper.
- **The looks beside a part are pictures of it** (`src/web/board/library.ts`), and only one's own window knows of them. Whoever draws the board gets them as smaller pages (`Surface.inPicture`). Everything else asks `Surface.sheets`, which has the pages and the parts themselves, and never meets one. They come last: a hand has to be quick without them, and nothing moves out of their way.
- **From the side, height has a meaning** (`src/engine/heights.ts`): what holds others is a layer, what one can press stands out, all else lies flat, and what the drawing says to be in front of something rises above that (`src/board/in-front.ts`). A page itself can float above the board or lie below it. So whoever wants to know how high something is asks `highOn` (`src/web/board/turned.ts`), as `faceOf` does. The names of pages, sentences, arrows and shadows stay on the board. The front pays nothing for that. Its shader knows of no side, and the one for the side is made from its text (`src/web/letters/deep-shader.ts`).
- **A box that stands turned has a camera of its own** (`cameraOn` in `src/board/turn.ts`). Through that, it's as flat as the board, so all that is on it is drawn, pressed and found in the same way. That's why a height is a `High`: a number, or how high on which of these boxes. Whoever gets one hands it on, and never counts with it. But a point of the window beside such a box is far away on its level, or even behind the eye. So a question that stands there is as flat as the board (`levelBeside` in `src/web/board/lifted.ts`), and a mouse on the thin side of its slab is at its edge (`pointOn`). Such a box is drawn as a whole, and where the eye is says when (`placesAmong` in `src/board/hidden.ts`).
- **From the side, everything is somewhere else in the window.** So whoever wants to know where asks `whereSeen` or `Surface.seen`, and never works it out from the view alone. And the way back to the front ends exactly where it began, until somebody moves the view themselves. A panel that covers a part of it, or moves it to make room, is no such move, and says so with `Turning.stay`.
- **From the side, a press means whatever is drawn last there.** The painter puts all of it in order (`src/web/letters/stack.ts`), and a hand goes by the same order (`src/web/board/aim-slabs.ts`). So whoever changes one changes the other. When a turned box comes, `standsIn` tells both (`src/web/board/tilts.ts`). And whatever is new at a box is drawn as high as that box is, with the pen from a `PenFor` (`src/web/board/over.ts`).

## A walk, and "Try"

- **`WALK_PAGE` was tried with small models** (`src/board/walk-page.ts`), so whoever changes a word in it tries it again. What they write in another way is forgiven in `src/board/walk-facts.ts`, and the page needn't say so.
- **A step of a walk names boxes, and never places, sizes or times.** What one sees there follows from that, once for all windows: `momentAt` says what is there (`src/board/walk.ts`), and `frame` how the view shows it (`src/board/framing.ts`). So whoever asks which states or arrows one sees asks `Surface.playing` first, and `Surface.leading` says how far the ring and a new arrow are in this picture. Nothing of a step is kept anywhere else.
- **What stands around a board is away during a walk** (`.walks` in `src/web/board/walk-style.ts`), and so is what stands at the edges of boxes (`Ink.isWalk`). A new bar, sign or panel belongs into that line, and whatever listens to keys looks at `Surface.playing`.
- **While somebody tries a page, the board is away** (`src/web/board/trying.ts`), and lets go of the graphics card. So whatever is new on a board stands inside of `.board`, or it would lie over that page.
- **A page that somebody tries looks as it does in an app.** What stands around it (`src/web/try/style.ts`) is in the same shadow root, so each rule there names a class of its own, and never a bare `button`. `browser/try-same.spec.ts` compares every computed style.
