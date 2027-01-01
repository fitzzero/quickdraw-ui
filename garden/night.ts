import { palette } from "@fitzzero/quickdraw-ui/flesh";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import YourChats from "../drawings/your-chats";

const NONE = 0;
const FONT = 'Inter, "SF Pro Display", "Segoe UI Variable Display", system-ui, sans-serif';

/** Words have two shades, and never a color. All color comes from what a page shows. */
const { ink, soft, touch, ring, mark, shade, shadow } = palette({
  //      by day      at night
  ink: [0x23273dff, 0xc9d2f7ff],
  soft: [0x4d5474ff, 0x9fa9d1ff],
  // The words of what the mouse is on.
  touch: [0x23273dff, 0xffffffff],
  ring: [0x3b52c4ff, 0x8fc7ffff],
  mark: [0x3b52c440, 0x6f95f566],
  shade: [0x23273d52, 0x0a0a10c8],
  shadow: [0x23273dff, 0x000000ff],
});
const { above, below, left, right, top, bottom, lid, near, held, well, rim, knob } = palette({
  // The sky, and two lights far behind it.
  above: [0xf0f2fbff, 0x1b1c29ff],
  below: [0xdde2f2ff, 0x11111aff],
  left: [0x7eb2ff52, 0x5f8df52e],
  right: [0xf3a1c952, 0xb04cc824],
  // One sees a bit through every surface.
  top: [0xffffffd9, 0x2a2e4599],
  bottom: [0xf6f8ffb3, 0x1c1e2c99],
  lid: [0xfafbfff5, 0x24273bfa],
  // What comes toward the hand has a surface of its own, and so has what somebody holds down.
  near: [0xffffffff, 0x343a56ff],
  held: [0xe4e8f8ff, 0x262b42ff],
  // What one fills in or turns on, the edge of that, and the knob.
  well: [0xffffffcc, 0x12131dcc],
  rim: [0x6d7599ff, 0x676f98ff],
  knob: [0x6d7599ff, 0x7f88b3ff],
});
/** What a screen is there for: the one thing that isn't glass. Below the mouse it's `lit`, and `said` are its words. */
const { first, lit, said, face, chosen } = palette({
  first: [0x2b3050ff, 0xc9d2f7ff],
  lit: [0x3a4068ff, 0xe6ebffff],
  said: [0xffffffff, 0x16171fff],
  face: [0x2b3050ff, 0x3a4164ff],
  chosen: [0xffffffff, 0x3a4164ff],
});
/** For charts: the kinds of things. */
const things = palette({
  words: [0x3f55e4ff, 0x679bfeff],
  photos: [0x960a9eff, 0xab5ac8ff],
  calls: [0x046c59ff, 0x10b4acff],
  rest: [0x7c7e96ff, 0x7a7a8aff],
});
/** What comes first and last in an order, and what somebody should look at. */
const { nearest, furthest, alarm } = palette({
  nearest: [0x4b2a78ff, 0xb4eaf7ff],
  furthest: [0x6285bfff, 0x7b59adff],
  alarm: [0xbf5b05ff, 0xfa9b58ff],
});
/** The sky in the middle of the page. */
const sky = above.mix(below, 50);

/** One hardly sees an edge. */
const pane = { round: 16, line: 1, fill: { from: top, to: bottom }, edge: ink.at(12) } as const;
/** It comes toward the hand, and only then has a surface of its own. */
const comes = { rises: 8, leans: 3 } as const;

const main = {
  ...{ fill: first, edge: NONE, ink: said },
  hover: { fill: lit, edge: NONE, ink: said, ...comes },
  press: { fill: first.darker(15), edge: NONE, ink: said, rises: -3 },
} as const;

export default dress(YourChats, {
  name: "Night",
  words: { font: FONT, size: 15, weight: 400, line: 22 },
  behind: { fill: { from: above, to: below }, far: { from: left, to: right } },
  paper: {
    ...{ ink, hint: soft, ring, mark, shade, shadow },
    ...{ things, order: [nearest, furthest], alarm },
  },
  kinds: {
    screen: { pad: 18, gap: 18 },
    row: { gap: 12 },
    column: { gap: 4 },
    title: { words: { size: 18, weight: 500, line: 26 } },
    picture: { wide: 32, high: 32, round: 10, fill: face, ink: 0xffffffff },
    button: {
      ...{ pad: [8, 18], high: 44, wide: 44, middle: true, round: 22, line: 1 },
      ...{ fill: NONE, edge: ink.at(20), ink, words: { weight: 500 } },
      hover: { fill: near, edge: ink.at(30), ink: touch, ...comes },
      press: { fill: held, rises: -3 },
      off: { fill: NONE, edge: ink.at(12), ink: soft },
    },
    link: {
      ...{ pad: [8, 14], high: 44, round: 12, ink: soft, words: { weight: 500 } },
      hover: { fill: near.at(90), ink },
      press: { fill: held, ink },
      on: { fill: ink.at(10), ink },
    },
    field: {
      ...{ pad: [0, 16], high: 48, round: 14, line: 1, words: { size: 16 } },
      ...{ fill: well, edge: rim, hover: { edge: soft } },
    },
    toggle: {
      ...{ high: 44, line: 1, words: { weight: 500 }, fill: well, edge: knob },
      hover: { edge: soft },
      press: { fill: held },
      on: { fill: first, edge: chosen },
      off: { fill: NONE, edge: rim.mix(below, 35), ink: soft },
    },
  },
  many: { pad: [8, 14] },
  placed: {
    // The name of a thing can lie on its roof, in the full color of that. So each has the color of the page behind it.
    ...{ pad: [0, 8], high: 22, wide: 0, round: 11, line: 0, fill: sky.at(80) },
    words: { size: 13, weight: 500, line: 18 },
    hover: { fill: near, ink: touch },
    press: { fill: held, ink: touch },
    on: { fill: sky.mix(ink, 10).at(80), ink: touch },
  },
  over: {
    ...{ pad: 24, gap: 18, round: 20, line: 1 },
    ...{ fill: lid, edge: ink.at(14), shadow: { far: 20, soft: 60, strong: 0.25 } },
  },
  boxes: {
    "Your chats.Sidebar": { ...pane, pad: [16, 12], gap: 12, turned: { right: 7 } },
    "Your chats.Brand": { pad: [0, 8] },
    "Your chats.Places": { gap: 2 },
    Recent: { pad: [14, 14], ink: soft, words: { size: 13, line: 18 } },
    "Sidebar.User": {
      ...{ pad: [6, 10], gap: 12, round: 14, line: 0, fill: NONE },
      ...{ hover: { fill: near.at(90), ...comes }, press: { fill: held, rises: -3 } },
    },
    "Sidebar.Face": { wide: 36, high: 36, round: 18 },
    Who: { gap: 0 },
    "My name": { words: { weight: 500, line: 20 } },
    "My email": { ink: soft, words: { size: 13, line: 18 } },
    "User menu": { pad: 8, gap: 2 },
    "Sign Out": {
      ...{ pad: [8, 14], middle: false, round: 12, line: 0, ink: soft },
      ...{ hover: { fill: ink.at(10), ink }, press: { fill: ink.at(17) } },
    },
    "Your chats.Page": { gap: 14 },
    "Your chats.Bar": { pad: [0, 8] },
    "Your chats phone.Bar": { pad: [0, 4] },
    "Your chats.Main": { pad: [18, 24], gap: 20 },
    Heading: { words: { size: 30, weight: 300, line: 38, track: -0.4 } },
    "New Chat": main,
    Create: main,
    List: { gap: 12 },
    Chat: {
      ...{ ...pane, pad: [14, 18], gap: 2 },
      ...{ hover: { fill: near, edge: ink.at(24), ...comes }, press: { rises: -3 } },
    },
    "Chat title": { words: { weight: 500 } },
    About: { ink: soft, words: { size: 13, line: 18 } },
    Toast: { pad: 8, round: 16 },
    "What happened": { pad: [11, 12] },
  },
  // By day, a button keeps the color of its words while somebody holds it down. So no pair can say this.
  dark: { kinds: { button: { press: { ink: 0xffffffff } } } },
});
