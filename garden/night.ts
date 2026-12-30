import { dress } from "@fitzzero/quickdraw-ui/solid";
import YourChats from "../drawings/your-chats";

const NONE = 0;
const FONT = 'Inter, "SF Pro Display", "Segoe UI Variable Display", system-ui, sans-serif';

/** Words have two shades, and never a color. All color comes from what a page shows. */
const [TEXT, QUIET] = [0x23273dff, 0x4d5474ff];
/** One sees a bit through every surface, and hardly any edge. */
const glass = { from: 0xffffffd9, to: 0xf6f8ffb3 } as const;
const pane = { round: 16, line: 1, fill: glass, edge: 0x23273d1f } as const;
/** It comes toward the hand, and only then has a surface of its own. */
const near = { rises: 8, leans: 3 } as const;

/** What a screen is there for: the one thing that isn't glass. */
const first = {
  ...{ fill: 0x2b3050ff, edge: NONE, ink: 0xffffffff },
  hover: { fill: 0x3a4068ff, edge: NONE, ink: 0xffffffff, ...near },
  press: { fill: 0x1f2340ff, edge: NONE, ink: 0xffffffff, rises: -3 },
} as const;
const nightFirst = {
  ...{ fill: 0xc9d2f7ff, edge: NONE, ink: 0x16171fff },
  hover: { fill: 0xe6ebffff, edge: NONE, ink: 0x16171fff },
  press: { fill: 0xaab4dfff, edge: NONE, ink: 0x16171fff },
} as const;
const [nightText, nightQuiet] = [0xc9d2f7ff, 0x9fa9d1ff];
const nightGlass = { from: 0x2a2e4599, to: 0x1c1e2c99 } as const;
const nightPane = { fill: nightGlass, edge: 0xc9d2f71a } as const;

export default dress(YourChats, {
  name: "Night",
  words: { font: FONT, size: 15, weight: 400, line: 22 },
  behind: {
    fill: { from: 0xf0f2fbff, to: 0xdde2f2ff },
    far: { from: 0x7eb2ff52, to: 0xf3a1c952 },
  },
  paper: {
    ...{ shade: 0x23273d52, shadow: 0x23273dff, ink: TEXT, hint: QUIET, ring: 0x3b52c4ff },
    ...{ mark: 0x3b52c440, names: QUIET, depths: [NONE] },
    things: { words: 0x3f55e4ff, photos: 0x960a9eff, calls: 0x046c59ff, rest: 0x7c7e96ff },
    ...{ order: [0x4b2a78ff, 0x6285bfff], alarm: 0xbf5b05ff },
  },
  kinds: {
    screen: { pad: 18, gap: 18 },
    row: { gap: 12 },
    column: { gap: 4 },
    title: { words: { size: 18, weight: 500, line: 26 } },
    picture: { wide: 32, high: 32, round: 10, fill: 0x2b3050ff, ink: 0xffffffff },
    button: {
      ...{ pad: [8, 18], high: 44, wide: 44, middle: true, round: 22, line: 1 },
      ...{ fill: NONE, edge: 0x23273d33, ink: TEXT, words: { weight: 500 } },
      hover: { fill: 0xffffffff, edge: 0x23273d4d, ...near },
      press: { fill: 0xe4e8f8ff, rises: -3 },
      off: { fill: NONE, edge: 0x23273d1f, ink: QUIET },
    },
    link: {
      ...{ pad: [8, 14], high: 44, round: 12, ink: QUIET, words: { weight: 500 } },
      hover: { fill: 0xffffffe6, ink: TEXT },
      press: { fill: 0xe4e8f8ff, ink: TEXT },
      on: { fill: 0x23273d14, ink: TEXT },
    },
    field: {
      ...{ pad: [0, 16], high: 48, round: 14, line: 1, words: { size: 16 } },
      ...{ fill: 0xffffffcc, edge: 0x6d7599ff, hover: { edge: 0x4d5474ff } },
    },
    toggle: {
      ...{ high: 44, line: 1, words: { weight: 500 }, fill: 0xffffffcc, edge: 0x6d7599ff },
      hover: { edge: 0x4d5474ff },
      press: { fill: 0xe4e8f8ff },
      on: { fill: 0x2b3050ff, edge: 0xffffffff },
      off: { fill: NONE, edge: 0x9ba2c0ff, ink: QUIET },
    },
  },
  many: { pad: [8, 14] },
  placed: {
    // The name of a thing can lie on its roof, in the full color of that. So each has the color of the page behind it.
    ...{ pad: [0, 8], high: 22, wide: 0, round: 11, line: 0, fill: 0xe7eaf7cc },
    words: { size: 13, weight: 500, line: 18 },
    hover: { fill: 0xffffffff, ink: TEXT },
    press: { fill: 0xe4e8f8ff, ink: TEXT },
    on: { fill: 0xd8dbe8cc, ink: TEXT },
  },
  over: {
    ...{ pad: 24, gap: 18, round: 20, line: 1 },
    ...{ fill: 0xfafbfff5, edge: 0x23273d1f, shadow: { far: 20, soft: 60, strong: 0.25 } },
  },
  boxes: {
    "Your chats.Sidebar": { ...pane, pad: [16, 12], gap: 12, turned: { right: 7 } },
    "Your chats.Brand": { pad: [0, 8] },
    "Your chats.Places": { gap: 2 },
    Recent: { pad: [14, 14], ink: QUIET, words: { size: 13, line: 18 } },
    "Sidebar.User": {
      ...{ pad: [6, 10], gap: 12, round: 14, line: 0, fill: NONE },
      ...{ hover: { fill: 0xffffffe6, ...near }, press: { fill: 0xe4e8f8ff, rises: -3 } },
    },
    "Sidebar.Face": { wide: 36, high: 36, round: 18 },
    Who: { gap: 0 },
    "My name": { words: { weight: 500, line: 20 } },
    "My email": { ink: QUIET, words: { size: 13, line: 18 } },
    "User menu": { pad: 8, gap: 2 },
    "Sign Out": {
      ...{ pad: [8, 14], middle: false, round: 12, line: 0, ink: QUIET },
      ...{ hover: { fill: 0x23273d14, ink: TEXT }, press: { fill: 0x23273d24 } },
    },
    "Your chats.Page": { gap: 14 },
    "Your chats.Bar": { pad: [0, 8] },
    "Your chats phone.Bar": { pad: [0, 4] },
    "Your chats.Main": { pad: [18, 24], gap: 20 },
    Heading: { words: { size: 30, weight: 300, line: 38, track: -0.4 } },
    "New Chat": first,
    Create: first,
    List: { gap: 12 },
    Chat: {
      ...{ ...pane, pad: [14, 18], gap: 2 },
      ...{ hover: { fill: 0xffffffff, edge: 0x23273d3d, ...near }, press: { rises: -3 } },
    },
    "Chat title": { words: { weight: 500 } },
    About: { ink: QUIET, words: { size: 13, line: 18 } },
    Toast: { pad: 8, round: 16 },
    "What happened": { pad: [11, 12] },
  },
  dark: {
    behind: {
      fill: { from: 0x1b1c29ff, to: 0x11111aff },
      far: { from: 0x5f8df52e, to: 0xb04cc824 },
    },
    paper: {
      ...{ shade: 0x0a0a10c8, shadow: 0x000000ff, ink: nightText, hint: nightQuiet },
      ...{ ring: 0x8fc7ffff, mark: 0x6f95f566, names: nightQuiet, depths: [NONE] },
      things: { words: 0x679bfeff, photos: 0xab5ac8ff, calls: 0x10b4acff, rest: 0x7a7a8aff },
      ...{ order: [0xb4eaf7ff, 0x7b59adff], alarm: 0xfa9b58ff },
    },
    kinds: {
      picture: { fill: 0x3a4164ff, ink: 0xffffffff },
      button: {
        ...{ edge: 0xc9d2f733, ink: nightText },
        hover: { fill: 0x343a56ff, edge: 0xc9d2f74d, ink: 0xffffffff },
        press: { fill: 0x262b42ff, ink: 0xffffffff },
        off: { edge: 0xc9d2f71f, ink: nightQuiet },
      },
      link: {
        ink: nightQuiet,
        hover: { fill: 0x343a56e6, ink: nightText },
        press: { fill: 0x262b42ff, ink: nightText },
        on: { fill: 0xc9d2f71f, ink: nightText },
      },
      field: { fill: 0x12131dcc, edge: 0x676f98ff, hover: { edge: 0x9fa9d1ff } },
      toggle: {
        ...{ fill: 0x12131dcc, edge: 0x7f88b3ff, hover: { edge: 0x9fa9d1ff } },
        press: { fill: 0x262b42ff },
        on: { fill: 0xc9d2f7ff, edge: 0x3a4164ff },
        off: { fill: NONE, edge: 0x4d5474ff, ink: nightQuiet },
      },
    },
    placed: {
      fill: 0x161722cc,
      hover: { fill: 0x343a56ff, ink: 0xffffffff },
      press: { fill: 0x262b42ff, ink: 0xffffffff },
      on: { fill: 0x2c2e3ccc, ink: 0xffffffff },
    },
    over: { fill: 0x24273bfa, edge: 0xc9d2f729 },
    boxes: {
      "Your chats.Sidebar": nightPane,
      Recent: { ink: nightQuiet },
      "Sidebar.User": { hover: { fill: 0x343a56e6 }, press: { fill: 0x262b42ff } },
      "My email": { ink: nightQuiet },
      "Sign Out": {
        ink: nightQuiet,
        hover: { fill: 0xc9d2f71f, ink: nightText },
        press: { fill: 0xc9d2f733 },
      },
      "New Chat": nightFirst,
      Create: nightFirst,
      Chat: { ...nightPane, hover: { fill: 0x343a56ff, edge: 0xc9d2f73d } },
      About: { ink: nightQuiet },
    },
  },
});
