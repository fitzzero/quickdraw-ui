# The garden

One page, many looks. The page is a drawing, [your-chats.ts](https://github.com/fitzzero/quickdraw-ui/blob/main/drawings/your-chats.ts). A look is one file in this folder. It says how everything on the page looks, and it has no words for what is there. So every button stays where it's meant to be and goes on working, whatever a look says.

Four are here: [bones](https://github.com/fitzzero/quickdraw-ui/blob/main/garden/bones.ts), in the ink of the board, [office](https://github.com/fitzzero/quickdraw-ui/blob/main/garden/office.ts), for every day, [quickdraw](https://github.com/fitzzero/quickdraw-ui/blob/main/garden/quickdraw.ts), dark glass and light, and [night](https://github.com/fitzzero/quickdraw-ui/blob/main/garden/night.ts), a city after dark, with its sidebar at an angle.

## Add yours

1. Write `garden/<name>.ts`. Every file here is a look, so nobody else has to hear about it.
2. `bun run look <name>` says what is still wrong with it, and puts pictures of it into `test-results/looks`.
3. `bun run dev` shows it at http://localhost:3061/garden/?look=<name>. The switch at the lower edge and the keys 1 to 5 change the look, and yours is number 5. `&text=1.5` is for larger words, and `&count=1000` for more chats.

This is a whole look, by day and at night, and nothing is wrong with it:

```ts
import { dress, palette } from "@fitzzero/quickdraw-ui/flesh";
import YourChats from "../drawings/your-chats";

const { above, below, side, pane, ink, soft, line, rim, mint, shadow } = palette({
  //       by day      at night
  above: [0xf6fcf9ff, 0x17231eff],
  below: [0xe2f2eaff, 0x0f1814ff],
  side: [0xd3e9deff, 0x1b2b24ff],
  pane: [0xffffffff, 0x23352dff],
  ink: [0x14281fff, 0xe4f1ebff],
  soft: [0x4b6358ff, 0xa9c0b5ff],
  line: [0xb6d7c8ff, 0x3a5549ff],
  rim: [0x5b8573ff, 0x6f9a87ff],
  mint: [0x0b6b4bff, 0x5fd3a6ff],
  shadow: [0x14281fff, 0x000000ff],
});
/** What the screen is there for. */
const first = {
  ...{ fill: mint, edge: mint, ink: mint.on },
  hover: { fill: mint.darker(12), edge: mint.darker(12) },
  press: { fill: mint.darker(26), edge: mint.darker(26), shadow: "none" },
} as const;

export default dress(YourChats, {
  name: "Mint",
  words: { font: "system-ui, sans-serif", size: 15, weight: 400, line: 22 },
  behind: { fill: { from: above, to: below } },
  paper: { ink, hint: soft, ring: mint, mark: mint.at(25), shadow },
  kinds: {
    screen: { pad: 0, gap: 0 },
    row: { gap: 12 },
    column: { gap: 4 },
    title: { words: { size: 20, weight: 700, line: 28 } },
    picture: { fill: { from: mint.lighter(12), to: mint }, ink: mint.on, round: 10 },
    button: {
      ...{ pad: [8, 16], wide: 44, high: 44, round: 10, line: 1, middle: true },
      ...{ fill: pane, edge: line, words: { weight: 600 } },
      shadow: { far: 1, soft: 3, strong: 0.15 },
      hover: { edge: mint },
      press: { fill: pane.mix(mint, 12), shadow: "none" },
      off: { fill: pane.mix(below, 60), edge: line.mix(pane, 40), ink: soft, shadow: "none" },
    },
    link: {
      ...{ pad: [8, 12], high: 44, round: 10 },
      hover: { fill: mint.at(8) },
      press: { fill: mint.at(16) },
      on: { fill: mint.at(13), ink: mint.mix(ink, 40) },
    },
    field: { pad: [0, 14], high: 48, round: 10, line: 1, fill: pane, edge: rim },
  },
  many: { pad: [8, 12] },
  over: {
    ...{ pad: 20, gap: 14, round: 16, fill: pane },
    shadow: { far: 10, soft: 36, strong: 0.25 },
  },
  boxes: {
    "Your chats.Sidebar": { pad: [16, 12], gap: 12, fill: side },
    "Your chats.Bar": { pad: [0, 16] },
    "Your chats phone.Bar": { pad: [0, 12] },
    "Your chats.Main": { pad: [24, 16], gap: 16 },
    Recent: { pad: [8, 12], ink: soft, words: { size: 13, line: 18 } },
    User: { pad: [6, 8], round: 10 },
    "User menu": { pad: 6, gap: 2 },
    "New Chat": first,
    Create: first,
    List: { gap: 8 },
    Chat: {
      ...{ pad: [14, 16], gap: 0, round: 12, line: 1, fill: pane, edge: line },
      hover: { edge: mint },
      press: { fill: pane.mix(mint, 12) },
    },
    "Chat title": { words: { weight: 600 } },
    About: { ink: soft, words: { size: 13 } },
  },
});
```

**A look is made of colors, of room and of time,** and each of them can have a name. So it stands there once, and the editor knows it. Colors have [`palette`](../docs/looks.md#each-color-once) for that. All else is a plain object:

```ts
import { palette, type BoxLook } from "@fitzzero/quickdraw-ui/flesh";

const { pane, mint } = palette({ pane: [0xffffffff, 0x23352dff], mint: [0x0b6b4bff, 0x5fd3a6ff] });
const round = { small: 10, large: 16 } as const;
const ms = { quick: 90, calm: 240 } as const;

const card: BoxLook = {
  ...{ fill: pane, round: round.large, moves: ms.calm },
  hover: { fill: pane.mix(mint, 6), ms: ms.quick },
};
```

**All words of a look stand in [Looks](../docs/looks.md#where-a-look-says-something),** which is the page for whoever writes one for an app: what `kinds`, `boxes` and all others are for, what one can say about a box, and how a look says what is special at night. Two things are special about this page:

- **`many`** is each chat in the list, and also each recent chat in the sidebar. **`over`** is the dialog, the menu, the drawer of the phone, and the note.
- **`User` is a button that holds others.** So it takes the colors of `button`, but its room, its corners and how thick its edge is come from `row`, or from its own line in `boxes`.

And no switch is on this page. When a look has a `toggle` all the same, it's for [the parts to take](../docs/parts.md), which wear these four looks as well.

## The boxes

This is the drawing: what each box is called, what it is, and what is already said about its size. In `boxes`, a name needs as much of what is around it as it takes to mean only one: `Chat`, but `"Your chats.Bar"`, because the phone has a `Bar`, too. And what you say about `"Your chats.Sidebar"` also counts for the one on the phone, which is the same. Words with `example` behind them only show what could stand there: the page has others, longer and shorter ones.

```
Your chats: screen, 1280 x 800, row
  Sidebar: 280 wide
    Brand: row
      Logo: picture, 32 x 32
      Quickdraw: title "quickdraw", rest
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

First the compiler reads it. It refuses a word that no look has, such as `hidden` or `order`, and a box that isn't in the drawing. Then a browser opens the page on a desk (1280 × 800) and on a phone (390 × 844), by day and by night. It opens the menu and the dialog, empties the list, and makes all words twice as large. In each of these:

- **One can read all words.** They have 4.5 to 1 against what is behind them. That's also for hints, for the letter where a picture is missing, for what nobody can use right now, and for what is below the mouse or held down.
- **A finger can hit everything.** Each button, link and field is at least 44 × 44.
- **Nothing is cut off.** No word is larger than its box or goes on in the next line, and no box sticks out of the one around it. So two lines have to fit into the 72 of a chat.

`bun run test:browser -- -g <name>` tries the rest: that it looks the same whoever draws it, our engine or the browser, and that everything one can do on the page still works.

## What helps

- **Say it in `kinds`,** and keep `boxes` for the few that are special.
- **One strong color is enough.** Keep it for what the screen is there for, and for the place one is at.
- **The drawing has the last word about some sizes.** A chat is 72 high, whatever is in it, and its words begin at the top. Lines of 22 and 18, a `gap` of 2 and a `pad` of 15 fill that exactly.
- **Larger words need more room, and get it:** a box grows with them, and a row goes on in the next line. So a look does nothing for that. One word alone has to fit into its box on a phone, also at twice the size. It does with narrow letters, or with little `pad`.
- **An edge goes all around a box.** For one line below it, take a shadow that isn't soft: `{ far: 1, soft: 0, strong: 0.15 }`.
- **Whatever scrolls cuts off what reaches out of it,** light, shadows and sides, too. That's `Main` and `Places`, so give `Main` some `pad`.
