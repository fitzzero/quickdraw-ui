# The garden

One page, many looks. The page is a drawing, [your-chats.ts](../drawings/your-chats.ts). A look is one file in this folder. It says how everything on the page looks, and it has no words for what is there. So every button stays where it's meant to be and goes on working, whatever a look says.

Three are here: [bones](bones.ts), in the ink of the board, [office](office.ts), for every day, and [quickdraw](quickdraw.ts), dark glass and light.

## Add yours

1. Write `garden/<name>.ts`. Every file here is a look, so nobody else has to hear about it.
2. `bun run look <name>` says what is still wrong with it, and puts pictures of it into `test-results/looks`.
3. `bun run dev` shows it at http://localhost:3061/garden/?look=<name>. The switch at the lower edge and the keys 1 to 4 change the look, and yours is number 4. `&text=1.5` is for larger words, and `&count=1000` for more chats.

This is a whole look, and nothing is wrong with it:

```ts
import { dress } from "@fitzzero/quickdraw-ui/flesh";
import YourChats from "../drawings/your-chats";

/** What the screen is there for. */
const first = {
  fill: 0x0b6b4bff,
  edge: 0x0b6b4bff,
  ink: 0xffffffff,
  hover: { fill: 0x0a5a40ff, edge: 0x0a5a40ff },
  press: { fill: 0x084833ff, edge: 0x084833ff, shadow: "none" },
} as const;

export default dress(YourChats, {
  name: "Mint",
  words: { font: "system-ui, sans-serif", size: 15, weight: 400, line: 22 },
  behind: { fill: { from: 0xf6fcf9ff, to: 0xe2f2eaff } },
  paper: {
    ink: 0x14281fff,
    hint: 0x51695eff,
    ring: 0x0b6b4bff,
    mark: 0x0b6b4b40,
    shade: 0x14281f66,
    shadow: 0x14281fff,
    names: 0x51695eff,
    depths: [0],
  },
  kinds: {
    screen: { pad: 0, gap: 0 },
    row: { gap: 12 },
    column: { gap: 4 },
    title: { words: { size: 20, weight: 700, line: 28 } },
    picture: { fill: { from: 0x16805bff, to: 0x0b6b4bff }, ink: 0xffffffff, round: 10 },
    button: {
      pad: [8, 16],
      wide: 44,
      high: 44,
      round: 10,
      line: 1,
      middle: true,
      words: { weight: 600 },
      fill: 0xffffffff,
      edge: 0xa9cfbfff,
      shadow: { far: 1, soft: 3, strong: 0.15 },
      hover: { edge: 0x0b6b4bff },
      press: { fill: 0xe2f2eaff, shadow: "none" },
      off: { fill: 0xeef5f1ff, edge: 0xcfe0d8ff, ink: 0x5b7167ff, shadow: "none" },
    },
    link: {
      pad: [8, 12],
      high: 44,
      round: 10,
      hover: { fill: 0x0b6b4b14 },
      press: { fill: 0x0b6b4b29 },
      on: { fill: 0x0b6b4b21, ink: 0x084833ff },
    },
    field: { pad: [0, 14], high: 48, round: 10, line: 1, fill: 0xffffffff, edge: 0x5b8573ff },
  },
  many: { pad: [8, 12] },
  over: {
    pad: 20,
    gap: 14,
    round: 16,
    fill: 0xffffffff,
    shadow: { far: 10, soft: 36, strong: 0.25 },
  },
  boxes: {
    "Your chats.Sidebar": { pad: [16, 12], gap: 12, fill: 0xd3e9deff },
    "Your chats.Bar": { pad: [0, 16] },
    "Your chats phone.Bar": { pad: [0, 12] },
    "Your chats.Main": { pad: [24, 16], gap: 16 },
    Recent: { pad: [8, 12], ink: 0x3f574cff, words: { size: 13, line: 18 } },
    User: { pad: [6, 8], round: 10 },
    "User menu": { pad: 6, gap: 2 },
    "New Chat": first,
    Create: first,
    List: { gap: 8 },
    Chat: {
      pad: [14, 16],
      gap: 0,
      round: 12,
      line: 1,
      fill: 0xffffffff,
      edge: 0xc4dfd3ff,
      hover: { edge: 0x0b6b4bff },
      press: { fill: 0xe2f2eaff },
    },
    "Chat title": { words: { weight: 600 } },
    About: { ink: 0x51695eff, words: { size: 13 } },
  },
});
```

## Where a look says something

- **`name`** is what the switch calls it.
- **`words`** are the letters of the whole page: `font`, `size`, `weight`, and in `line` how high a line is. If you like, `track` for more room between two letters, and `caps: true` for capitals only. Nothing loads a font, so name some that devices have, and end with `sans-serif` or `serif`.
- **`behind`** is what the page lies on: a `fill`, and if you like `dots: { every: 32, size: 1, ink: 0x14281f40 }`.
- **`paper`** has the colors that belong to no box: `ink` for words, `hint` in an empty field, `ring` around what has the focus, `mark` over words that somebody marks, `shade` between a dialog and the page below it, `shadow` for all shadows, and `names` for the names of boxes, which only a drawing shows. `depths: [0]` says that a box has no fill of its own.
- **`kinds`** says how each kind of box looks: `screen`, `row`, `column`, `title`, `text`, `picture`, `button`, `link` and `field`.
- **`many`** is for one of many: each chat in the list, and also each recent chat in the sidebar.
- **`inOver`** is for what is inside of something that lies on top.
- **`over`** is for what lies on top: the dialog, the menu, the drawer of the phone, the note.
- **`boxes`** is for a single box, by its name.
- **`dark`** is the look at night. It has a `paper` of its own, and a `behind`, in which `dots` is only their color. Of the others it has only what gets another color there. Without `dark`, the page looks the same by day and by night.

Where several of them fit a box, the one further down in this list counts, word by word. Three things are easy to miss:

- **`over` and `inOver` leave alone what one can press.** So a button looks the same inside of a dialog.
- **A button that holds others, such as `User`, only takes the colors of `button`,** with its shadow and its light. Its room, its corners and how thick it is come from `row`, or from its own line in `boxes`.
- **A `picture` with a `fill` needs an `ink` as well.** Until a picture has come, and for whoever has none, its box shows a letter in that color. Once the picture is there, the `fill` is gone, also where one sees through the picture. The edge lies on it.

## What it says about a box

All sizes are pixels. A color is `0xRRGGBBAA`. The last two digits say how much one sees of it, from `00` to `ff`, and `0` is no color.

- **`pad`** is the room inside: `12`, or `[8, 16]` for above and below, and for the sides. **`gap`** is the room between the boxes in it.
- **`apart`** is how far a menu stands from its button, when the drawing puts it there. Without it, that's `6`.
- **`wide` and `high`** are the least it gets, where the drawing gives it no size.
- **`round`** says how round its corners are, and **`line`** how thick its edge is. The edge lies inside, and takes no room.
- **`words`** are its letters, where they are others than those of the page, such as `{ size: 13, line: 18, caps: true }`. With **`middle: true`** they stand in the middle.
- **`fill` and `edge`** are a color, or two or three that run into each other: `{ from, via, to, goes }`. `via` can stay away, and `goes` is `"down"`, `"right"`, `"down right"` or `"up right"`. **`ink`** is the color of its words.
- **`shadow`** is `{ far, soft, strong }`: how far down it falls, over how many pixels it ends, and how much one sees of it, from 0 to 1. Or `"none"`.
- **`glow`** is the same for light around it, and **`light`** is the color of that.
- **`moves`** is for one of many: in so many milliseconds it glides to its new place when its list changes, or fades in or out when it comes or goes. Without it, that's `240`, and with `0` all of it is at once. In `many` it's for all lists, and in `boxes` for those of one.
- **`crossed: true`** draws a cross from corner to corner, for a picture that isn't there yet.
- **`hover` and `press`** say what is different while the mouse is on it, and while somebody holds it down: `fill`, `edge`, `ink`, `shadow`, `glow` or `light`. With `ms`, it takes so many milliseconds.
- **`thick`** makes a thing of a box: one sees so many pixels of its side, below its lower edge. Leave that much room there. In `hover` and `press`, **`rises`** says how many pixels it comes toward the hand, or goes into the page with a number below zero, and **`leans`** by how many degrees at most it leans toward the mouse. All that is in it goes along. For these three words, take `dress` from `@fitzzero/quickdraw-ui/solid`.
- **`on` and `off`** say the same for the place one is at, such as the link "Chats", and for what nobody can use right now, such as "Create" without a name.

In `dark`, only `fill`, `edge`, `ink` and `light` can be others, also inside of `hover`, `press`, `on` and `off`. So nothing moves when it gets dark. And no box gets another size or place below the mouse: whatever `rises` only looks nearer.

## The boxes

This is the drawing: what each box is called, what it is, and what is already said about its size. In `boxes`, a name needs as much of what is around it as it takes to mean only one: `Chat`, but `"Your chats.Bar"`, because the phone has a `Bar`, too. And what you say about `"Your chats.Sidebar"` also counts for the one on the phone, which is the same. Words with `example` behind them only show what could stand there: the page has others, longer and shorter ones.

```
Your chats: screen, 1280 x 800, row
  Sidebar: 280 wide
    Brand: row
      Logo: picture, 32 x 32
      "quickdraw": title, rest
    Places: rest, scrolls
      "Home": link
      "Chats": link, on
      "Recent": text
      Recent chat: link "Weekend", example, many
      "Game": link
      "High Scores": link
    User: button, row
      Face: picture, 36 x 36
      Who: rest
        My name: text "Ben", example
        My email: text "ben@example.com", example
    User menu: 200 wide, over Places, bottom left
      "Profile": link
      "Account": link
      "Sign Out": button
  Page: rest
    Bar: 64 high, row
      Page name: text "Your chats", rest
      "GitHub": link
    Main: rest, scrolls
      Head: 800 wide, row, top middle
        Heading: title "Your Chats", rest
        "New Chat": button
      List: 800 wide, top middle
        Chat: 72 high, many, only in filled
          Chat title: text "Weekend", example
          About: text "5 members · Dec 26", example
        Nothing yet: text "You don't have any chats yet.", top middle, only in empty
        First one: button "Create Your First Chat", top middle, only in empty
      Toast: row, over Page.Main, bottom middle
        What happened: text "“Weekend” would open here.", example, rest
        Close: button "✕"
  Name the chat: 444 wide, over Your chats, middle
    Question: title "Create New Chat"
    "Chat Title": field
    Buttons: row, right
      "Cancel": button
      "Create": button

Your chats phone: screen, 390 x 844
  Bar: 64 high, row
    Menu: button "☰"
    Page name: text "Your chats", rest
    "GitHub": link
  Main: same as Your chats.Main, rest
  Sidebar: same as Your chats.Sidebar, over Your chats phone, left
  Name the chat: same as Your chats.Name the chat, 358 wide, over Your chats phone, middle
```

## What every look has to hold

First the compiler reads it. It refuses a word that no look has, such as `hidden` or `order`, and a box that isn't in the drawing. Then a browser opens the page on a desk (1280 × 800) and on a phone (390 × 844), by day and by night. It opens the menu and the dialog, empties the list, and makes all words half as large again. In each of these:

- **One can read all words.** They have 4.5 to 1 against what is behind them. That's also for hints, for the letter where a picture is missing, for what nobody can use right now, and for what is below the mouse or held down.
- **A finger can hit everything.** Each button, link and field is at least 44 × 44.
- **Nothing is cut off.** No word is larger than its box or goes on in the next line, and no box sticks out of the one around it. So two lines have to fit into the 72 of a chat.

`bun run test:browser -- -g <name>` tries the rest: that it looks the same whoever draws it, our engine or the browser, and that everything one can do on the page still works.

## What helps

- **Say it in `kinds`,** and keep `boxes` for the few that are special.
- **One strong color is enough.** Keep it for what the screen is there for, and for the place one is at.
- **The drawing has the last word about some sizes.** A chat is 72 high, whatever is in it, and its words begin at the top. Lines of 22 and 18, a `gap` of 2 and a `pad` of 15 fill that exactly.
- **On a phone, larger words need more lines.** A chat is 108 high then, and a long name takes two of them. It fits with narrow letters, or with little `pad`.
- **An edge goes all around a box.** For one line below it, take a shadow that isn't soft: `{ far: 1, soft: 0, strong: 0.15 }`.
- **Whatever scrolls cuts off what reaches out of it,** light, shadows and sides, too. That's `Main` and `Places`, so give `Main` some `pad`.
