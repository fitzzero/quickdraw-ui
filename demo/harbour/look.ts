// The harbour after dark, and by day: panels of glass at an angle, quiet words, and color only where something says something.
import { dress } from "@fitzzero/quickdraw-ui/solid";
import Harbour from "./drawing";

const NONE = 0;
const FONT = 'Inter, "SF Pro Display", "Segoe UI Variable Display", system-ui, sans-serif';
const DIGITS = '"JetBrains Mono", "Noto Sans Mono", ui-monospace, monospace';

const [TEXT, QUIET, AMBER] = [0x23273dff, 0x4d5474ff, 0x8a3f00ff];
const [nightText, nightQuiet, nightAmber] = [0xc9d2f7ff, 0x9fa9d1ff, 0xffad75ff];

const pane = {
  round: 14,
  line: 1,
  pad: [14, 16],
  gap: 6,
  fill: { from: 0xffffffd9, to: 0xf6f8ffb3 },
  edge: 0x23273d1f,
} as const;
const nightPane = {
  ...{ fill: { from: 0x2a2e4599, to: 0x1c1e2c99 }, edge: 0xc9d2f71a },
} as const;
/** It comes toward the hand, and only then has a surface of its own. */
const near = { rises: 14, leans: 4 } as const;
const tile = {
  ...{ ...pane, gap: 3, middle: false },
  hover: { fill: 0xffffffff, edge: 0x23273d3d, ...near },
  press: { fill: 0xf0f3ffff, rises: -4 },
} as const;
const nightTile = {
  ...{ ...nightPane, ink: nightText },
  hover: { fill: { from: 0x343a56f2, to: 0x262b42f2 }, edge: 0xc9d2f73d, ink: 0xffffffff },
  press: { fill: 0x262b42ff, ink: 0xffffffff },
} as const;
const entry = { pad: [7, 10], gap: 11, round: 9 } as const;
const row = {
  ...{ ...entry, high: 0, wide: 0, middle: false, line: 0 },
  hover: { fill: 0xffffffff, rises: 10, leans: 2 },
  press: { fill: 0xf0f3ffff, rises: -2 },
  on: { fill: 0x3f55e41f },
} as const;
const nightRow = {
  hover: { fill: 0x343a56f2 },
  press: { fill: 0x262b42ff },
  on: { fill: 0xc9d2f724 },
} as const;

const label = { ink: QUIET, words: { size: 13, weight: 500, line: 18 } } as const;
const small = { ink: QUIET, words: { size: 12.5, line: 17 } } as const;
const name = { words: { weight: 500, line: 20 } } as const;
const big = { words: { size: 31, weight: 300, line: 38, track: -0.5 } } as const;
const clock = { words: { size: 36, weight: 300, line: 44, track: -0.5 } } as const;
const digits = { words: { size: 12.5, line: 18, font: DIGITS } } as const;
const bare = { wide: 0, high: 0, round: 0, fill: NONE } as const;
const quiet = { ink: nightQuiet } as const;
/** Where a name lies on a tower, a bit of the air behind it keeps it readable. */
const flag = {
  pad: [1, 7],
  high: 20,
  round: 10,
  fill: 0xf0f2fbb3,
  hover: { fill: 0xffffffff },
  press: { fill: 0xe4e8f8ff },
  on: { fill: 0xffffffff },
} as const;
const nightFlag = {
  ...{ fill: 0x16161eb3, ink: nightText },
  hover: { fill: 0x343a56ff, ink: 0xffffffff },
  press: { fill: 0x262b42ff, ink: 0xffffffff },
  on: { fill: 0x343a56ff, ink: 0xffffffff },
} as const;
const choice = {
  pad: [4, 11],
  high: 32,
  wide: 32,
  round: 16,
  line: 0,
  ink: QUIET,
  on: { fill: 0x23273d14, ink: TEXT },
} as const;
const nightChoice = {
  ink: nightQuiet,
  hover: { fill: 0x343a56ff, ink: nightText },
  press: { fill: 0x262b42ff, ink: nightText },
  on: { fill: 0xc9d2f71f, ink: nightText },
} as const;
const alarm = {
  ...{ line: 0, fill: 0xbf5b0524, ink: AMBER },
  hover: { fill: 0xbf5b0538, rises: 6 },
  press: { fill: 0xbf5b054d },
} as const;
const nightAlarm = {
  ...{ fill: 0xfa9b5824, ink: nightAmber },
  hover: { fill: 0xfa9b5840, ink: 0xffd0b0ff },
  press: { fill: 0xfa9b5852, ink: 0xffd0b0ff },
} as const;

export default dress(Harbour, {
  name: "Harbour",
  words: { font: FONT, size: 14, weight: 400, line: 20 },
  behind: {
    fill: { from: 0xf0f2fbff, to: 0xdde2f2ff },
    far: { from: 0x7eb2ff52, to: 0xf3a1c952 },
  },
  paper: {
    ...{ shade: 0x23273d52, shadow: 0x23273dff, ink: TEXT, hint: QUIET, ring: 0x3b52c4ff },
    ...{ mark: 0x3b52c440, names: QUIET, depths: [NONE] },
    things: { crane: 0x3f55e4ff, boat: 0x960a9eff, shop: 0x046c59ff, rest: 0x7c7e96ff },
    ...{ order: [0x4b2a78ff, 0x6285bfff], alarm: 0xbf5b05ff },
  },
  kinds: {
    screen: { pad: 18, gap: 14 },
    row: { gap: 10 },
    column: { gap: 2 },
    title: { words: { size: 18, weight: 500, line: 26 } },
    picture: bare,
    button: {
      ...{ pad: [6, 14], high: 34, wide: 38, middle: true, round: 17, line: 1 },
      ...{ fill: NONE, edge: 0x23273d33, words: { size: 13, weight: 500, line: 18 } },
      hover: { fill: 0xffffffff, edge: 0x23273d4d, rises: 6, leans: 3 },
      press: { fill: 0xe4e8f8ff, rises: -2 },
      on: { fill: 0x23273d14 },
    },
  },
  many: { pad: entry.pad, gap: entry.gap, moves: 600 },
  placed: {
    ...{ pad: [0, 8], high: 22, wide: 0, round: 11, line: 0, fill: NONE },
    words: { size: 12.5, weight: 500, line: 18 },
    hover: { fill: 0xffffffff, ink: TEXT },
    press: { fill: 0xe4e8f8ff, ink: TEXT },
    on: { fill: 0x23273d14, ink: TEXT },
  },
  over: {
    ...{ pad: 24, gap: 16, round: 18, line: 1 },
    ...{ fill: 0xfafbfff5, edge: 0x23273d1f, shadow: { far: 20, soft: 60, strong: 0.25 } },
  },
  boxes: {
    Head: { gap: 12, pad: [0, 4] },
    "Power head": { gap: 12, pad: [0, 4] },
    "Wall head": { gap: 18, pad: [0, 6] },
    Verdict: alarm,
    ...{ Ranges: { gap: 2 }, "Power ranges": { gap: 2 }, Range: choice, "Power range": choice },
    ...{ Body: { gap: 18 }, "Power body": { gap: 18 } },
    Left: { gap: 12 },
    Tile: { ...tile, turned: { right: 9 } },
    ...{ "Tile name": label, "Tile of": small, "Tile now": big },
    Clock: clock,
    ...{ Caption: small, Hint: small },
    ...{ Thing: flag, "Wall thing": flag, "Thing phone": flag },
    ...{ Plot: small, "Wall plot": small, "Plot phone": small },
    Right: { ...pane, turned: { left: 9 } },
    Kinds: { gap: 2, pad: [4, 0] },
    Kind: { ...choice, gap: 7, pad: [4, 9] },
    "Kind name": { words: { size: 12.5, weight: 500, line: 18 } },
    ...{ List: { gap: 2 }, Work: row, What: { gap: 0 }, Name: name, About: small },
    ...{ Uses: { gap: 6 }, Numbers: { gap: 4 }, "Uses power": digits },
    Weighs: { ...digits, ink: QUIET },
    // At least that high: with wide letters, some words go on in a second line.
    Foot: { ...pane, pad: [8, 16], gap: 16, high: 56 },
    Around: { pad: 0, gap: 0 },
    "Around name": { words: { size: 13, weight: 500, line: 19 } },
    "Around says": small,
    Look: { ...entry, fill: 0xbf5b0514 },
    "Which says": small,
    Reads: { ...pane, gap: 7 },
    ...{ When: clock, "How much": label, Parts: { gap: 2, pad: [6, 0] } },
    ...{ Part: entry, "Part what": { gap: 0 }, "Part name": name, "Part about": small },
    ...{ "Part uses": { gap: 6 }, "Part now": digits },
    ...{ Mark: small, "Lane mark phone": small },
    ...{ "Wall time": { words: { size: 26, weight: 300, line: 34 } }, "Wall says": label },
    "Wall looks": { ink: AMBER, words: label.words },
    "Harbour phone": { gap: 12 },
    "Tiles phone": { gap: 8 },
    "Tile phone": { ...tile, pad: [10, 12] },
    ...{
      "Tile name phone": label,
      "Tile now phone": { words: { size: 21, weight: 300, line: 28 } },
    },
    "Clock phone": { words: { size: 26, weight: 300, line: 34 } },
    ...{ "Work phone": entry, "What phone": { gap: 0 }, "Name phone": name },
    ...{ "About phone": small, "Uses phone": digits },
    ...{ "At phone": { words: { size: 26, weight: 300, line: 34 } }, "Much phone": label },
    ...{ "Ranges phone": { gap: 2 }, "Range phone": choice },
  },
  dark: {
    behind: {
      fill: { from: 0x1b1c29ff, to: 0x11111aff },
      far: { from: 0x5f8df52e, to: 0xb04cc824 },
    },
    paper: {
      ...{ shade: 0x0a0a10c8, shadow: 0x000000ff, ink: nightText, hint: nightQuiet },
      ...{ ring: 0x8fc7ffff, mark: 0x6f95f566, names: nightQuiet, depths: [NONE] },
      things: { crane: 0x679bfeff, boat: 0xab5ac8ff, shop: 0x10b4acff, rest: 0x7a7a8aff },
      ...{ order: [0xb4eaf7ff, 0x7b59adff], alarm: 0xfa9b58ff },
    },
    kinds: {
      button: {
        ...{ edge: 0xc9d2f733, ink: nightText },
        hover: { fill: 0x343a56ff, edge: 0xc9d2f74d, ink: 0xffffffff },
        press: { fill: 0x262b42ff, ink: 0xffffffff },
        on: { fill: 0xc9d2f71f, ink: 0xffffffff },
      },
    },
    placed: {
      fill: NONE,
      hover: { fill: 0x343a56ff, ink: 0xffffffff },
      press: { fill: 0x262b42ff, ink: 0xffffffff },
      on: { fill: 0xc9d2f71f, ink: 0xffffffff },
    },
    over: { fill: 0x24273bfa, edge: 0xc9d2f729 },
    boxes: {
      Verdict: nightAlarm,
      ...{ Range: nightChoice, "Power range": nightChoice, "Range phone": nightChoice },
      ...{ Tile: nightTile, "Tile phone": nightTile, Kind: nightChoice },
      ...{ "Tile name": quiet, "Tile of": quiet, "Tile name phone": quiet },
      ...{ Caption: quiet, Hint: quiet, About: quiet, Weighs: quiet },
      ...{ Thing: nightFlag, "Wall thing": nightFlag, "Thing phone": nightFlag },
      ...{ Plot: quiet, "Wall plot": quiet, "Plot phone": quiet },
      ...{ Right: nightPane, Foot: nightPane, Reads: nightPane, "Around says": quiet },
      ...{ Work: nightRow, Look: { fill: 0xfa9b581f } },
      ...{ "Which says": quiet, "How much": quiet, "Part about": quiet },
      ...{ Mark: quiet, "Lane mark phone": quiet, "Wall says": quiet },
      "Wall looks": { ink: nightAmber },
      ...{ "About phone": quiet, "Much phone": quiet },
    },
  },
});
