# Charts

There is one chart for everything that changes over time. An app only gives its numbers, and gets a chart that one understands at a glance, goes into, and can read exactly.

![A chart in the look called Night. Four lanes with hills of light stand one behind the other, each in its color and with its name at its end. A plane of light cuts through all of them, and says 13:10. On the wall behind them stands a line for all of them together, on a pale band.](pictures/chart.webp)

## What you write

The drawing says where the chart goes, and where its words are kept:

```ts
import { button, column, drawing, picture, row, screen, text } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Power: screen({
    Head: row({ At: text("13:10").example.rest, Front: button("Front") }),
    Middle: column.rest({
      History: picture.rest,
      Words: row.high(24)({ Lane: button.many.placed, Mark: text.many.placed }),
    }),
  }),
});
```

And code gives it numbers. This is a whole screen with a chart in it:

```ts
import { chart, type ChartView, type Lane } from "@fitzzero/quickdraw-ui/chart";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";

interface State {
  readonly lanes: readonly Lane[];
  readonly view: ChartView;
}
const power: Screen<State> = {
  start: () => ({ lanes, view: {} }),
  show: ({ lanes: all, view }, set) => {
    const history = chart({
      says: "Power of the last 24 hours, by what used it",
      ...{ lanes: all, most: 32, unit: "kW" },
      // Seven in the evening, counted from midnight, and one value for every five minutes since then.
      ...{ from: 19 * 3600, step: 300 },
      ...{ view, onView: (next) => set(() => ({ view: next })) },
    });
    return fill(Power, "Power", {
      ...{ History: history, Lane: history.names, Mark: history.marks },
      ...{ At: history.reads.says, Front: history.turn },
    });
  },
};
```

A lane is `{ id, name, kind, of }`: `of` has one number for each step of time, and `null` where nobody has measured. `kind` says its color.

| What a chart gets          | What it's for                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `most`, `unit`             | The scale ends at the most that there can be, and never changes by itself. The unit stands behind each number                                                            |
| `from`, `step`             | When the first value was measured, and how many seconds lie between two of them                                                                                          |
| `depth`                    | What lies behind each other: `"each"` is one lane for each thing, and all of them add up. With `"days"`, `"weeks"` and `"months"`, it's the same time once more, earlier |
| `usual`                    | The same hours of other days. A pale band on the wall goes from the lowest of them to the highest                                                                        |
| `view`, `onView`           | [Where somebody is](#where-somebody-is), and who hears when that changes                                                                                                 |
| `path`, `onOpen`, `onBack` | [Going into a lane](#going-into-a-lane)                                                                                                                                  |
| `timeOf`, `amountOf`       | How a moment and a value are written. Without them, it's a time of day counted from midnight, and a number with its unit                                                 |
| `within`                   | [Behind a page](#behind-a-page): the box whose room it takes                                                                                                             |
| `words`                    | What the two boxes are called that have its words, when that isn't `Lane` and `Mark`                                                                                     |

What comes back is what [a picture of the drawing](code.md#what-code-draws-by-itself) takes, and beside it:

- **`names` and `marks`** are its words, as rows for two boxes of the drawing. So a look says how they look, somebody can press and mark them, and Tab gets to each name. In a look, [`placed`](looks.md#where-a-look-says-something) is for both of them.
- **`reads`** is what was measured at the moment that somebody reads: `says` is the time, `lanes` has each lane with its `value` and that in words, and `sum` is all of them together.
- **`turn`** is for a button that turns the chart to its front, and back.

### What its numbers can be

- **A chart is for amounts from 0 up.** What is below 0 is drawn as 0. `reads` still says the real number and counts it in, and [`watch`](code.md#while-you-develop) names the lane.
- **Whatever isn't a number is a gap,** such as `NaN`, and not only `null`.
- **A lane that has new values has a new array:** `of: [...lane.of, value]`. A chart doesn't look again into one that it knows. So with `lane.of.push(value)`, its line stays as it was.
- **`from` counts from a midnight,** or the times below stand at odd moments, such as 01:00, 04:00 and 07:00 instead of 00:00, 03:00 and 06:00. What an app has as a date gets there by the midnight of its own first day: `(first.getTime() - midnight.getTime()) / 1000`, with `midnight = new Date(first)` and `midnight.setHours(0, 0, 0, 0)`. When one also has to see which day it is, `timeOf` says that.
- **A lane can have 100,000 values,** a year with one every five minutes. One sees its shape and what stands out of it, and by looking closer each single value. Only what one sees anew costs something: some 30 milliseconds for each picture while somebody looks closer, some 50 for a new value, and nothing while they only read. So with several such lanes, an app is better off with one value for each hour, and with the others once somebody goes into a day.

## Where somebody is

A `view` is plain data. So it can stand in an address, or in what an app keeps:

| In a view | What it says                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `at`      | The moment that somebody reads, in the same seconds as `from`. Without it, that's the last one, and there's no plane                                   |
| `chosen`  | The `id` of a lane. One sees that one brightly, and all others are pale                                                                                |
| `isFront` | Whether it's turned to its front                                                                                                                       |
| `window`  | Which part of the time one sees: `[from, to]`. It stays there, also when new values come in                                                            |
| `last`    | One sees the last so many seconds, and goes along with every new value: `last: 3600` is always the last hour. It only counts where there's no `window` |

- **Whoever looks closer by hand goes along with new values as long as they have the end in sight.** The view says `last` then. Once they have pulled the time back, it stays where they are, and the view has a `window`.
- **When old values go,** a window shows as much as before of what is still there.
- **Whatever a `view` says counts, also without `onView`.** What it leaves out, a chart remembers by itself then. But no word can say which moment somebody reads as long as your code doesn't know it.

## How to read it

1. **Time goes to the right, and how much goes up.** One looks at it from the right: now is near, and the past lies further away.
2. **Each lane has a color, and that follows it everywhere.** What is of one kind has shades of the same one. Days go one after the other from the first color of the look to its last.
3. **A plane of light stands at one moment,** right where the mouse is, and cuts through all lanes. What stands in front of it covers it, and it covers what is behind it. The value of a chosen lane stands beside it, on the side where the line of that lane goes down.
4. **On the wall stands what all lanes add up to.** With `usual`, there's a pale band behind that. So one sees at once whether this night was busier than others.
5. **Lines flow, and are still true.** Noise goes, and whatever stands out of its surroundings stays as it was measured, up as well as down: a single high value as much as an outage of five minutes. That's what is a tenth higher or lower than all around it, and further out than the values there go up and down anyway. The highest value of a lane and its lowest one are always among it. The closer one looks, the less a line flows, and from close up it goes through every value. What `reads` says was always measured. A line has at most 420 points, and a chart as many again for what stands out. When that's not enough, it takes what stands out furthest.
6. **Where nobody has measured, there's a gap,** in the lane and in what stands on it, and never a line down to nothing.
7. **From the front it's an ordinary chart.** The lanes slide together out of the depth and stand on each other, so what was the line on the wall is their upper edge now. Days lie over each other there, as lines only.

![The same chart from the front. The four areas stand on each other, on a scale from 0 to 80.](pictures/chart-front.webp)

On a phone, and for whoever wants less motion, a chart begins at its front.

## How to move in it

|                                  | With the mouse                 | With the keys                      | With fingers          |
| -------------------------------- | ------------------------------ | ---------------------------------- | --------------------- |
| Read a moment                    | Point at it                    | Left and right, with Shift an hour | One finger            |
| Choose a lane                    | Press it, or its name          | Up and down                        | Press it, or its name |
| Go into it                       | Press it once more             | Enter                              | Press it once more    |
| Look closer                      | The wheel                      | + and -                            | Two fingers           |
| Go along the time                | Pull                           | Left and right, with Alt           | Pull with two fingers |
| To the front, and into the depth | A button of yours, with `turn` | F                                  | The same button       |
| One step back                    | A button of yours              | Escape                             | The same button       |

- **In a page that scrolls, the wheel is for the page,** until the chart has the focus. And one finger that goes up or down scrolls the page.
- **Escape only stays with the chart while that has something to let go of.** After that, the page gets it.

## Going into a lane

A second press on a lane goes into it, when the app has an `onOpen`. The app then shows other lanes, and a `path` that is longer by the `id` of that lane:

```ts
const open = (id: string | number): void =>
  set(({ path }) => ({ path: [...path, String(id)], view: {} }));
const back = (): void => set(({ path }) => ({ path: path.slice(0, -1), view: {} }));
const inside = chart({
  ...{ says: "Power of the cranes", most: 32, unit: "kW", from: 0, step: 300 },
  ...{ lanes: lanesIn(state.path), path: state.path, onOpen: open, onBack: back },
});
```

The lane comes to the front, and unfolds there into what it's made of: first its parts stand on each other and look just like the lane, and then they slide apart. With a `path` that is shorter again, it's the same the other way round. So nobody gets lost, and it always works in the same way: from a year to a month, a week, a day, a kind of things and one of them.

Any other change of `path` lets one chart go and the next one come. And each of these can turn around halfway.

## Behind a page

A chart that a whole page is about can lie behind it, and the page's panels stand around it. `within` names the box whose room it takes:

```ts
const behind = chart({
  ...{ says: "Power of the last 24 hours", most: 32, unit: "kW", from: 0, step: 300, lanes },
  within: "Stage",
});
const page = fill(Focus, "Focus", { Lane: behind.names, Mark: behind.marks }, { behind });
```

When the page before that has a chart or [a scene](scenes.md) behind it as well, one flies from there to here, and back again.

## The small forms

| Form    | What it's for                          | What the depth means                    |
| ------- | -------------------------------------- | --------------------------------------- |
| `chart` | What changes over time                 | One thing, or one day, behind the other |
| `ring`  | The parts of a whole at one moment     | The chosen part rises out of it         |
| `meter` | One value of a most, or several of one | None                                    |
| `sign`  | The color of a lane before its name    | None                                    |

![The panel beside a chart: a time, a sum with a meter for it, each kind with its sign, its meter and its number, and below them a ring from which one part has risen.](pictures/chart-parts.webp)

The last three take `reads.whole` from a chart, and then every part has the color of its lane:

```ts
import { meter, ring, sign } from "@fitzzero/quickdraw-ui/chart";

const { reads } = history;
const panel = {
  Ring: ring({ ...reads.whole, says: `By part at ${reads.says}` }),
  Part: each(
    reads.lanes,
    (lane, whole) => ({
      ...{ Sign: sign({ ...whole, only: lane.id }), Name: lane.name, Value: lane.says },
      Meter: meter({ ...whole, only: lane.id }),
    }),
    reads.whole,
  ),
};
const tile = chart({
  ...{ says: "Power of a day", most: 32, from: 0, step: 300, lanes },
  isSmall: true,
});
```

- **`isSmall` is for a tile:** one line for all lanes together, from the front and with nothing around it. When a new value comes in, all of the line goes along.
- **Numbers flow to new ones.** A meter gets fuller, and nothing jumps.
- **Beside a number that stands there in words, a sketch needs no `says`.** Nobody has to hear the same twice.

## What nobody has to do

- **For whoever can't see it,** a chart is a table with a row for each lane and a column for each time. A screen reader goes through that.
- **Before its script, on paper and without a graphics card,** it's the front as an SVG. One can still press, point and type there. On paper, and until the script comes, its words stand in their row. Behind a page, only these are on paper, and the chart isn't.
- **`page.setFlat(true)` turns every chart to its front,** with whatever a look has [turned](looks.md#panels-at-an-angle), and `false` brings back their depth.
- **More than the most** goes on above the scale, up to a tenth. `reads` says the real number.
- **Names never lie on each other.** Where lines end close together, a thin line leads to each name. A name is cut after 18 letters. When there's no room for all of them, the last ones aren't there, but the chosen one always is.
- **At least half of its width belongs to the chart itself.** With large letters on a phone, the names that are too long give way first, and then the scale. The name of the chosen lane stands above its line then.
- **The colors come from the look:** [Colors for charts](looks.md#colors-for-charts).

There are no pies, no bars beside each other, and never two scales on one chart.

http://localhost:3061/charts/ has [all of this](lab.md#the-lab-of-this-repository) in one page: a week, a day in it, and in that one kind of messages. With `?look=night`, or any other look of the garden, it wears that.
