# quickdraw-ui

One language for drawing an interface, and one engine that runs the drawing on the web and on iOS. People and agents draw an app together, as boxes first. The same drawing then becomes the app.

This has just started, and the first page works: a list of chats that our engine draws from a drawing. [VISION.md](VISION.md) says where it goes.

## Open the lab

You need [Node 24](https://nodejs.org) and [bun](https://bun.sh).

```bash
bun install
bun run dev
```

Open http://localhost:3061. It shows every drawing of this repository as a page: swipe through them, or use the arrow keys. Above the page you pick light or dark, with the names of the boxes or without. The dots at the lower edge are inks: everything is drawn in the one that you pick, and your browser keeps it.

The first page, "Chats", has code behind it and works: make a chat, send a message, watch who comes online. Whoever has no picture shows a letter, and so does everybody until theirs has come. The last three work as well. "Talk" is what somebody finds behind one of those chats: it opens at the newest message, the field below it grows while you write, and somebody else writes now and then. "Plans" has three menus at their buttons, and "High scores" is a list in which somebody rises every now and then. All others show an example. There, a press follows the arrow of the drawing, and below the page you pick its states. Each page with code is also there alone, which is best on a phone: http://localhost:3061/chats/, and in the same way `talk`, `menus` and `scores`. With `?count=1000&costs`, the one with the chats has 1,000 of them, and says what a picture costs. With `?faces`, there's a face in each.

The engine draws the page in the middle, with WebGL2. "Drawn by" gives it to the browser, which lays out the same page as plain HTML, and nothing moves.

http://localhost:3061/garden/ is one page with three looks, and the keys 1, 2 and 3 change them. Nothing moves away and nothing stops working, because a look can't say what is there. Each is one file in `garden`, [garden/README.md](garden/README.md) is all one needs to add another, and `bun run look` says what is still wrong with it.

http://localhost:3061/board/ is a board to draw on, with a mouse or with fingers. Its tools stand at the top, and on a phone near the thumb. Choose the page and pull one, and then boxes, words and buttons in it: a click puts one there, and a pull makes it as large as that. Before you press, the page shows where it goes. With the tool for a box, a line right across another one cuts it in two. Whatever you pull snaps into place: a page to the dots, to the lines of the pages beside it and to the distance that others have from each other, and a box to the size of its neighbors. A thin line says why, and Alt lets go of all of it. After one thing it's "Select" again, which takes whatever is there, and a second press on a tool keeps it. `?` lists all keys. Whatever you select has all of it at the left: what it is, what it says and whether that's only an example, how large it is and where it stands, and a remark for whoever builds it. "States" there draws what a box looks like when it's empty, loading or refused, and the small words at its corner switch between them. "Many" says that it can be there any number of times. A selected row or column also shows how it works: a plain line beside a box that is as large as its content, a number beside one that has one, and a spring beside whatever takes the rest. The mouse on such a line says what a press makes of it, and the page shows it. `E` closes all that and opens it again, `F2` goes into the name, and a right click asks what you can do with a box. With Shift you take several pages, sentences or boxes one after another, or you pull a frame around them. Once a page is selected, a press anywhere on another one takes that page. Then all of them go along with one pull, and you copy, delete and change them together, or put them in a row. For a finger, "Several" in the bar beside the selected page does that. Hold Space to move the board. An arrow has a tool of its own, and also comes out of the dot beside a selected box. The die in the lower right corner turns the board: press one of its four faces, pull it, or use the keys `1` to `4`. From the side, the layers of a page come apart, so one sees what lies in what. With "Try" (`G`), a press on a page makes it fill the window, and it works like an app: a button follows its arrow, a field can be typed in, a switch turns, and a list scrolls. The small button at the right edge leads back to the board, and so do Escape and the back button of a phone. With more than three pages, "Pages" at the lower left or Ctrl+K finds one by its name. The browser keeps what you draw. Ctrl+C and Ctrl+V take a page or a box to another board, or into a chat and back, and several at once stay as they lie to each other. The three dots at the lower left open a menu. The five colors in it are inks: all of the board is drawn in the one that you press, and your browser keeps that, too. "Copy for an agent" in there copies the whole board along with its language. So any agent can draw here without a connection: paste that into its chat, say what you want, and press Ctrl+V on the board with its answer. http://localhost:3061/board/?new begins with an empty board, and http://localhost:3061/board/?demo with a drawing that has arrows, lists, states and parts used again. At http://localhost:3061/board/?ask a question comes to the first box after five seconds, as if there were an agent, and a press on it answers. With `?name=My game`, that stands in the upper corner, as an app puts it there.

http://localhost:3061/together/ has two people at one board, each in a window of their own. There you can cut a line, go on drawing, and put it back. With `?walk`, an agent draws one row of pages after another, and a press on its star follows it.

http://localhost:3061/tried/ is one page that somebody tries, without a board around it.

http://localhost:3061/same/ shows how well the two agree on whatever device opens it: first in numbers, with 2,000 random screens and 200 with a menu at one of their boxes, then as pages that blink between both.

## The folders

| Folder          | What is in it                                                                               |
| --------------- | ------------------------------------------------------------------------------------------- |
| `drawings`      | Some drawings: a chat with its pages, a back end, solid things, and the garden's page.      |
| `garden`        | Looks for one and the same page, each in a file of its own, and how to add another.         |
| `src/draw`      | The words of a drawing as typed code, and `fill`, with which code gives it its data.        |
| `src/bones`     | A drawing as plain data: one tree, its short text, and changes that can be taken back.      |
| `src/code`      | Reads a drawing file and writes one, without running it, for the board and other tools.     |
| `src/board`     | One board, many hands: where a box lands, whose stroke comes first, and a line that breaks. |
| `src/skin`      | How things look: one typed object, in the light and in the dark. `bones` come in five inks. |
| `src/flesh`     | What goes beyond flat colors: runs, shadows, light, and the way from one look to another.   |
| `src/engine`    | The engine: a screen's state, where everything stands, and which shapes that makes.         |
| `src/twin`      | A page as HTML and CSS: there first, and later see-through on top. And one without code.    |
| `src/web`       | The web player. It runs a page: the HTML, what a person does with it, and the picture.      |
| `src/web/board` | A board in the browser: hands, keys and a bar, and what one sees while something is drawn.  |
| `src/web/try`   | A drawn page that fills the window and works, although no code is behind it.                |
| `demo`          | The lab, a board, two at one board, two working chat pages, and test pages.                 |
| `browser`       | Tests that open the demo pages in Chrome, Firefox and Safari's engine.                      |
| `scripts`       | What an app downloads, how fast boards, lists and looks are, checks, and the changelog.     |
| `changes`       | What the next release changes for an app, in one file for each pull request.                |
| `glance`        | A test, run by hand: do agents understand a drawing from its text alone?                    |

## How an app gets it

The package is its own source: TypeScript files, without a build and without npm. An app pins a commit of this repository and compiles the files like its own.

```json
"@fitzzero/quickdraw-ui": "github:fitzzero/quickdraw-ui#<full commit>"
```

It imports one part at a time. This is a whole page, with its state:

```ts
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const chats: Screen<State> = {
  // What is true when it opens.
  start: () => ({ chats: [], draft: "" }),
  // Live data. What it gives back runs when the page closes.
  follow: (set) => server.onChats((chats) => set(() => ({ chats }))),
  // What the boxes of the drawing hold for a state.
  show: ({ chats, draft }, set) =>
    fill(Chats, "Chats", {
      Chat: each(chats, ChatRow, set),
      Draft: { value: draft, onType: (text) => set(() => ({ draft: text })) },
    }),
};
play(element, chats, { skin: bones });
```

- **`show` is called again whenever the state has changed.** The page then changes where something is different, and nowhere else.
- **A row runs again only when its item is another one,** or the third value of `each`, which all rows share. So an item gets replaced, never changed.
- **`null` in place of a function says that nobody can use something right now:** `Save: null` for a button, and `Draft: { value: draft, onType: null }` for a field, as a chat does while there's no connection. The field keeps its words, the focus and the cursor, so whoever was writing goes on afterwards.
- **A row glides to its new place** when its list changes, and those that make room for it do so as well. One that comes fades in, and one that goes fades out. An app has nothing to do for that, because it's the `id` of an item that says which row is which. What one sees is what one presses, also on the way. And only what moves on the screen glides: older messages that come in above a chat move nobody. A look says how many milliseconds it takes, for all lists with `many: { moves: 260 }`, or for those of one in `boxes`, and `0` is at once. Without a word it's 240. Whoever wants less motion gets everything at once.
- **What only the app knows can stand in the drawing all the same:** `text("Ada").example`. So one can judge a list on a board, and the compiler asks code for the real names. In a page that runs, nobody ever sees the example.
- **A picture shows what code gives it:** `Face: { src: person.photo, says: person.name }`. It fills its box, cut to the round corners of that, and with `fit: "whole"` one sees all of it. Until it has come, and with `src: null`, the first letter of `says` stands there, so nobody ever sees a hole, and nothing moves when it comes. `says` is also what a screen reader says. With `""`, the picture is only there for the eye. Beside a name, write `letter: person.name` in its place: one sees the letter, and nobody hears the name twice. A logo that one sees through gets `letter: ""` as well, or its letter shows behind it in the HTML of a build until the page runs. A server on another address has to allow that a page draws its pictures (`Access-Control-Allow-Origin`), and a box of more than 256 pixels in one direction only shows its letter so far.
- **Give the rows of a long list a height,** such as `row.many.high(72)`. From 200 rows on, only those around what one sees exist then, so a list of 1,000 costs no more than one of 200. That works for rows below each other. The browser's own search only finds words in rows that exist.
- **A chat opens at its newest message** with `Messages: column.rest.scrollsFromTheEnd({ ... })`. Whoever is at the end stays there, and whoever has scrolled up sees the same as before, whatever comes in at both ends. What one sends oneself comes into sight wherever one was, as long as it's in the state when the press is over. So show it at once, and let the server confirm it later.
- **A field gets higher with what somebody writes** when the drawing says `field("Write a message").linesUpTo(5)`: one line at first, and five at most. Enter does what `onEnter` says, and Shift+Enter begins a new line. Whoever reads a chat above it doesn't get pushed by that, and a button beside it stays at its lower edge with `.at("bottom")`.
- **A menu opens at its button** when the drawing says so: `column.over("Chats").below("More")`. Give it `onClose`, and the page does the rest: it finds room for it, closes it with Escape and with a press beside it, goes through it with the arrow keys, and tells a screen reader at the button whether it's open. One menu is enough for all rows of a list. It opens at the row that somebody has pressed, and `show` fills it for that one.
- **A plain box called `Main`, `Header`, `Footer` or `Nav` becomes that element in the HTML,** for the first one on the page outside of what lies on top, with `Header` and `Footer` outside of `Main`.
- **While you develop, let the page say what is wrong with it:** `play(element, chats, { skin: bones, checks: watch(console.warn) })`, with `watch` from `/checks`. It names rows that run for nothing, a button without words, a picture that one doesn't see, and a style sheet that reaches in. Leave it out of what you ship.
- **An app that keeps its state somewhere else** hands over a page instead of a screen: `const page = play(element, fill(...), { skin: bones })`, and then `page.show(fill(...))` for every change.
- **Whoever goes back to a page is where they were,** at the same row and with the same thing in focus, when the app keeps `page.place()` with the address. That's plain data. The rows can come up to two seconds later, and others can have come above them. Whoever goes on begins at the start of the next page, with the focus on its title, and what both pages have stays where it is, such as the list in a sidebar. `page.show(next, { skin })` brings another look along, in the same picture. Space, Page Down and their like move the largest list of a page.

```ts
function go(address: string): void {
  history.replaceState(page.place(), "");
  history.pushState(null, "", address);
  page.show(pageAt(address), { at: "start" });
}
addEventListener("popstate", ({ state }) => {
  page.show(pageAt(location.pathname), { at: state ?? "start" });
});
```

`bones` is the first skin. A look says more: colors that run into each other, shadows, light, and what happens below the mouse. It's one object for one drawing:

```ts
import { dress } from "@fitzzero/quickdraw-ui/flesh";

const office = dress(Chats, {
  name: "Office",
  behind: { fill: 0xfaf9f6ff },
  kinds: { button: { round: 8, shadow: { far: 1, soft: 3, strong: 0.1 } } },
  boxes: { "New chat": { fill: 0x2155c4ff, ink: 0xffffffff } },
  // ...
});
page.wear(office);
```

- **The compiler holds it against the drawing.** It refuses a box that isn't there, and every word about what is there, in which order, and what's in what.
- **`wear` puts another skin on an open page.** From one look to another, that takes 300 ms, and nothing jumps. What somebody has typed and opened stays, and so does the place they have scrolled to. Whoever wants less motion gets it at once.
- **An app that stays in `bones` loads nothing of it.**
- **`larger(skin, 1.5)`** from `/skin` is for whoever has told their device that they want larger words. What holds words grows with them.

A board in an app is one call. It brings its own tools and keys, and it needs an element with a size:

```ts
import { alone } from "@fitzzero/quickdraw-ui/board";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";

const board = openBoard(element, { wire: alone(), skin: bones });
```

`alone()` is a board without a server, for one person. With a server, the app writes a `Wire` once. `demo/together/seat.ts` is one, for a server in the same window.

- **Coming back is the app's part, and sending again is the board's.** When a line breaks, `send` rejects. Once it's back, `follow` tells the whole board again, and the board sends the same stroke once more. The server's `Room` knows it by its `id`, so nothing is there twice. Whoever follows again while the line is up hears the whole board first as well, because the board does that once a stroke is missing.
- **`line` says whether the line is up, and whether one may draw.** Without a line, one goes on drawing, and a sign says that it's kept. Whoever may only look has the hand, "Select" and "Try", and nothing to draw with, from that moment on.
- **`hand` and `hands` carry what somebody does right now:** where they point, what they have selected, what they pull, and the thin lines that say what that is in line with. A `Room` that hears it with `hold` lets nobody take away the box in which somebody types.
- **`talk` carries what people and agents say to each other,** in threads beside the drawing. An app that leaves it out has none of them on the page. Each thread points at boxes with pins of its own, 1, 2, 3, and one sees those only while it's open. The server counts them, and lets them go along when a box gets another name or another place. It also says whose matter a thread is (`with`), so that only one agent answers. A `TalkRoom` does all of that in memory, beside a `Room`.
- **An agent asks something with a word that has `asks: true`.** The next word in that thread is the answer.
- **A note at a box is what the drawing itself says,** for whoever builds it one day: `{ id, says: "Never works without a line", on: "Lesson.Save" }`. On the board it's a small folded corner, and a press reads it. The `Room` writes who has sent it, and no page can choose that.
- **Whoever else is there has a round sign at the upper right edge.** A press on it follows them, until one moves the board oneself. For that, `by` in `hands` and in each stroke says who it is: `id`, `name`, and `isAgent` for an agent.
- **A box shows its states at its corner,** such as "filled", "loading" and "empty", and a press shows another one. Until then one sees the first that has something in it, such as the rows of a list, and no errors. Which one somebody looks at is only in their own window, and the server hears nothing of it. When somebody else, or an agent, draws in a state that one doesn't see, its word lights up for a moment.
- **People try a page that they have drawn, and the app has nothing to do for it.** With "Try", the page fills the element of the board, and an arrow says what a press does. Whatever others draw meanwhile is there at once, and nothing that one does there changes the drawing. The board only loads what this takes once somebody chooses the tool. It adds one entry to the browser's history, so the back button of a phone leads back to the board and not out of the app.
- **People copy and paste, and the app has nothing to do for it.** Ctrl+C, Ctrl+X and Ctrl+V are for the board while it has the focus and nobody types. In a frame of another site, its buttons for that need `allow="clipboard-read; clipboard-write"`.
- **`ink: ink("violet")` says what all of it is drawn in,** also one's own hand, and `board.setInk` changes that while the board is open. `ink` and the list `INKS` come from `/skin`, with `bone`, `violet`, `blue`, `amber` and `green`. Without one, the bones are in `bone`: off-black on off-white, and the other way round at night. With `onInk`, people choose one in the board's menu at the lower left, and the app hears each time that it's another one, so that it can keep its `name`. Without `onInk` there is nothing to choose, because it would be gone the next time. The drawing stays as it is, and everybody sees it in an ink of their own. Only other people and agents have colors, and nobody gets one that looks like one's own ink.
- **`corners: { start, end }`** puts an element of the app into each upper corner, such as its menu with the name of the board, and a button to share it. They stand there with the board's own things, and lie over nothing. That's inside of the board's shadow root: their buttons and links look like those of the board, words in a `span` end with dots where there is no room, and no style sheet of the app reaches them. Because they share that shadow root, an unprefixed class name of the app can meet one of the board's own rules, so ids or a prefix spare one that.
- **`cover: { top: 60 }`** says how much of the upper edge the app itself lies over. Nothing of the board hides behind that.

The same page also works without a board, for instance beside what an agent has just drawn:

```ts
import { readText } from "@fitzzero/quickdraw-ui/bones";
import { tryPage } from "@fitzzero/quickdraw-ui/web/try";

const { tree } = readText(text);
const page = tryPage(element, { tree, page: "Shop", skin: bones, onLeave: () => page.close() });
```

`page.show(tree)` is for a drawing that has changed, and `page.at()` says which page one is on by now.

An app with style sheets of its own puts the element into a shadow root. Otherwise a rule such as `button { padding: 8px }` moves things on the page, and the engine doesn't know about it.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) has the steps, and [CLAUDE.md](CLAUDE.md) has the rules of the code. The license is [MIT](LICENSE).
