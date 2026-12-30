# A board in an app

A board is one call. It brings its own tools and keys, and it needs an element with a size:

```ts
import { alone } from "@fitzzero/quickdraw-ui/board";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";

const board = openBoard(element, { wire: alone(), skin: bones });
```

`alone()` is a board without a server, for one person. It can begin with a drawing as text, or with [what you have kept of a board](#keep-it-without-a-server). For more people, the app writes a `Wire`: [A server for boards](server.md).

**A page that a board fills needs one line of its own:** `html { overscroll-behavior: none; }`. Without it, a finger that pulls a bar to the side goes back in the history, in Chrome on a touch screen, and the board is gone. That's a matter of the page, so the board can't say it by itself.

**A page can be older than its board,** for example in a tab that has been open since yesterday. Then one can only look at the board, and a sign asks to load the page again. Whoever keeps it meanwhile keeps all of it as it was, also what this page doesn't know. The app has nothing to do for that, with or without a server.

What people can do there is on a page of its own: [Drawing by hand](by-hand.md). An app has nothing to do for any of it. It only has to know that trying a page adds one entry to the browser's history, so the back button of a phone leads back to the board and not out of the app.

## Keep it without a server

`wire.start()` is the whole board as plain data: the drawing, where its pages stand, the sentences beside it, and its steps. `alone` takes the same, and goes on with it:

```ts
import { alone, type Start } from "@fitzzero/quickdraw-ui/board";

const kept = localStorage.getItem("board");
const wire = alone(kept === null ? "" : (JSON.parse(kept) as Start));
// It hears the whole board first, and then each stroke.
wire.follow(() => localStorage.setItem("board", JSON.stringify(wire.start())));

const board = openBoard(element, { wire, skin: bones });
```

What people say in threads isn't in there. For that, and for a second person, [it takes a server](server.md).

## What you can say about it

- **`ink: ink("violet")` says what all of it is drawn in,** also one's own hand. `ink` and the list `INKS` come from `/skin`. Without one, the bones are in `bone`: off-black on off-white, and the other way round at night. The drawing stays as it is, and everybody sees it in an ink of their own. Only other people and agents have colors, and nobody gets one that looks like one's own ink.
- **With `onInk`, people choose their ink in the board's menu,** and the app hears each time that it's another one, so that it can keep its `name`. Without `onInk` there is nothing to choose, because it would be gone the next time.
- **`light: "night"` says in which light one sees it,** or `"day"`, for an app that has a switch for that. Without it, the board goes with the device. What a browser draws by itself there goes along, such as a scrollbar, and so does a page that somebody tries. Only paper always has the colors of the day.
- **`corners: { start, end }` puts an element of the app into each upper corner,** such as its menu with the name of the board, and a button to share it. They stand there with the board's own things, and lie over nothing. That's inside of the board's shadow root: their buttons and links look like those of the board, words in a `span` end with dots where there is no room, and no style sheet of the app reaches them. Because they share that shadow root, an unprefixed class name of the app can meet one of the board's own rules, so ids or a prefix spare one that.
- **`cover: { top: 60 }`** says how much of the upper edge the app itself lies over. Nothing of the board hides behind that.
- **In a frame of another site,** the board's buttons for copy and paste need `allow="clipboard-read; clipboard-write"`.

## Steps to walk through

With steps, a board has a button at its lower left, "Walk through it, 9 steps", and [one key goes on](by-hand.md#walk-through-it). Each step says some words, and names what appears with it and what one looks at:

```ts
const steps = [
  { says: "Ada writes something and presses Send.", looks: ["Ada.Write"] },
  { says: "It's there at once.", shows: ["Ada.List.New"], looks: ["Ada"] },
  { says: "Then it goes to the server.", shows: ["Server.Door", "Ada.Write.Send -> Server.Door"] },
];
const notes = steps.map(({ says, ...step }, n) => ({
  id: `step ${n}`,
  says,
  step: { n, ...step },
}));

const board = openBoard(element, {
  wire: alone({ n: 0, text, beside: { notes } }),
  skin: bones,
  step: Number(new URLSearchParams(location.search).get("step")),
  onStep: (step) => history.replaceState(null, "", step ? `?step=${step}` : location.pathname),
});
```

**An agent writes the same with one line for each step,** and [`tellBoard`](server.md#an-agent-at-the-board) makes these notes of them:

```
step 1: "Ada writes something and presses Send.", look at Ada.Write
step 2: "It's there at once.", show New, look at Ada
step 3: "Then it goes to the server.", show Door, Send -> Door
```

- **A step names boxes, and never places, sizes or times.** So the same walk works on a phone and on a desk, and whoever moves a box or gives it another name has nothing to do for the steps.
- **`shows` is what appears with it:** a box with all that is in it, an arrow such as `"Save -> Done"` by the whole addresses of both, or a state such as `"Ada.List.empty"`. What no step shows is there from the beginning, and a page on which nothing is there yet waits for its first box. A dialog is open while the steps are about it. An arrow comes with its boxes. One that a step names draws itself, once they are there.
- **`looks` is what the view shows:** boxes, or `""` for the whole board. A single box on a page gets a ring. Without `looks`, the view stays where it is, unless one couldn't see or read there what has just come, or where a new arrow leads.
- **A screen reader hears the words of a step,** and then what has come with it: "Now there: Door, service."
- **`n` puts them in order.** A new one between two others gets a number between theirs.
- **A step is a note beside the drawing,** as a sentence is. So it takes the same way to a server and to everybody else, an undo takes it back, and it's in what you keep.
- **`stepsOf(notes)`** from `/board` has them in their order, for instance for a list of all steps beside the board.
- **`step` opens the board at that one,** and the first one is 1. Without it the board opens as always. **`onStep`** hears at which one somebody is, and nothing once they are back on the board.
- **Your own corners are away during a walk,** as all bars are. So whatever somebody needs then stands outside of the board.

## What you can ask it

- **`board.look("Home.Save")`** brings a page or a box into sight, and `board.look("")` the whole board.
- **`board.where("Home.Save")`** says where one sees it right now, in pixels of the element.
- **`board.walk(3)`** goes to the third step, and `board.walk()` back to the board.
- **`board.setInk(ink)`** draws all of it in another ink, while the board is open.
- **`board.setLight("day")`** does the same with the light, and `board.setLight()` lets the board go with the device again.
- **`board.close()`** ends it.

## A drawn page without a board

A page that somebody has drawn also [works like an app](by-hand.md#try-it) where there is no board, for instance beside what an agent has just written:

```ts
import { readText } from "@fitzzero/quickdraw-ui/bones";
import { tryPage } from "@fitzzero/quickdraw-ui/web/try";

const { tree } = readText(text);
const page = tryPage(element, { tree, page: "Shop", skin: bones, onLeave: () => page.close() });
```

`page.show(tree)` is for a drawing that has changed, and `page.at()` says which page one is on by now. `leastOf: (name) => ({ wide: 616, high: 400 })` says how large a page is at least. That's for a part, which often says nothing about it itself. With `inDark(bones)` from `/skin`, or `inLight(bones)`, a page stays in that light, whatever the device does.
