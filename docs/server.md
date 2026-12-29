# A server for boards

[A board in an app](board.md) knows only one way out: its `Wire`. `alone()` is one without a server. For people and agents at the same board, the app writes one, over whatever line it already has.

## In the browser: a `Wire`

These five are all that a board needs. `line` stands for your own socket here:

```ts
import type { Wire } from "@fitzzero/quickdraw-ui/board";

const wire: Wire = {
  // The name of this open page. Its strokes, its hand and its undo go by it.
  page: crypto.randomUUID(),
  // The whole board first, and then every stroke, in order.
  follow: (heard) => line.on("stroke", heard),
  // One stroke of this page. The answer says what became of it.
  send: (sent) => line.ask("stroke", sent),
  // What somebody does right now, at most 20 times a second. Nobody keeps it.
  hand: (hand) => line.tell("hand", hand),
  hands: (heard) => line.on("hand", heard),
};
```

[`demo/together/seat.ts`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/together/seat.ts) is a whole one, for a server in the same window.

- **Coming back is the app's part, and sending again is the board's.** When a line breaks, `send` rejects. Once it's back, `follow` tells the whole board again, and the board sends the same stroke once more. The server's `Room` knows it by its `id`, so nothing is there twice. Whoever follows again while the line is up hears the whole board first as well, because the board does that once a stroke is missing.
- **`line` says whether the line is up, and whether one may draw.** Without a line, one goes on drawing, and a sign says that it's kept. Whoever may only look has the hand, "Select" and "Try", and nothing to draw with, from that moment on.
- **`hand` and `hands` carry what somebody does right now:** where they point, what they have selected, what they pull, and the thin lines that say what that is in line with.
- **`by` in `hands` and in each stroke says who it is:** `id`, `name`, and `isAgent` for an agent. So one sees who else is there, and can [follow them](by-hand.md#look-around).
- **`talk` carries what people and agents say to each other,** in threads beside the drawing. An app that leaves it out has none of them on the page.

## On the server: a `Room`

A `Room` holds one board, puts the strokes in order, and does them. It needs no browser, no network and no clock, so it runs wherever your server does:

```ts
import { type Answer, Room, type Sent, type Who } from "@fitzzero/quickdraw-ui/board";

const room = new Room(kept);

function onStroke(sent: Sent, who: Who): Answer {
  const before = room.n;
  const { stroke, isTaken, wrong } = room.take(sent, who, Date.now());
  if (stroke && stroke.n > before) {
    everybody.forEach((one) => one.tell("stroke", stroke));
  }
  return { n: stroke?.n, isTaken, wrong };
}
```

- **Whoever comes gets `room.start()` first.** That's the whole board as plain data. Keep the same somewhere from time to time, and begin with it after a restart.
- **`room.take` looks at each stroke before it does it.** What isn't one, it refuses. So nobody has to check what comes from outside. For whoever wants to know it before that, `wrongSent(sent)` and `wrongHand(hand)` say what is wrong, or nothing.
- **`room.hold(hand, who, page, Date.now())`** hears what a hand does. Then nobody can take away the box in which somebody types. `room.leave(page)` is for whoever has gone.
- **The `Room` writes who has said something,** and no page can choose that.

## Threads

- **A `TalkRoom` beside the `Room` does all of `talk` in memory.** `talks.seat(who)` is the `talk` for one of them, and `talks.follow()` belongs behind each stroke.
- **Each thread points at boxes with pins of its own,** 1, 2, 3, and one sees those only while it's open. The server counts them, and lets them go along when a box gets another name or another place. It also says whose matter a thread is (`with`), so that only one agent answers.
- **An agent asks something with a word that has `asks: true`.** The next word in that thread is the answer.
- **A note at a box is what the drawing itself says,** for whoever builds it one day: `{ id, says: "Never works without a line", on: "Lesson.Save" }`. On the board it's a small folded corner, and a press reads it.
- **A note with a `step` is one step of [the walk through the drawing](board.md#steps-to-walk-through).** It stands at no box and at no place.

## An agent at the board

An agent reads and writes a drawing as [short text](short-text.md), and never counts in pixels. All of this is in `/bones` and `/board`:

- **`PAGE` and `BOARD_PAGE`** explain the language on two pages. An agent needs nothing else to draw.
- **`forAgent(lies)`** is a whole board as text, with those pages before it.
- **`change(tree, lines)`** does what an agent has written, line by line. It never throws. It says what it has done, what takes it back, and in which line something is wrong.
- **`tellBoard(lies, lines, newId)`** also reads where pages stand: `line up "Start": Home, Shop`. All `others` of the lines are for `change`.
- **`sayRows(rowsOf(lies))`** says how the pages stand, in the same words: `"Start": Home, Shop`.

`lies` is how a board lies there right now. Only the app knows how large its pages are:

```ts
import { change, find } from "@fitzzero/quickdraw-ui/bones";
import { forAgent, type Lies, tellBoard } from "@fitzzero/quickdraw-ui/board";

const lies = (): Lies => ({
  ...{ tree: room.tree, places: room.places, notes: room.notes },
  // What says no size is as large as a phone here.
  sizeOf: (page, tree) => {
    const { wide = 390, high = 844 } = find(tree, page).box;
    return { wide, high };
  },
});

const toRead = (): string => forAgent(lies());
function onLines(lines: string, who: Who): readonly string[] {
  const { beside, others, wrong } = tellBoard(lies(), lines, () => crypto.randomUUID());
  const drawn = change(room.tree, others);
  const about = { id: crypto.randomUUID(), page: who.id, at: room.n };
  const answer = onStroke({ ...about, changes: drawn.did.map(({ done }) => done), beside }, who);
  const lost = [...wrong, ...drawn.wrong].map(({ line, what }) => `line ${line}: ${what}`);
  return [...lost, ...answer.wrong];
}
```
