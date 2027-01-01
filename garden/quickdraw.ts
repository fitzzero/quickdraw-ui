import { palette } from "@fitzzero/quickdraw-ui/flesh";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import YourChats from "../drawings/your-chats";

const NONE = 0;
const FONT = 'Inter, "SF Pro Display", "Segoe UI Variable Display", system-ui, sans-serif';

/** It's always dark here, so each of them is the same by day and at night. */
const { blue, violet } = palette({ blue: 0x7aa2f7ff, violet: 0x7c4dffff });

/** Light falls on the glass from the top left. There its edge is blue, and violet at the other end. */
const rim = { from: 0x7dcfffa0, via: blue.at(30), to: 0x9d6bffa0, goes: "down right" } as const;
const faint = { from: 0x7dcfff52, via: blue.at(15), to: 0x9d6bff52, goes: "down right" } as const;
const lit = { from: 0xa5e3ffff, via: 0x9db2ffff, to: 0xa67cffff, goes: "down right" } as const;
/** A thin line of light, the brightest in its middle. */
const beam = { from: violet.at(25), via: 0x9fdcffd0, to: violet.at(25), goes: "right" } as const;

const pane = { round: 20, line: 1, shadow: { far: 10, soft: 28, strong: 0.45 } } as const;

/** What a screen is there for. There's one of it, or two. */
const first = {
  fill: { from: 0x7f52ffff, to: 0x5b2fe0ff },
  edge: { from: 0xd6c6ffff, to: 0x8a62ffff },
  ink: 0xffffffff,
  light: violet,
  glow: { soft: 22, strong: 0.6 },
  hover: {
    ...{ edge: { from: 0xffffffff, to: 0xb79dffff }, glow: { far: 1, soft: 34, strong: 0.95 } },
    ...{ rises: 4, leans: 3 },
  },
  press: {
    ...{ fill: { from: 0x5326d6ff, to: 0x6d40f5ff }, glow: { soft: 14, strong: 0.7 } },
    rises: -3,
  },
} as const;
/** In a menu, a button is as quiet as a link. */
const quiet = {
  pad: [8, 12],
  middle: false,
  words: { weight: 500 },
  fill: NONE,
  edge: NONE,
  ink: 0xb4bde2ff,
  glow: "none",
  thick: 0,
  hover: { fill: blue.at(14), edge: NONE, ink: 0xffffffff, glow: "none", rises: 0, leans: 0 },
  press: { fill: blue.at(25), edge: NONE, glow: "none", rises: 0 },
  off: { rises: 0 },
} as const;

export default dress(YourChats, {
  name: "Quickdraw",
  words: { font: FONT, size: 15, weight: 400, line: 22 },
  behind: {
    fill: { from: 0x181a2cff, to: 0x0b0c15ff },
    dots: { every: 32, size: 1, ink: blue.at(25) },
  },
  paper: {
    shade: 0x05060cb8,
    shadow: 0x000000ff,
    ink: 0xe4e9fdff,
    hint: 0x9aa5ceff,
    ring: 0x7dcfffff,
    mark: violet.at(50),
    names: 0xaab4daff,
    depths: [NONE],
    things: { words: 0x649efdff, photos: 0x8a5cecff, calls: 0x76daf5ff, rest: 0x787b95ff },
    order: [0xb5ecffff, 0x7449daff],
    alarm: 0xffc27dff,
  },
  kinds: {
    screen: { pad: 12, gap: 12 },
    row: { gap: 12 },
    column: { gap: 4 },
    title: { words: { size: 20, weight: 700, line: 28, track: -0.3 } },
    picture: {
      wide: 32,
      high: 32,
      round: 10,
      fill: { from: 0x8fdcffff, via: blue, to: violet, goes: "down right" },
      ink: 0x05060cff,
      glow: { soft: 18, strong: 0.5 },
      light: violet,
    },
    button: {
      pad: [8, 18],
      high: 44,
      wide: 44,
      middle: true,
      round: 12,
      line: 1,
      fill: { from: 0x2d3257ff, to: 0x1f2240ff },
      edge: rim,
      words: { weight: 600 },
      glow: { soft: 14, strong: 0.22 },
      light: blue,
      thick: 5,
      hover: { edge: lit, ink: 0xffffffff, glow: { soft: 24, strong: 0.55 }, rises: 4, leans: 3 },
      press: {
        ...{ fill: { from: 0x1b1e38ff, to: 0x2a2e52ff }, glow: { soft: 10, strong: 0.6 } },
        rises: -3,
      },
      // It lies low for as long as nobody can use it, and comes up as soon as one can.
      off: { fill: 0x1b1d30ff, edge: 0x3a406899, ink: 0x8790b8ff, glow: "none", rises: -3 },
    },
    link: {
      pad: [8, 12],
      high: 44,
      round: 12,
      line: 1,
      edge: NONE,
      ink: 0xb4bde2ff,
      words: { weight: 500 },
      light: violet,
      hover: { fill: blue.at(14), ink: 0xffffffff },
      press: { fill: blue.at(25) },
      on: {
        fill: { from: violet.at(50), to: violet.at(10), goes: "right" },
        edge: { from: 0x9fdcffd0, to: violet.at(20), goes: "right" },
        ink: 0xffffffff,
        glow: { soft: 18, strong: 0.35 },
      },
    },
    field: {
      pad: [0, 14],
      high: 48,
      round: 12,
      line: 1,
      fill: 0x0c0d17ff,
      edge: 0x59628fff,
      words: { size: 16 },
      hover: { edge: blue },
    },
    toggle: {
      ...{ high: 44, line: 1, words: { weight: 500 }, fill: 0x0c0d17ff, edge: blue },
      thick: 3,
      hover: { rises: 1 },
      press: { fill: 0x1e2547ff, rises: -2 },
      on: { fill: 0x4b36a8ff, edge: 0xd5c9ffff },
      off: { fill: 0x1b1d30ff, edge: 0x4a5180ff, ink: 0x8790b8ff },
    },
  },
  many: { pad: [8, 12] },
  placed: {
    // The name of a thing can lie on its roof, in the full color of that. So each has the color of the page behind it.
    ...{ pad: [0, 8], high: 22, wide: 0, round: 11, line: 0, fill: 0x121321cc },
    ...{ glow: "none", shadow: "none", light: NONE, thick: 0 },
    words: { size: 13, weight: 500, line: 18 },
    hover: { fill: 0x21273fcc, ink: 0xffffffff, glow: "none" },
    press: { fill: 0x2c3757cc, glow: "none" },
    on: { fill: 0x3c2a7acc, ink: 0xffffffff, glow: "none" },
  },
  over: {
    pad: 24,
    gap: 18,
    // A button has a side, and what lies on top has a deep shadow. So a menu stands further away from it.
    apart: 12,
    round: 22,
    line: 1,
    fill: { from: 0x2b2f52ff, to: 0x191b30ff },
    edge: rim,
    shadow: { far: 24, soft: 60, strong: 0.7 },
    glow: { soft: 60, strong: 0.28 },
    light: violet,
  },
  boxes: {
    "Your chats.Sidebar": {
      ...pane,
      pad: [14, 12],
      gap: 10,
      fill: { from: 0x24284aff, to: 0x14162aff },
      edge: rim,
    },
    "Your chats.Brand": { pad: [2, 6] },
    "Your chats.Places": { gap: 2 },
    Recent: {
      pad: [14, 12],
      ink: 0xc3a6ffff,
      words: { size: 11, weight: 700, line: 14, track: 1.6, caps: true },
    },
    "Sidebar.User": {
      pad: [7, 10],
      gap: 12,
      round: 14,
      line: 1,
      fill: { from: 0x2d325780, to: 0x1f224080 },
      edge: faint,
      thick: 5,
    },
    "Sidebar.Face": { wide: 36, high: 36, round: 18, glow: { soft: 10, strong: 0.4 } },
    Who: { gap: 0 },
    "My name": { words: { weight: 600, line: 20 } },
    "My email": { ink: 0xa3adcfff, words: { size: 13, line: 18 } },
    "User menu": { pad: 8, gap: 2, round: 18 },
    "Sign Out": quiet,
    "Your chats.Page": { gap: 12 },
    "Your chats.Bar": {
      ...pane,
      pad: [0, 16],
      fill: { from: 0x262a4cff, to: 0x1a1d35ff },
      edge: beam,
    },
    "Your chats.Page name": { words: { weight: 600 } },
    "Your chats phone.Bar": {
      ...pane,
      pad: [0, 10],
      fill: { from: 0x262a4cff, to: 0x1a1d35ff },
      edge: beam,
    },
    "Your chats phone.Page name": { words: { weight: 600 } },
    "Your chats.Main": {
      round: 20,
      line: 1,
      pad: [24, 20],
      gap: 18,
      fill: { from: 0x20244466, to: 0x12142566 },
      edge: faint,
    },
    Heading: { words: { size: 30, weight: 800, line: 38, track: -0.9 } },
    "New Chat": first,
    Create: first,
    List: { gap: 14 },
    Chat: {
      pad: [14, 18],
      gap: 2,
      round: 16,
      line: 1,
      fill: { from: 0x2a2e52e6, to: 0x1c1f39e6 },
      edge: faint,
      light: blue,
      shadow: { far: 4, soft: 10, strong: 0.35 },
      thick: 6,
      hover: {
        ...{ edge: rim, glow: { soft: 20, strong: 0.2 }, rises: 5, leans: 3 },
        shadow: { far: 5, soft: 12, strong: 0.6 },
      },
      press: {
        ...{ fill: { from: 0x1c1f39ff, to: 0x282c4fff }, glow: { soft: 10, strong: 0.5 } },
        rises: -3,
      },
    },
    "Chat title": { ink: 0xf3f5ffff, words: { weight: 600 } },
    About: { ink: 0xa3adcfff, words: { size: 13, line: 18 } },
    Toast: { pad: 8, round: 18 },
    "What happened": { pad: [11, 12] },
  },
});
