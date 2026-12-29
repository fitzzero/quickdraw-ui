# Scenes

A page can hold things in space, as large as your numbers say. A press on one of them can take somebody to the next page, and the camera flies there.

![A page called Harbour, at night. In its middle stands a floor in four parts, with towers of glass on it: a high blue one, two purple ones, a few small ones in green and gray, and an orange one that somebody should look at. Each of the high ones has its name above it. To the left are four tiles with numbers, and to the right the same things as a list.](pictures/scene.webp)

## What you write

The drawing has a box for the room that the scene takes, and two for its words:

```ts
import {
  box,
  button,
  column,
  drawing,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Overview: screen({
    Head: row({ Place: title("Harbour").rest, Front: button("Front") }),
    Stage: column.rest({
      Words: row({ Thing: button.many.placed, Plot: text.many.placed }),
      Air: box.rest,
    }),
  }),
});
```

And code says what stands there:

```ts
import { scene } from "@fitzzero/quickdraw-ui/scene";

const overview = ({ work, chosen }: State, open: (id: string | number) => void): Filled => {
  const harbour = scene({
    says: "What is in the harbour: floor is weight, height is power",
    plots: [
      { id: "pier", name: "Pier", size: 40 },
      { id: "hall", name: "Hall", size: 16 },
    ],
    things: work.map(({ id, name, kind, on, tons, power }) => ({
      ...{ id, name, kind, on, floor: tons, high: power },
      says: `${name}, ${power} kilowatts, ${tons} tons`,
    })),
    ...{ most: 8, canTurn: true, within: "Stage", chosen, onPress: open },
  });
  return fill(
    Harbour,
    "Overview",
    { Thing: harbour.names, Plot: harbour.marks, Front: harbour.turn },
    { behind: harbour },
  );
};
```

A scene lies behind the page, in the room of the box that `within` names. So panels can stand around it, and cover a bit of it. It can also be in a box of its own: give it to a `picture`, and leave `within` out.

**In the bones, one doesn't see it yet.** There, every box has a fill and an edge, and what lies behind a page is below all of them. So a look takes both away from the boxes that stand in the room of the scene:

```ts
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";

const start = asLook(withoutNames(bones));
const { placed, dark } = start;
const clear = { fill: 0, edge: 0 };
const look = dress(Harbour, {
  ...start,
  name: "Harbour",
  boxes: { Stage: clear, Words: clear, Air: clear },
  // A name can lie on a roof in its full color. With the color of the page behind it, one can still read it there.
  placed: { ...placed, fill: 0xfcfbf8cc },
  ...(dark && { dark: { ...dark, placed: { fill: 0x121316cc } } }),
});
```

A hand gets to a thing wherever no box with a fill or an edge lies over it. [`watch`](code.md#while-you-develop) names those that cover most of a scene.

| What a scene gets    | What it's for                                                                                                                                                                                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `things`             | What stands there. `floor` says how much of its plot each one takes, and `high` how high it is, up to `most`                                                                                                                                                                                                                             |
| `name`, `says`       | A thing's name is above it, and `says` is what somebody hears who can't see it                                                                                                                                                                                                                                                           |
| `kind`, `calls`      | `kind` says its color. With `calls`, somebody should look at it: it gets the color that is only for that, a light on it blinks three times and stays on, and its name is always there                                                                                                                                                    |
| `plots`              | Pieces of the floor. Their `size` counts in the same unit as the `floor` of a thing, so what is left empty is free. A thing stands `on` one of them. Without any, all things share one floor. One without a size has no floor, until something stands on it. With `says`, somebody who can't see it hears something else than the `name` |
| `grows`              | Without it, twice as much is twice as high. With `"root"`, four times as much is only twice as high. So one also sees what is small beside something large, but can't read any more how much larger that is                                                                                                                              |
| `stand`              | From where one looks, in degrees: so far `around` to its right side, and from so far `above`. When it changes, the camera flies there                                                                                                                                                                                                    |
| `canTurn`            | A hand can pull it around                                                                                                                                                                                                                                                                                                                |
| `chosen`             | This one is lit, and all others are pale                                                                                                                                                                                                                                                                                                 |
| `named`              | So many of the highest things have a name while nobody points at any. Without it, that's four                                                                                                                                                                                                                                            |
| `onPoint`, `onPress` | Which thing somebody is at, with the mouse or with the keys, and which one they press                                                                                                                                                                                                                                                    |
| `words`              | What the two boxes for its names are called, when that isn't `Thing` and `Plot`                                                                                                                                                                                                                                                          |

What comes back is what a page or a picture takes, and beside it `names` and `marks`, as rows for the two boxes `Thing` and `Plot`, and `turn` for a button that turns it to its front, and back. In a look, [`placed`](looks.md#where-a-look-says-something) is for all of its names, and [its colors](looks.md#colors-for-charts) are those of a chart.

## How to read it

1. **Two numbers at one glance:** how much floor something takes, and how high it is. The same number takes as much floor on every plot. So one can compare all of them, and a look at the empty floor says how much is still free. A plot that is exactly full is covered to four fifths: the rest are the alleys.
2. **What stands in front covers what is behind it.** Small plots stand in front of large ones, and at first the high things get the places at the back. So hardly anything hides anything.
3. **Everything keeps its place.** Numbers change, things come and go, and nobody else moves for that, as long as there is room. What is gone leaves its outline for a minute. When it comes back in that time, it stands there again.
4. **Numbers flow.** A thing glides to its new size, a new one rises out of the floor, and one that is gone sinks into it.
5. **No number has to be read off the side of something.** It stands beside the scene in full, as in the list on that page.
6. **From right above it's a flat plan.** That's its front. A phone, and whoever wants less motion, begin there. How high something is, the color of its roof says there: it goes evenly from pale, for what is as low as the floor, to the full color of its kind, for the most that there can be.
7. **A plot that is too full says so.** Its edge and its name have the look's color for an alarm, and a screen reader says "Pier: 38 of 32, too full". Only there things are smaller than their numbers say, all of them by the same part, and none is left out.

What is nearly nothing is still 7 pixels wide, so that one sees it. And what isn't a number, such as `NaN`, counts as 0. [`watch`](code.md#while-you-develop) names it, and all other things are there as usual.

## How to move in it

|                                       | With the mouse                 | With the keys          | With fingers          |
| ------------------------------------- | ------------------------------ | ---------------------- | --------------------- |
| See what something is                 | Point at it                    | The arrows             | Put a finger on it    |
| Press it                              | Press it, or its name          | Enter                  | Press it, or its name |
| Turn it around                        | Pull it                        | The arrows, with Shift | Pull it to the side   |
| To the front, and back into its depth | A button of yours, with `turn` | F                      | The same button       |
| Let go of the thing                   | Go away from it                | Escape                 | Lift the finger       |

It leans a few degrees toward the mouse, and then it rests. New numbers leave the camera where somebody has turned it.

A screen reader has all things as a list of buttons, plot by plot, with what `says` says. The arrows, the mouse and that list all lead to the same `onPoint` and `onPress`.

On paper, there are only the names of a scene that lies behind a page. They stand in their row there, and none of them would be at its thing.

## From one page to the next

When both pages have something behind them, a scene or [a chart](charts.md), one flies from the first to the second. What stood there sinks into the floor, the camera goes over, and what comes rises out of the same floor. An app does nothing for that: it only [shows the next page](pages.md#from-one-page-to-the-next-and-back).

- **Two scenes are the same one, seen from somewhere else.** So nothing sinks, and things that are on both pages stay where they are.
- **The next page is there at once** for a press, for the keys and for a screen reader. One sees its boxes as soon as the first scene is nearly gone.
- **Somebody can turn around halfway,** as often as they like. It goes on from where it is.
- **Whoever goes back is where they were:** `page.place()` also says from where they look at the scene, when they have turned it, and which thing they were at with the keys.
- **Whoever wants less motion** is there at once.

## More than towers

A thing can also be a line or a pane of glass. Their points count from 0 to 1 over the plot that they are `on`, or over the whole floor: to the right, up, and to the back.

```ts
const more = scene({
  ...{ says: "The harbour with its crane line", most: 8, plots },
  things: [
    ...towers,
    // A line through the air, from one side of the pier to the other.
    {
      id: "rope",
      name: "Rope",
      on: "pier",
      through: [
        [0.1, 0.6, 0.5],
        [0.9, 0.6, 0.5],
      ],
      thick: 2,
    },
    {
      ...{ id: "gate", name: "Gate", on: "pier", kind: "boat" },
      upper: [
        [0.2, 0.4, 0],
        [0.8, 0.4, 0],
      ],
      lower: [
        [0.2, 0, 0],
        [0.8, 0, 0],
      ],
    },
  ],
  // Whatever lies on the floor itself, such as traffic. It draws again as soon as it can.
  draw: (pen, { on, time }) => {
    const at = (time / 4000) % 1;
    pen.beam(on([at, 0, 0.1], "pier"), on([at + 0.03, 0, 0.1], "pier"), {
      ink: 0x9fdafaff,
      thick: 2,
    });
    return 0;
  },
});
```

- **They have names, light up and can be pressed** like all other things.
- **What `draw` draws lies below everything that stands there.** It says after how many milliseconds it wants to draw again: 0 for the next picture, and nothing when it can stay. While `isCalm` is true, let it stay.
- **Nothing in a scene goes through anything else.** What stands in front is drawn last, and for two things that go through each other, there is no such order.

[`demo/harbour`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/harbour/things.ts) has all of this: a scene, a chart that one flies to, a day that one can play, and the same scene for a wall. It's at http://localhost:3061/harbour/ in [the lab of this repository](lab.md#the-lab-of-this-repository).
