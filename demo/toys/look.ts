// Paper and wood, by day and by night. What code draws takes its shadow from here as well.
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import ToyBox from "./drawing";

const start = asLook(withoutNames(bones));
const NONE = 0;
const [INK, QUIET] = [0x2e2721ff, 0x6b5f53ff];
const [nightInk, nightQuiet] = [0xf0eef6ff, 0xb3b4c6ff];

export const look = dress(ToyBox, {
  ...start,
  name: "Toys",
  behind: { fill: { from: 0xf6efe4ff, to: 0xeadfceff } },
  paper: {
    ...start.paper,
    ...{ ink: INK, hint: QUIET, names: QUIET, shadow: 0x4a3522ff, ring: 0xa3401fff },
    depths: [NONE],
  },
  kinds: {
    ...start.kinds,
    screen: { pad: 0, gap: 0 },
    column: { gap: 16, line: 0 },
    row: { gap: 12, line: 0 },
    title: { words: { size: 24, weight: 700, line: 32 } },
    button: {
      ...{ pad: [8, 16], high: 44, round: 22, line: 0, middle: true },
      ...{ fill: 0x2e2721ff, ink: 0xffffffff, words: { weight: 600 } },
      press: { fill: 0x4a4038ff },
      on: { fill: 0xe7dbc9ff, ink: INK },
    },
  },
  boxes: {
    "Toy box.All": { pad: [18, 16], gap: 16 },
    "Toy box.All.Head.Taken": { ink: QUIET, words: { line: 32 } },
    "Toy box.All.Dog": { line: 0, fill: NONE },
    "Toy box.All.Toys.Toy": {
      ...{ pad: [16, 18], round: 16, fill: 0xffffffff, middle: true },
      shadow: { far: 2, soft: 8, strong: 0.16 },
    },
    "Toy box.All.Toys.Toy.About": { gap: 2 },
    "Toy box.All.Toys.Toy.About.Name": { words: { size: 17, weight: 600, line: 24 } },
    "Toy box.All.Toys.Toy.About.Parts": { ink: QUIET, words: { size: 14, line: 20 } },
    "Toy box.Crawler": { line: 0, fill: NONE },
  },
  dark: {
    behind: { fill: { from: 0x20222eff, to: 0x171922ff } },
    paper: {
      ...{ ink: nightInk, hint: nightQuiet, names: nightQuiet, shadow: 0x000000ff },
      ...{ ring: 0xffb48aff, mark: 0xffb48a40, shade: 0x000000a0 },
      depths: [NONE],
    },
    kinds: {
      ...start.dark?.kinds,
      button: {
        ...{ fill: 0xf0eef6ff, ink: 0x1a1c25ff, press: { fill: 0xc9c7d4ff } },
        on: { fill: 0x3d4152ff, ink: nightInk },
      },
    },
    boxes: {
      "Toy box.All.Head.Taken": { ink: nightQuiet },
      "Toy box.All.Toys.Toy": { fill: 0x343848ff },
      "Toy box.All.Toys.Toy.About.Parts": { ink: nightQuiet },
    },
  },
});
