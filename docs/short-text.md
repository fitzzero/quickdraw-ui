# A drawing as short text

One drawing, two notations. [Typed code](drawing.md) is what a repository keeps, because the compiler refuses a wrong word. The short text is for the board and for talking: one line a box, and any agent reads it at first sight. Both say the same fifteen things and nothing else: no conditions, no loops, no expressions.

`readText` and `writeText` from `/bones` read and write the short text, and `readCode` and `writeCode` from `/code` do the same with a file of typed code. All four mean the same drawing, so nothing gets lost [on the way from a board into a file](#from-a-board-into-a-file), and back.

## The fifteen

|                        | The short text                                                                            | Typed code                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1 box                  | `Name: fact, fact`                                                                        | `Name: box.fact.fact`                                                                                             |
| 2 inside               | indented below it. In an address a dot says so: `Home.Sidebar`                            | in the brackets of the box around it: `column({ … })`                                                             |
| 3 screen               | `Home: screen, 1280 x 800`                                                                | `Home: screen.wide(1280).high(800)({ … })`                                                                        |
| 4 side by side         | `row`, `row, wraps`. Without it, from top to bottom                                       | `row({ … })`, `row.wraps({ … })` or `column({ … })`, also `service.column({ … })`. Only a screen may leave it out |
| 5 kind                 | `Save: button`, `Mute: switch, on`, `Loud: slider`, `Size: choice "S", "M", row`, `table` | `Save: button`, `Mute: toggle.on`, `Loud: slider`, `Size: choice("S", "M").row`, `table({ … })`                   |
| 6 words                | `Save: button "Save changes"`, `Who: text "Ada", example`                                 | `Save: button("Save changes")`, `Who: text("Ada").example`                                                        |
| 7 size                 | `280 wide`, `64 high`, `12 thick`, `rest`, `1 line`, `up to 5 lines`                      | `.wide(280)`, `.high(64)`, `.thick(12)`, `.rest`, `.lines(1)`, `.linesUpTo(5)`                                    |
| 8 many                 | `many`                                                                                    | `.many`                                                                                                           |
| 9 state                | `only in empty`                                                                           | `.onlyIn("empty")`, or `.states({ empty: { … } })` when all inside have one                                       |
| 10 scrolls             | `scrolls`, `scrolls from the end`                                                         | `.scrolls`, `.scrollsFromTheEnd`                                                                                  |
| 11 over                | `over Home`                                                                               | `.over("Home")`                                                                                                   |
| 12 place               | `top middle`, `400 behind Home`, `turned 30 left`, `below Me`, `placed`                   | `.at("top middle")`, `.behind("Home", 400)`, `.turned(30, "left")`, `.below("Me")`, `.placed`                     |
| 13 the same part again | `same as Home.Sidebar`, `same as Sidebar, as signed out`                                  | `same("Home.Sidebar")`, `same("Sidebar").as("signed out")`                                                        |
| 14 arrow               | at the end: `Save -> Confirm: opens`                                                      | at the box it starts from: `.to("Confirm", "opens")`                                                              |
| 15 field               | `for Email`, `takes email`, and `only in wrong` for a mistake                             | `.for("Email")`, `.takes("email")`, and `.onlyIn("wrong")` for a mistake                                          |

The names of two kinds are others in typed code: a switch is a `toggle` there, because `switch` is taken, and a 3D model is a `model`, because a name can't start with a number. [The words of a drawing](drawing.md) says what each word means.

## The short text on one page

```
One line is one box.
 1 box       Name: fact, fact. The name comes first, then the facts in any order
 2 inside    lines indented below a box are inside it. In an address a dot says so: Home.Sidebar
 3 screen    Home: screen, 1280 x 800
 4 row       what is inside goes from left to right. Without it, from top to bottom.
             A box called Row or Column only puts others in order and shows nothing itself.
             One called Main is what the page is about, without its menu and bar
             row, wraps: whatever doesn't fit beside the others begins the next line, such as cards or tags
 5 kind      title, text, picture, button, link, field, choice, switch, tick, slider, 3D model,
             service, database, files, queue, job, external.
             on: a switch or tick that is on, or the button or link of the page one is on, such as a tab.
             disabled: a button, link, field, choice, switch, tick or slider that is there but can't be used
             choice: one out of a list, which the app gives. Size: choice "Choose a size".
             With takes search, one types to filter a long list: Who: choice "A name", takes search (and with several, chips: Guests: choice "Names", takes search, several).
             With row or column, all of them lie open on the page: Size: choice "S", "M", "L", row.
             With several, one can take any number of them: Extras: choice "Bag", "Tag", several
             tick: a small box to check, such as Packed: tick "Packed", on
             slider: one pulls a knob along a line, for a number such as how loud: Loud: slider. It shows no words.
             So a text in the line before says what it's for: Loud label: text "Loudness", for Loud
             table: all rows in it line up, column by column. The first row that isn't many is its head.
             A column is as wide as its head says (60 wide, or rest), or else as its widest words
 6 words     Save: button "Save changes" is what the screen says. "Save": button has it as its name too.
             Links, fields, choices, switches and ticks say something as well: "Mute": switch.
             example: whatever only the app knows, such as a name, a number or a time. Who: text "Ada", example.
             Count: text "12 people", example. In a list each row says its own. Without `example`, all of them say "Ada"
             A long text gets as many lines as it needs. Title: text "Ada", 1 line stays in one line and ends in "…",
             and with up to 3 lines, it does that after the third
 7 size      280 wide, 64 high, 12 thick (a solid slab). Without a size a box is as big as what is inside,
             and across it fills the box around it. But in a row, a button, link, field, choice, switch, tick or
             slider keeps its own height, in the middle, and so does a picture or 3D model with a height.
             rest: all the room the others leave
             a field is one line high. 4 lines: always so high. up to 5 lines: one line at first, and it grows
 8 many      one is drawn, any number can be there
 9 state     only in empty: there only in the state "empty" of the box around it
10 scrolls   it can hold more than fits, and opens at its first entry.
             scrolls from the end: it opens at its last one, such as the newest message of a chat
11 over      over Home: lies on Home and takes no room. It covers all of it, unless it has a size or a place
12 place     middle, left, right, top, bottom, top left, top middle, bottom middle, left middle, right middle:
             it sits there, only as big as what is inside. turned 30 left. 400 behind Home, in front of Home,
             right of Home, left of Home, above Home, below Home.
             A menu opens at its button: Menu: over Home, below More, right. Then their right edges are in line.
             That can be a button in a part that Home shows, too: below Bar.More
             placed: only code knows where, such as the name of a line in a chart. Until then it isn't there
13 same as   same as Home.Sidebar: the same part once more. A box at the top that is no screen is a part for all pages.
             same as Sidebar, as signed out: here it always shows that part in its state "signed out", with all that is in it.
             In two states at once: as signed out, as empty. And as usual takes that back
14 arrow     at the end of the drawing, one a line, from box to box: Save -> Confirm: opens.
             What stands behind the colon is free.
             Buttons in one box whose arrows lead to boxes in different states of another are tabs:
             Mine -> My name: shows, where My name is only in mine.
             unfolds opens and closes a box in its place: Question -> Answer: unfolds, where Answer is only in open
15 field     a text that says "for Email" belongs to the field Email. Before it, it's the field's label. After it,
             it's a hint, or what is wrong with it: Mistake: text "That's no address", for Email, only in wrong.
             Such a text can be for a choice, a slider or a switch, too.
             takes email: what somebody types there. Also: password, new password, code, name, phone, number, web address,
             search, and the parts of an address: street, postcode, city, region, country. "Email": field, takes email.
             A phone shows the right keys for it, and the browser can fill it in.
             takes date, birthday, time or color: a press opens the calendar, the clock or the palette of the device
             takes picture: somebody chooses one of theirs, takes a photo with a phone, or drops one there. Photo: field,
             takes picture. And takes files is the same for files of any kind, one or several
A name has no . : , or quotes in it and is used once among neighbors. Where it fits two boxes, use the address.
If one of the two is inside the other, the name alone means the outer one.
In an arrow and in an address a name stands without quotes.
```

## Small changes

Agents send these in place of a whole text. They are orders to a tool, and never stand in a drawing. `PAGE` from `/bones` is both of these pages as one text, for whoever hands them to an agent.

```
add Toolbar.Print: button "Print", after Save     or: first, last, before Save. Without it: last
set Toolbar.Save: 120 wide, not many              changes only what it names. "not" takes a fact away
move Stats: into Header, first                    or: after Save. Two neighbors swap places that way
rename Explorer: Files                            everything that points to it follows
remove Stats                                      with everything inside
add Save -> Confirm: opens
remove Save -> Confirm
add Shop.Totals: row                              with everything that is indented below it
  Sum: text "Sum", rest
  Amount: text "$12"
add Print: button, after Question                 a neighbor says where, so it needs no address
move Confirm: to the top level                    out of the box it's in. There, it's a part for all pages
add Panel.Confirm: same as Confirm                so its old place still shows it
add Save -> Confirm: closes                       if it's there already, it says this now
```

**They're read kindly.** `box` for a plain box, a comma in place of the first colon, `64px high`, `at bottom`, quotes around a name and a list with numbers all do no harm. What nobody understands is left out, and the answer names it: ``line 3: I don't know `red`, so it's left out``. An address that fits no box, or two, is never guessed.

**A new text for a field needs no place.** `add Mistake: text "That's no address", for Email, only in wrong` goes below that field. Its first text is the label and goes above it, unless it says what is wrong, and every other one below.

**A name can hold an arrow or curly quotes,** and it comes back as somebody has written it. So that nobody takes those for anything else, the text has them in quotes: `Checkout "→" Paid: screen`. A line that changes such a box does without them, so an agent can say the name as it reads it in a sentence: `remove Checkout → Paid`. Between two boxes called `Checkout` and `Paid`, that's still an arrow.

**`change(tree, lines)` from `/bones` does them,** and says for each one what it did and what takes it back. It never throws. A board sends the same changes as data.

## A drawing as data

`readText` gives you a `tree`, and what `drawing({ ... })` gives you is one as well. This finds all buttons that lead nowhere:

```ts
import { entries, readText, short } from "@fitzzero/quickdraw-ui/bones";

const { tree } = readText(text);
const isLeading = new Set(tree.arrows.map(({ from }) => from));
const lost = entries(tree).filter(({ box, path }) => box.kind === "button" && !isLeading.has(path));
console.log(lost.map(({ path }) => short(tree, path)));
```

- **A `tree` is plain data that nobody changes.** `boxes` are those at the top, each with its `name`, its facts, and what is `inside`. `arrows` each go `from` one box `to` another, by whole addresses. `change` gives back a new one.
- **`entries(tree)`** has every box with its whole address, its `path`, in the order in which they are written.
- **`find(tree, "Home.Save")`** is the box that this address means. It throws when there is none, and when it could be two.
- **`short(tree, path)`** is the shortest address that still means that box, for whoever reads it. It never throws. When there is no such box, it's one that means no other either.

### In a finished app

`drawing({ ... })` puts a drawing in order and looks for mistakes in it, each time a page begins. A build can do that once, and give the page the data that comes out. `writeData` from `/code` writes it as a file of JavaScript. This is a plugin for esbuild:

```ts
import { pathToFileURL } from "node:url";
import type { Tree } from "@fitzzero/quickdraw-ui/bones";
import { writeData } from "@fitzzero/quickdraw-ui/code";
import type { Plugin } from "esbuild";

/** In finished files, `src/drawing.ts` is the data that it makes. */
export const asData: Plugin = {
  name: "drawing as data",
  setup: ({ onLoad }) =>
    onLoad({ filter: /[\\/]src[\\/]drawing\.ts$/ }, async ({ path }) => {
      const { default: tree } = (await import(pathToFileURL(path).href)) as { default: Tree };
      return { contents: writeData(tree) };
    }),
};
```

- **What a table, a choice or a slider needs comes along,** and only for what this drawing has. In typed code, those three words bring it. Data has no words, so the file begins with a line for each.
- **The compiler goes on reading `drawing.ts`.** Leave the plugin out while you develop, so a mistake in the drawing still shows in the console.
- **Node runs `drawing.ts` for this.** That needs Node 22.18 or newer, and the package from npm.
- **Vite and Rollup take the same text from `load`,** and webpack takes it from a loader.
- **For a package with another name,** there is `writeData(tree, { from: "./draw" })`. Each line then begins there, such as `./draw/table`.
- **A page that shows such data needs none of the words of a drawing.** With several pages and esbuild, take `fill` and `each` from `/draw/fill`, and `words`, `bold`, `code` and `link` for a text from `/draw/text`. `/draw` has all of them as well. But esbuild gives a page every file to which its imports lead, as soon as any page uses it. So from `/draw`, each page also loads the words with which another one draws, such as one with the lab.

**When a drawing comes another way,** such as from a JSON file, bring that along yourself before you show it. Each has a door of its own, so take only what your drawing has:

```ts
import { bringChoices } from "@fitzzero/quickdraw-ui/draw/choice";
import { bringSliders } from "@fitzzero/quickdraw-ui/draw/slider";
import { bringTables } from "@fitzzero/quickdraw-ui/draw/table";

bringTables();
bringChoices();
bringSliders();
```

`write`, `tryPage` and `quickdraw-ui build` need none of this.

## From a board into a file

Whatever people and agents have drawn becomes the `drawing.ts` of an app, and the app runs just that:

```ts
import { readText } from "@fitzzero/quickdraw-ui/bones";
import { writeCode } from "@fitzzero/quickdraw-ui/code";

const { tree, wrong } = readText(text);
wrong.forEach(({ line, what }) => console.warn(`line ${line}: ${what}`));
writeFileSync("drawing.ts", writeCode(tree));
```

- **`text` is the board as text,** such as `start().text` of [a `Room`](server.md#on-the-server-a-room). Ctrl+C on a board copies its pages as such a text, too.
- **`wrong` says what couldn't be read,** and in which line. That isn't in the drawing then, so look at it first. Only what has `isHint` is: a page shows a part `as signed out`, and nobody has drawn that state yet.
- **A small name gets a capital letter:** `save` on the board is `Save` in the file, where small words are those of `fill`. Arrows, places and parts go along. For whatever else names a box, `addressInCode(tree, "Home.save")` from `/code` says how it's called there: for the steps of a walk, a note, or a look.
- **For a package that isn't called ours,** such as a copy of it, there's `writeCode(tree, { from: "./draw" })`.
- **Back again,** `readCode(ts, code)` reads such a file, with `import ts from "typescript"`. That has to be TypeScript 5 or 6, because 7 lets nobody else use its parser. It gives a `tree` and `wrong` as well, and never runs anything in the file. `writeText(tree)` is a board again.
