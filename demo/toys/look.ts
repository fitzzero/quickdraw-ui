// Paper and wood, by day and by night. What code draws takes its shadow from here as well.
import { asLook, dress, palette } from "@fitzzero/quickdraw-ui/flesh";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import ToyBox from "./drawing";

const start = asLook(withoutNames(bones));
const NONE = 0;
const { above, below, toy, ink, quiet, ring, mark, shadow, held, words, tab } = palette({
  //      by day      at night
  above: [0xf6efe4ff, 0x20222eff],
  below: [0xeadfceff, 0x171922ff],
  toy: [0xffffffff, 0x343848ff],
  ink: [0x2e2721ff, 0xf0eef6ff],
  quiet: [0x6b5f53ff, 0xb3b4c6ff],
  ring: [0xa3401fff, 0xffb48aff],
  mark: [0x17181b40, 0xffb48a40],
  shadow: [0x4a3522ff, 0x000000ff],
  // A button has the color of the words on the page. This is for the words on it, and while somebody holds it down.
  words: [0xffffffff, 0x1a1c25ff],
  held: [0x4a4038ff, 0xc9c7d4ff],
  tab: [0xe7dbc9ff, 0x3d4152ff],
});

export const look = dress(ToyBox, {
  ...start,
  name: "Toys",
  behind: { fill: { from: above, to: below } },
  paper: { ink, hint: quiet, ring, mark, shadow },
  kinds: {
    ...start.kinds,
    screen: { pad: 0, gap: 0 },
    column: { gap: 16, line: 0 },
    row: { gap: 12, line: 0 },
    title: { words: { size: 24, weight: 700, line: 32 } },
    button: {
      ...{ pad: [8, 16], high: 44, round: 22, line: 0, middle: true },
      ...{ fill: ink, ink: words, words: { weight: 600 } },
      press: { fill: held },
      on: { fill: tab, ink },
    },
  },
  boxes: {
    "Toy box.All": { pad: [18, 16], gap: 16 },
    "Toy box.All.Head.Taken": { ink: quiet, words: { line: 32 } },
    "Toy box.All.Dog": { line: 0, fill: NONE },
    "Toy box.All.Toys.Toy": {
      ...{ pad: [16, 18], round: 16, fill: toy, middle: true },
      shadow: { far: 2, soft: 8, strong: 0.16 },
    },
    "Toy box.All.Toys.Toy.About": { gap: 2 },
    "Toy box.All.Toys.Toy.About.Name": { words: { size: 17, weight: 600, line: 24 } },
    "Toy box.All.Toys.Toy.About.Parts": { ink: quiet, words: { size: 14, line: 20 } },
    "Toy box.Crawler": { line: 0, fill: NONE },
  },
});
