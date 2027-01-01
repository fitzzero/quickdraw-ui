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

A `Room` holds one board, puts the strokes in order, and does them. It needs no browser and no network, and you give it a clock. So it runs wherever your server does:

```ts
import { type Answer, type Hand, Room, type Sent, type Who } from "@fitzzero/quickdraw-ui/board";

const room = new Room(kept, Date.now);

// Your server has asked before this whether they may draw here, and whether `sent.page` is theirs.
function onStroke(sent: Sent, who: Who): Answer {
  const before = room.n;
  const { stroke, ...answer } = room.take(sent, who);
  if (stroke && stroke.n > before) {
    everybody.forEach((one) => one.tell("stroke", stroke));
  }
  return { n: stroke?.n, ...answer };
}
function onHand(hand: Hand, who: Who, page: string): void {
  const known = room.hold(hand, who, page);
  if (known) {
    everybody.forEach((one) => one.tell("hand", { ...known, by: who, page }));
  }
}
```

- **Whoever comes gets `room.start()` first.** That's the whole board as plain data. Store the same from time to time, with all that is in it, and begin with it after a restart. [`store` below](#two-versions-at-once) shows how, so that no other server's work gets lost.
- **`room.take` looks at each stroke before it does it.** What isn't one, it refuses. So nobody has to check what comes from outside. For whoever wants to know it before that, `wrongSent(sent)` and `wrongHand(hand)` say what is wrong, or nothing.
- **What it can't know, your server asks first:** may this person draw on this board, and is `sent.page` theirs? A page can change what it holds itself, and takes back its own strokes. So keep the name that a page has said when it came, and take nothing from that connection with another one. The same goes for the `page` of a hand.
- **A board can get so large, and no larger:** 2,000 boxes on a page, 10,000 with all that its parts repeat, and 100,000 on all pages together. It has 500,000 letters at most: all names, words, states and addresses in the drawing, and all remarks beside it. A stroke that goes beyond that is refused, and says why. Taking something away always works.
- **A stroke that takes longer than a second is refused as a whole,** because nobody else gets an answer from your server meanwhile. `room.patience` is that time in milliseconds. Don't say much less: on a slow server, a stroke with hundreds of changes on a page with 2,000 boxes can need half of it. One with up to five changes is never late.
- **An open board takes memory, and `room.weight` says how much,** roughly and in bytes. One with 25,000 letters takes about 1 MB, and the largest there can be about 45. What its last 400 strokes keep comes on top, mostly 1 to 10 MB. Of that, the drawings from before those strokes take 16 MB at most, and `room.memory` is that number. So add up the boards that are open. When it gets too much, store one at which nobody is, and open it again once somebody comes.
- **`room.hold` hears what a hand does,** and gives back what the others may hear of it: nothing when it isn't one. As long as somebody types in a box, nobody can take that away. `room.leave(page)` is for whoever has gone, and a page that says nothing for four seconds lets go as well.
- **The `Room` writes who has said something,** and no page can choose that. Only an agent's stroke can name somebody else, such as "Ada, in the chat". When it changes words that are there already, its own name stands above them.

## Two versions at once

While a new version of your server starts, the old one still runs. So one of them can open a board that the other has stored, with words in it that it doesn't know. A stored board says which words it can have, and with more than it knows, a `Room` doesn't begin:

```ts
import { isNewer, NewerBoard } from "@fitzzero/quickdraw-ui/board";

let room: Room | undefined;

function open(start: Start): void {
  try {
    room = new Room(start, Date.now);
    room.wrong.forEach(({ line, what }) => console.warn(`Line ${line} of a board: ${what}`));
  } catch (error) {
    if (!(error instanceof NewerBoard)) {
      throw error;
    }
    letGo();
  }
}
/** A newer server has this board. So this one does nothing with it any more. */
function letGo(): void {
  room = undefined;
  everybody.forEach((one) => one.tell("stroke", { isNewer: true }));
}
/** From time to time, and before this server stops. */
async function store(): Promise<void> {
  await database.transaction(async (board) => {
    const there = await board.read();
    if (there && isNewer(there)) {
      letGo();
    } else if (room) {
      await board.write(room.start());
    }
  });
}
```

- **After a `NewerBoard`, leave that board alone:** store nothing, and take no more strokes. `{ isNewer: true }` goes to its pages in the place of the board, and to whoever comes later as well. They say so, and keep what somebody has drawn until the newer server tells them the whole board.
- **Look at what is there before you write,** in one transaction with it, as `store` does. A newer server can have stored a board while you had it open. Whoever writes over that takes out all that only the newer one knows.
- **`send` rejects at a server that has let go of the board.** So `onStroke` throws when there is no `room`. An answer without `n` says that a stroke can't be done, and then the page throws it away.
- **Best of all, only one server has a board open.** What the old one still takes after the new one has opened it gets lost, also when both have the same version. So let the old one store its boards and close its lines first.
- **2026.12.2 and older ones don't look at any of this yet.** [Before your first server with 0.3.0 starts](versions.md#from-2026122-to-030), stop all that still have one of them.
- **The server goes first, then its pages.** A new server knows all that older pages say. A page that is older than its board only looks at it, and a sign says "Load this page again".
- **`room.wrong` is what it couldn't read although the words are the right ones.** Mostly somebody has changed the text by hand. It isn't lost: `room.start()` has the board as it came in `original`, until somebody takes that out.

## Threads

- **A `TalkRoom` beside the `Room` does all of `talk` in memory.** `talks.seat(who)` is the `talk` for one of them, and `talks.follow()` belongs behind each stroke.
- **`say` and `change` of a seat look at what comes, too.** They reject what isn't a word, or one with more than 10,000 letters or 50 boxes, and the error says why. `talks.say(agent, word)` is for what your own server says for an agent, and gives the reason back.
- **Each thread points at boxes with pins of its own,** 1, 2, 3, and one sees those only while it's open. The server counts them, and lets them go along when a box gets another name or another place. It also says whose matter a thread is (`with`), so that only one agent answers.
- **An agent asks something with a word that has `asks: true`.** The next word in that thread is the answer.
- **A note at a box is what the drawing itself says,** for whoever builds it one day: `{ id, says: "Never works without a line", on: "Lesson.Save" }`. On the board it's a small folded corner, and a press reads it.
- **A note with a `step` is one step of [the walk through the drawing](board.md#steps-to-walk-through).** It stands at no box and at no place.

## An agent at the board

An agent reads and writes a drawing as [short text](short-text.md), and never counts in pixels. All of this is in `/bones` and `/board`:

- **`PAGE` and `BOARD_PAGE`** explain the language on two pages. An agent needs nothing else to draw. **`WALK_PAGE`** is a third one, about [the walk through a drawing](board.md#steps-to-walk-through).
- **`forAgent(lies)`** is a whole board as text, with those three pages before it, and with its walk at the end.
- **`change(tree, lines)`** does what an agent has written, line by line. It never throws. It says what it has done, what takes it back, and in which line something is wrong. A line with `isHint` is done all the same: it shows a part in a state that nobody has drawn yet.
- **`tellBoard(lies, lines, newId)`** also reads where pages stand: `line up "Start": Home, Shop`. All `others` of the lines are for `change`.
  The lines about a walk are among them: `step 1: "Here it begins.", show Save, look at Home`. They come back as notes in `beside`, so there is nothing more to do for them. In all lines of one message, a number means the step that had it before that message.
- **`sayRows(rowsOf(lies))`** says how the pages stand, in the same words: `"Start": Home, Shop`. And **`writeSteps(tree, stepsOf(notes))`** says the walk, as the lines that write it.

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
