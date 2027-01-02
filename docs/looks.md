# Looks

A drawing knows no color, no font and no room between two boxes. All of that is a skin: one typed object, which `play` gets. It never says what is there, so a page in another skin is the same page.

```ts
play(element, dinner, { skin: withoutNames(bones) });
```

## The bones

`bones` from `/skin` shows a drawing as a drawing: paper and thin lines, by day and by night. The device says which of the two it is.

- **`withoutNames(bones)`** leaves out the names of the boxes. They help while you draw, and nobody wants them in an app.
- **`inked(ink("violet"))`** is the same in another ink. There are `bone`, `violet`, `blue`, `amber` and `green`, and `INKS` has all of them.
- **`larger(skin, 1.5)`** shows how a page looks in larger letters. Nobody needs it for whoever has set them in their browser: [`play` does that by itself](accessibility.md#larger-letters-other-colors-another-language). So all sizes in a look are meant for letters of 16 pixels.
- **`inDark(skin)` and `inLight(skin)`** are only the one side of it, whatever the device says.

## A look of your own

A look says more: colors that run into each other, shadows, light, and what happens below the mouse. It's one object for one drawing. This is a whole one for [the small app](../README.md#use-it-in-an-app), and it begins with the bones at night:

<img src="pictures/looks.webp" width="830" alt="The small app four times: in the bones, in two looks of the garden, and in the one below." />

```ts
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";

const start = asLook(withoutNames(inDark(bones)));

export default dress(Drawing, {
  ...start,
  name: "Evening",
  behind: { fill: { from: 0x3b2a4dff, to: 0x15101eff } },
  paper: { ...start.paper, depths: [0] },
  kinds: {
    ...start.kinds,
    title: { words: { size: 20, weight: 800, line: 30 } },
    button: { pad: [10, 16], high: 44, round: 22, fill: 0xffb454ff, ink: 0x2a1a05ff },
    field: { ...start.kinds.field, round: 22, fill: 0xffffff14, edge: 0xffffff66 },
  },
  boxes: {
    Dish: { pad: [10, 14], round: 16, fill: 0xffffff14 },
    Votes: { ink: 0xffd9a0ff, words: { weight: 700 } },
  },
});
```

- **A color is `0xRRGGBBAA`,** and all sizes are pixels. The compiler only knows that it's a number. So `0xffb454`, without the last two digits, is one as well: a green that one can see through.
- **`kinds`** says how all buttons look, and **`boxes`** is for a single box, by its name.
- **In the bones, a box in a box has a darker ground.** `depths: [0]` takes that away from all of them.
- **A look can't ask for a state.** So what looks different in one is a box of its own, such as `Late: text("Water it today").onlyIn("late")`, and gets its own line in `boxes`.
- **The compiler holds it against the drawing.** It refuses a box that isn't there, and every word about what is there, in which order, and what's in what.
- **What it adds to an app** stands in [Speed](speed.md#what-an-app-downloads).
- **[The lab](lab.md) shows it on all of your app at once:** every part and page, by day and by night, with long words, and with buttons that nobody can press.

[All words of a look](#where-a-look-says-something) stand further down. And [garden/README.md](../garden/README.md#what-every-look-has-to-hold) has what every look of ours has to hold: that one can read all words, for instance, and that a finger can hit everything.

## Each color once

In most looks, one color stands in many places: the blue of a button is also the ring around what has the focus, and at night both are another blue. `palette` gives each color a name, with the one for the day and the one for the night. So the look itself says everything once. This is a whole one for the small app, by day and at night:

```ts
import { dress, palette } from "@fitzzero/quickdraw-ui/flesh";
import Drawing from "./drawing";

const { page, pane, ink, soft, line, brand, shadow } = palette({
  //      by day      at night
  page: [0xfaf9f6ff, 0x1c1d21ff],
  pane: [0xffffffff, 0x2a2c32ff],
  ink: [0x23262dff, 0xeceae5ff],
  soft: [0x545a66ff, 0xb2b6bfff],
  line: [0x8d887bff, 0x7b808cff],
  brand: [0x2155c4ff, 0x3a6fe0ff],
  shadow: [0x23262dff, 0x000000ff],
});

export default dress(Drawing, {
  name: "Office",
  words: { font: "system-ui, sans-serif", size: 15, weight: 400, line: 22 },
  behind: { fill: page },
  paper: { ink, hint: soft, ring: brand, mark: brand.at(25), shadow },
  kinds: {
    screen: { pad: 16, gap: 10 },
    title: { words: { size: 20, weight: 700, line: 30 } },
    button: {
      ...{ pad: [10, 16], high: 44, round: 8, fill: brand, ink: brand.on },
      hover: { fill: brand.darker(12) },
      press: { fill: brand.darker(26) },
    },
    field: {
      ...{ pad: [0, 14], high: 48, round: 8, line: 1, words: { size: 16 } },
      ...{ fill: pane, edge: line },
    },
  },
  boxes: {
    Dish: { pad: [10, 14], gap: 12, round: 10, line: 1, fill: pane, edge: pane.mix(ink, 12) },
    Votes: { ink: soft },
  },
});
```

Whoever wants another blue changes one line. The ring, the marked words and the button below the mouse go along, and so do the words on it.

| One says                                | And gets                                                                                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `brand`                                 | Its color for the side that one sees                                                                                                                 |
| `brand.at(25)`                          | A quarter of it: what lies below shines through                                                                                                      |
| `pane.mix(ink, 4)`                      | 4 hundredths of the way to another color. With the color of the words, that's darker by day and lighter at night, so one line is right on both sides |
| `brand.darker(12)`, `brand.lighter(12)` | So far on the way to black, or to white                                                                                                              |
| `brand.on`                              | What one can read on it: white, or black where white has less than 4.5 to 1. So it's never less than that                                            |
| `brand.day`, `brand.night`              | The two numbers, for code that draws                                                                                                                 |

- **What comes out of a color is one as well.** So `page.mix(brand, 10).at(80)` works, and it can have a name of its own: `const thin = line.mix(page, 35)`.
- **All shares are hundredths,** so a quarter is `25`. The compiler says so when somebody writes `0.25`. It also knows all names of your palette.
- **With one number,** such as `brand: 0x2155c4ff`, a color is the same by day and at night. So is every number that stands in the look itself, and that works in all places.
- **A color in there can be see-through,** such as `shade: [0x23262d47, 0x0a0b0d99]`. But `on` can't know what shines through then. So take it from the full color, and not from `brand.at(25)`.
- **`palette` comes from `/flesh`,** also for a look whose [`dress` comes from `/solid`](#things-that-one-can-press).

**For an app with two brands, a look is a function of the color.** That's plain code, and each brand gets a look of its own:

```ts
import { asLook, dress, palette, type Tone } from "@fitzzero/quickdraw-ui/flesh";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";

const start = asLook(withoutNames(bones));
const office = (name: string, brand: Tone) =>
  dress(Drawing, {
    ...{ ...start, name },
    paper: { ...start.paper, ring: brand, mark: brand.at(25) },
    kinds: {
      ...start.kinds,
      button: { pad: [10, 16], high: 44, round: 8, fill: brand, ink: brand.on },
    },
  });

const { blue, green } = palette({
  blue: [0x2155c4ff, 0x3a6fe0ff],
  green: [0x0b6b4bff, 0x5fd3a6ff],
});
export const [lake, wood] = [office("Lake", blue), office("Wood", green)];
```

## By day and by night

A look has two sides as soon as one of its colors has. The device says which of the two it is, also while the page is open. All colors of the bones have two as well, and `asLook` leaves them like that. So this look only says what is another one:

```ts
import { asLook, dress, palette } from "@fitzzero/quickdraw-ui/flesh";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";

const start = asLook(withoutNames(bones));
const { above, below, ink, soft, plate, rim, brand, shadow } = palette({
  //       by day      at night
  above: [0xfff8edff, 0x3b2a4dff],
  below: [0xf6e3c8ff, 0x15101eff],
  ink: [0x33220fff, 0xf5edffff],
  soft: [0x6b5640ff, 0xb9a9cbff],
  plate: [0xffffffff, 0xffffff14],
  rim: [0x8a6a48ff, 0xffffff66],
  brand: [0x9a3412ff, 0xffb454ff],
  shadow: [0x33220fff, 0x000000ff],
});

export default dress(Drawing, {
  ...start,
  name: "Kitchen",
  behind: { fill: { from: above, to: below } },
  paper: { ink, hint: soft, ring: brand, mark: brand.at(25), shadow },
  kinds: {
    ...start.kinds,
    button: { pad: [10, 16], high: 44, round: 22, fill: brand, ink: brand.on },
    field: { ...start.kinds.field, round: 22, fill: plate, edge: rim },
  },
  boxes: {
    Dish: { pad: [10, 14], round: 16, fill: plate, shadow: { far: 2, soft: 8, strong: 0.15 } },
    Votes: { ink: brand, words: { weight: 700 } },
  },
  dark: { boxes: { Votes: { ink: 0xffd9a0ff } } },
});
```

- **`dark` is only for what is special at night,** and says as little as you like, also in `paper` and `behind`. What it says counts more than the color that stands in the same place for both sides. What it doesn't say stays as it is.
- **It only has colors:** `fill`, `edge`, `ink` and `light`, also inside of `hover`, `press`, `on`, `off` and `wrong`. So nothing moves when it gets dark.
- **The page around it** gets its color from your HTML. In [the small app](../README.md#use-it-in-an-app), `light-dark(...)` says both.

## One look for several drawings

`dress` holds a look against one drawing, because `boxes` names what is in there. All the rest can be the same for each page of an app:

```ts
import { asLook, dress, type WholeLook } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Chats from "../chats/drawing";
import Dinner from "./drawing";

const start = asLook(withoutNames(inDark(bones)));
const evening: WholeLook = {
  ...start,
  name: "Evening",
  behind: { fill: { from: 0x3b2a4dff, to: 0x15101eff } },
  paper: { ...start.paper, depths: [0] },
};

export const chats = dress(Chats, { ...evening, boxes: { Chat: { round: 16 } } });
export const dinner = dress(Dinner, { ...evening, boxes: { Dish: { round: 16 } } });
```

- **The next page brings its look along:** `page.show(next, { skin: chats })`. With [several pages](pages.md#all-of-them), `pages` can hand `{ chats, dinner }` to each `Page<Shared, "/chats", State, Look>`, whose `skin: (_now, look) => look.chats` picks its own, and `() => import("./evening")` loads a look only for whoever wears it.
- **When one drawing has all pages in it,** one `dress` is enough.
- **For what several drawings share,** such as a bar, `boxes` can begin with the same lines: `boxes: { ...bar, Chat: { round: 16 } }`.

## Where a look says something

- **`name`** is what a switch between looks can call it.
- **`words`** are the letters of the whole page: `font`, `size`, `weight`, and in `line` how high a line is. If you like, `track` for more room between two letters, and `caps: true` for capitals only. Where `fonts` doesn't bring one along, name some that devices have, and end with `sans-serif` or `serif`.
- **`fonts`** are the files of its letters, by the names that `words` gives them: `fonts: { Inter: inter }`, with `import inter from "./inter.woff2"`. Their letters come before an open page puts this look on, and [a finished page](pages.md#what-a-build-writes) asks only for those of the look that one sees.
- **`names`** are the letters for the names of the boxes. Without it, none shows its name.
- **`marks`** says how [some words of a text stand out](#words-that-stand-out).
- **`behind`** is what the page lies on: a `fill`, and if you like `dots: { every: 32, size: 1, ink: 0x14281f40 }`. In `dark`, `dots` is only their color, and `0` takes them away. With `far: { from: 0x5f8df52e, to: 0xb04cc824 }`, two soft lights stand far behind the page, one to the left and one to the right, as of a city at night.
- **`paper`** has the colors that belong to no box, and it needs five of them: `ink` for words, `hint` in an empty field, also for a choice in which nothing is chosen, `ring` around what has the focus, `mark` over words that somebody marks, and `shadow` for all shadows. Without `shade`, what lies between a dialog and the page below it is 40 hundredths of the shadow, and without `names`, the names of boxes look like hints. `depths` is the `fill` of boxes that say none themselves: the first color is for those right on the page, the next one for those inside of them. Without it, no box has one of its own, and `depths: [0]` says the same when a look begins with the bones. And it has [the colors for charts](#colors-for-charts).
- **`kinds`** says how each kind of box looks: `screen`, `row`, `column`, `title`, `text`, `picture`, `button`, `link`, `field`, `choice`, `toggle`, `tick`, and `box` for a plain one. Without a `choice`, a closed one looks like your `field`, and without a `tick`, it takes its colors from `toggle`.
- **`many`** is for one of many: each row of a list.
- **`placed`** is for a word that [code gives a place](code.md#words-in-a-sketch), such as the name of a line in a chart. Several of them often stand right below each other, so it's small, and has no edge. It can also lie on something in a strong color, such as the roof of a tower in [a scene](scenes.md). With the color of the page as its `fill`, and `cc` at the end of that, one can still read it there.
- **`low`** is for what holds others inside of a low row, where there's little room.
- **`inOver`** is for what is inside of something that lies on top.
- **`over`** is for what lies on top: a dialog, a menu, a note.
- **`options`** is for the list of options that opens at a [choice that takes search](drawing.md#choosing). When a look says `options` (or `"Size.Options"` or `"Size.Option"` in `boxes`), a plain closed `choice` on a computer opens that list as well, in place of the browser's own; on a phone, the browser's own stays.
- **`boxes`** is for a single box, by its name. When two boxes have the same one, say a bit more: `"Dinner.Dish"`. For an [open choice](drawing.md#choosing) such as `Size`, `"Size"` dresses the group or track around the answers, and `"Size.Option"` dresses each answer—as a bar of buttons when it gives them a box (`fill`, `pad`, `round`, `line`, `middle` or `on`), or else with its circle or tick. For a choice whose list opens on a press, `"Who.Options"` dresses that list and `"Who.Option"` each row in it.
- **`dark`** is [what is special at night](#by-day-and-by-night).

Where several of them fit a box, the one further down in this list counts, word by word. Three things are easy to miss:

- **`over` and `inOver` leave alone what one can press.** So a button looks the same inside of a dialog.
- **A button that holds others only takes the colors of `button`,** with its shadow and its light. Its room, its corners and how thick its edge is come from `row` or `column`, or from its own line in `boxes`.
- **A `picture` with a `fill` needs an `ink` as well.** Until a picture has come, and for whoever has none, its box shows a letter in that color. Once the picture is there, the `fill` is gone, also where one sees through the picture. The edge lies on it.

## What it says about a box

All sizes are pixels. A color is one [out of a palette](#each-color-once), or a number, `0xRRGGBBAA`. The last two digits say how much one sees of it, from `00` to `ff`, and `0` is no color.

- **`pad`** is the room inside: `12`, or `[8, 16]` for above and below, and for the sides. **`gap`** is the room between the boxes in it.
- **`apart`** is how far a menu stands from its button, when the drawing puts it there. Without it, that's `6`.
- **`wide` and `high`** are the least it gets, where the drawing gives it no size.
- **`round`** says how round its corners are, and **`line`** how thick its edge is. The edge lies inside, and takes no room.
- **`words`** are its letters, where they are others than those of the page, such as `{ size: 13, line: 18, caps: true }`. With **`middle: true`** they stand in the middle. And **`marks`** is for [those of them that stand out](#words-that-stand-out).
- **`fill` and `edge`** are a color, or two or three that run into each other: `{ from, via, to, goes }`. `via` can stay away, and `goes` is `"down"`, `"right"`, `"down right"` or `"up right"`. **`ink`** is the color of its words.
- **`shadow`** is `{ far, soft, strong }`: how far down it falls, over how many pixels it ends, and how much one sees of it, from 0 to 1. Or `"none"`.
- **`glow`** is the same for light around it, and **`light`** is the color of that.
- **`moves`** is for one of many: in so many milliseconds it glides to its new place when its list changes, or fades in or out when it comes or goes. Without it, that's `240`, and with `0` all of it is at once. In `many` it's for all lists, and in `boxes` for those of one.
- **`crossed: true`** draws a cross from corner to corner, for a picture that isn't there yet.
- **`hover` and `press`** say what is different while the mouse is on it, and while somebody holds it down: `fill`, `edge`, `ink`, `shadow`, `glow` or `light`. With `ms`, it takes so many milliseconds. A field that [takes files](drawing.md#files-and-pictures) also looks like `hover` while somebody holds some over it.
- **`on` and `off`** say the same for the one that somebody has chosen, such as the tab they are on, and for what nobody can use right now. Without `on`, that one looks as if somebody held it down. And a row of a list or of a table for which a look says neither has the color of marked words then, `mark`. The `ink` of both is also for the words of a `text` or a `title` in there, unless `boxes` gives these an `ink`, or they lie on a `fill` of their own.
- **`wrong`** says it for a field, a choice, a slider or a switch with [something wrong](drawing.md#fields). Its edge is always thicker then, by a pixel or more, because not everybody can tell two colors apart. Without `wrong`, that edge has the color of `alarm`, or of the words of the page if `paper` has none.
- **`thick`, `rises` and `leans`** make a thing of it: [Things that one can press](#things-that-one-can-press).
- **`turned`** lets a panel stand at an angle. Only `boxes` knows that word: [Panels at an angle](#panels-at-an-angle).

No box gets another size or place below the mouse. Whatever `rises` only looks nearer.

### Words that stand out

Code can let [some words of a text stand out](code.md#words-that-stand-out): bold ones, bits of code, and links. `marks` says what those look like:

```ts
import type { WholeLook } from "@fitzzero/quickdraw-ui/flesh";

const marks: WholeLook["marks"] = {
  bold: { weight: 700 },
  code: { font: "ui-monospace, Menlo, Consolas, monospace", size: 13, fill: 0x2155c41f, round: 4 },
  link: { ink: 0x2155c4ff, hover: { ink: 0x1b47a6ff } },
};
```

- **Beside `words`, it's for the whole page.** In a box, it's for that one, and says only what is another one there: on a dark ground, that's mostly `marks: { code: { fill: 0xffffff2e } }`.
- **All that it can say:** `font`, `size`, `weight` and `ink` for the letters. `fill` is what they lie on, `round` how round its corners are, and `pad` so many pixels it has more than the words on both sides.
- **Whatever it doesn't say is as in the words around them.** Only code has a font and a ground of its own then: a bit of the color of its words, so one can read it on whatever it lies on. `fill: 0` takes that away.
- **`size` is meant beside the letters of the page.** In a larger title, code is as much larger. And no line gets higher by it.
- **Bold words never get thinner** than those around them.
- **A link has a line below it,** in its own color. `under: false` takes that away. Not everybody can tell two colors apart, so then it needs something else that one sees, such as another `weight`. On paper, and in colors of somebody's own, it always has its line.
- **`hover` is for a link that the mouse is on, or a finger:** another `ink`, a `fill`, and `under`. Nothing gets another size there.
- **In `dark`,** it only has the colors: `ink` and `fill`, also in `hover`.

### A switch and a tick

A `toggle` and a `tick` have no box around them. What a look says about `toggle` is about its track and its knob, and `tick` uses the same colors for its square and its mark until `kinds.tick` says otherwise:

```ts
import type { BoxLook } from "@fitzzero/quickdraw-ui/flesh";

const toggle: BoxLook = {
  high: 44,
  line: 1,
  fill: 0xffffffff,
  edge: 0x5c6470ff,
  press: { fill: 0xe3e6ebff },
  on: { fill: 0x0b6b4bff, edge: 0xffffffff },
  off: { edge: 0xb9bec7ff, ink: 0x6b7280ff },
};
```

- **`fill`** is its track, and **`edge`** the line around that, and also its knob.
- **`on`** says what the two look like while it's on. **`press`** is for holding it down, and **`off`** for one that nobody can use, as everywhere. Of **`wrong`**, it only takes the edge, because one still has to see whether it's on.
- **`ink`** is for the words beside it. A `shadow` and a `glow` go around the track.

### A slider

A `slider` has no box around it either: a line, a bar on that up to the knob, and the knob. As long as a look says nothing about it, it has what `toggle` says, and the bar and the knob have the color that a switch is filled with while it's on. Where one could hardly see that on the page, they have the color of its knob.

```ts
import type { BoxLook } from "@fitzzero/quickdraw-ui/flesh";

const slider: BoxLook = {
  pad: [0, 4],
  fill: 0xdfe3eaff,
  on: { fill: 0x0b6b4bff, edge: 0x084c35ff },
  off: { fill: 0xeef0f4ff, edge: 0xb9bec7ff },
};
```

- **`fill`** is the line, and **`edge`** goes around that, as thick as `line` says.
- **`on`** says it for the two on it: its `fill` is the bar, and its `edge` is the knob. Without an `edge`, the knob has the color of the bar.
- **`press`** is for the line while somebody pulls the knob. Of **`off`**, the bar and the knob take the edge. And of **`wrong`**, the knob does, and an edge around the line as well.
- **`pad`** is the room at both ends, which one can press as well. The line is always 6 pixels high and the knob 20 large, however large the box is.

## Things that one can press

What one can press can be a real thing. It has a side, it comes toward the mouse and leans to it, and it gives way when somebody presses it. Three words say so:

<img src="pictures/things.webp" width="830" alt="The small app three times, with thick buttons: at rest, with the mouse on the first button, which has come up and leans toward it, and while somebody holds that button down in the page." />

```ts
import { asLook } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inLight, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import Drawing from "./drawing";

const start = asLook(withoutNames(inLight(bones)));

export default dress(Drawing, {
  ...start,
  name: "Keys",
  behind: { fill: { from: 0xfff6eaff, to: 0xf3ddc4ff } },
  paper: { ...start.paper, depths: [0] },
  kinds: {
    ...start.kinds,
    button: {
      ...{ pad: [10, 16], high: 44, round: 14, fill: 0xb8432fff, ink: 0xffffffff },
      thick: 7,
      hover: { rises: 5, leans: 6 },
      press: { rises: -5 },
    },
  },
  boxes: {
    Dish: { pad: [16, 16], round: 20, fill: 0xffffffff },
  },
});
```

- **`thick`** is how many pixels one sees of its side, below its lower edge. Leave that much room there.
- **`rises`** is how many pixels it comes toward the hand, or goes into the page with a number below zero.
- **`leans`** is by how many degrees at most it leans toward the mouse. A wide row leans less than a small button.
- **What nobody can use right now can lie lower:** `off: { rises: -3 }`. "Send" lies low while the field is empty, and with the first letter it comes up by itself. That goes as it does after a press, in the same time, and at once for whoever wants less motion.
- **All that is on it goes along:** words, pictures, and buttons, which can be things as well. What one sees is what one presses, also at its corners.
- **With a finger, nothing comes or leans.** It only goes in while somebody presses it. For whoever wants less motion, that's all that moves, and at once.
- **`dress` comes from `/solid` here.** A page in a look without these words loads none of that.
- **The HTML has the sides as well.** So nothing jumps in when the engine takes over, and without a graphics card a page looks the same. There, nothing rises or leans, but a press goes in, and what nobody can use lies low. On paper, all of it is flat.

## Colors for charts

What [code draws by itself](code.md#what-code-draws-by-itself) takes its colors from the look as well. They stand in `paper`, as numbers or [out of a palette](#each-color-once):

```ts
import { type LookPaper, palette } from "@fitzzero/quickdraw-ui/flesh";

const { first, last, ink, alarm } = palette({
  //       by day      at night
  first: [0x4b2a78ff, 0xb4eaf7ff],
  last: [0x6285bfff, 0x7b59adff],
  ink: [0x23273dff, 0xc9d2f7ff],
  alarm: [0xbf5b05ff, 0xfa9b58ff],
});
const colors: Partial<LookPaper> = {
  things: palette({
    crane: [0x3f55e4ff, 0x679bfeff],
    boat: [0x046c59ff, 0x10b4acff],
    rest: [0x7c7e96ff, 0x7a7a8aff],
  }),
  ...{ order: [first, last], sum: ink, alarm },
};
```

- **`things`** has one for each kind of things that your app shows, by the name that you give it there. `rest` is for all others. Three or four are enough: what is of one kind gets shades of the same color.
- **`order`** is for what comes one after the other, such as days: the first color and the last one, and if you like some between them. It's cut into as many even steps as there are days. The first one is nearest, so it stands out most: at night it's light, and on a bright page it's dark.
- **`sum`** is all of it together, and without it that's the color of the words.
- **`alarm`** says that somebody should look. So nothing else has this color.

A look without them gets shades of its ink. In a sketch, `inksFor(paper, ["crane", "crane", "boat"])` from `/skin` gives each of these a color, and `inOrder(paper, 7)` has seven of them for a week. Light only shines on a dark page, and `isDark(paper)` says whether it is one.

**Nobody can judge such colors by eye.** Whoever sees all of them doesn't see what somebody with red-green color blindness has to tell apart. So `apart(one, other)`, also from `/skin`, calculates it: `seen` should be 15 at least, and `blind` 8. A test holds every look in `garden/` against that, with 3 to 1 against the page.

## Panels at an angle

A panel to the left and one to the right can look toward the middle, as if they stood around whoever sits in front of them. A look says so for a single box, in `boxes`:

```ts
import type { OwnLook } from "@fitzzero/quickdraw-ui/flesh";

const Left: OwnLook = { pad: 16, round: 20, fill: 0xffffff14, turned: { right: 9 } };
const Right: OwnLook = { ...Left, turned: { left: 9 } };
```

- **`right`, `left`, `up` and `down`** say where its front looks, and by how many degrees. From 1 to 20 is fine, also two of them together. With more, nobody would read what is on it.
- **All that is on it goes along,** and what one sees is what one presses: rows that come toward the mouse, a list that scrolls, a field, and also a menu that lies `.over` something on the panel.
- **From 4 degrees on, its words lie on it,** and are drawn finer for that. With less, they stand upright, as sharp as anywhere else.
- **It lies flat where an angle would be in the way:** on a page that is narrower than 600 pixels, on paper, and for whoever wants less motion. Code can ask for the same with `isFlat: true` in what `play` gets, and with `page.setFlat(true)` later. Charts and scenes show their front then, too.
- **A whole page is always flat,** and so is what lies on top of one, such as a dialog.
- **`dress` comes from `/solid`** for this word, too.

## Change it while the page is open

`page.wear(evening)` puts another skin on an open page. From one look to another, that takes 300 ms, and nothing jumps. What somebody has typed and opened stays, and so does the place they have scrolled to. Whoever wants less motion gets it at once. So does everybody when the letters get another size, as with `page.wear(larger(evening, 1.5))`.

With `from`, the new look comes as a wave from where somebody has pressed. What is close to that changes first, and after 0.9 seconds all of it has. A press in a drawing doesn't say where it was, but the window does, right before that:

```ts
import type { Skin } from "@fitzzero/quickdraw-ui/skin";
import type { Playing } from "@fitzzero/quickdraw-ui/web";

let from: readonly [x: number, y: number] | undefined;
// With the keyboard, nobody presses anywhere, and everything changes at the same time.
const listen = ({ detail, clientX, clientY }: MouseEvent): void => {
  from = detail > 0 ? [clientX, clientY] : undefined;
};
addEventListener("click", listen, true);
export const change = (page: Playing, look: Skin): void => page.wear(look, { from });
```

Whoever presses again before all of it has arrived goes on from what one sees then.

`page.show(next, { skin })` brings another look along with the next page, in the same picture.

`withFar(evening, { from, to })` from `/flesh` is the same look with another light far behind the page, such as one for the time of day. Both colors can come out of a palette. With `page.wear`, an open page glides there.
