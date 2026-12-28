# Looks

A drawing knows no color, no font and no room between two boxes. All of that is a skin: one typed object, which `play` gets. It never says what is there, so a page in another skin is the same page.

```ts
play(element, dinner, { skin: withoutNames(bones) });
```

## The bones

`bones` from `/skin` shows a drawing as a drawing: paper and thin lines, by day and by night. The device says which of the two it is.

- **`withoutNames(bones)`** leaves out the names of the boxes. They help while you draw, and nobody wants them in an app.
- **`inked(ink("violet"))`** is the same in another ink. There are `bone`, `violet`, `blue`, `amber` and `green`, and `INKS` has all of them.
- **`larger(skin, 1.5)`** is for whoever has told their device that they want larger words. What holds words grows with them.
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

- **A color is `0xRRGGBBAA`,** and all sizes are pixels.
- **`kinds`** says how all buttons look, and **`boxes`** is for a single box, by its name.
- **In the bones, a box in a box has a darker ground.** `depths: [0]` takes that away from all of them.
- **A look can't ask for a state.** So what looks different in one is a box of its own, such as `Late: text("Water it today").onlyIn("late")`, and gets its own line in `boxes`.
- **The compiler holds it against the drawing.** It refuses a box that isn't there, and every word about what is there, in which order, and what's in what.
- **What it adds to an app** stands in [Speed](speed.md#what-an-app-downloads).
- **[The lab](lab.md) shows it on all of your app at once:** every part and page, by day and by night, with long words, and with buttons that nobody can press.

[garden/README.md](../garden/README.md) has all words of a look, and what each look in there has to hold: that one can read all words, for instance, and that a finger can hit everything.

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
- **All that is on it goes along:** words, pictures, and buttons, which can be things as well. What one sees is what one presses, also at its corners.
- **With a finger, nothing comes or leans.** It only goes in while somebody presses it. For whoever wants less motion, that's all that moves, and at once.
- **`dress` comes from `/solid` here.** A page in a look without these words loads none of that.
- **The HTML has the sides as well.** So nothing jumps in when the engine takes over, and without a graphics card a page looks the same. There, nothing rises or leans, but a press goes in. On paper, all of it is flat.

## Change it while the page is open

`page.wear(evening)` puts another skin on an open page. From one look to another, that takes 300 ms, and nothing jumps. What somebody has typed and opened stays, and so does the place they have scrolled to. Whoever wants less motion gets it at once.

`page.show(next, { skin })` brings another look along with the next page, in the same picture.
