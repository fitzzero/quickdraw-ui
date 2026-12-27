import { dress } from "@fitzzero/quickdraw-ui/flesh";
import YourChats from "../drawings/your-chats";

const NONE = 0;
const FONT =
  '"Avenir Next", "Segoe UI Variable Text", "Segoe UI", "Noto Sans", system-ui, sans-serif';

const quiet = { far: 1, soft: 3, strong: 0.1 };
/** A shadow without any blur is a thin line below the box. */
const below = { far: 1, soft: 0, strong: 0.1 };

/** What a screen is there for. It's the only thing in the one color. */
const first = {
  fill: 0x2155c4ff,
  edge: 0x2155c4ff,
  ink: 0xffffffff,
  hover: { fill: 0x1b47a6ff, edge: 0x1b47a6ff, shadow: { far: 2, soft: 6, strong: 0.2 } },
  press: { fill: 0x163a88ff, edge: 0x163a88ff, shadow: "none" },
} as const;
const nightFirst = {
  ...{ fill: 0x3a6fe0ff, edge: 0x3a6fe0ff, ink: 0xffffffff },
  hover: { fill: 0x3464ccff, edge: 0x7fa6f5ff },
  press: { fill: 0x2c55afff, edge: 0x2c55afff },
} as const;
/** In a menu, a button is as quiet as a link. */
const plain = {
  pad: [8, 12],
  middle: false,
  words: { weight: 500 },
  fill: NONE,
  edge: NONE,
  shadow: "none",
} as const;

export default dress(YourChats, {
  name: "Office",
  words: { font: FONT, size: 15, weight: 400, line: 22 },
  behind: { fill: 0xfaf9f6ff },
  paper: {
    shade: 0x23262d47,
    shadow: 0x23262dff,
    ink: 0x23262dff,
    hint: 0x666c78ff,
    ring: 0x2155c4ff,
    mark: 0x2155c440,
    names: 0x5b616dff,
    depths: [NONE],
  },
  kinds: {
    screen: { pad: 0, gap: 0 },
    row: { gap: 12 },
    column: { gap: 4 },
    title: { words: { size: 18, weight: 600, line: 26 } },
    picture: { wide: 32, high: 32, round: 8, fill: 0x2155c4ff },
    button: {
      ...{ pad: [8, 16], high: 44, wide: 44, middle: true, round: 8, line: 1 },
      fill: 0xffffffff,
      edge: 0xd5d0c4ff,
      shadow: quiet,
      words: { weight: 600 },
      hover: { fill: 0xfaf9f6ff, edge: 0xb3ad9eff },
      press: { fill: 0xefece5ff, shadow: "none" },
      off: { fill: 0xf3f1ebff, edge: 0xe3dfd5ff, ink: 0x686d77ff, shadow: "none" },
    },
    link: {
      ...{ pad: [8, 12], high: 44, round: 8 },
      ink: 0x474d58ff,
      words: { weight: 500 },
      hover: { fill: 0x23262d0f, ink: 0x23262dff },
      press: { fill: 0x23262d1f },
      on: { fill: 0x2155c41f, ink: 0x1b47a6ff },
    },
    field: {
      ...{ pad: [0, 14], high: 48, round: 8, line: 1 },
      fill: 0xffffffff,
      edge: 0x8d887bff,
      words: { size: 16 },
      hover: { edge: 0x5b616dff },
    },
  },
  many: { pad: [8, 12] },
  over: {
    ...{ pad: 24, gap: 16, round: 12, line: 1 },
    fill: 0xffffffff,
    edge: 0xe3dfd5ff,
    shadow: { far: 12, soft: 36, strong: 0.2 },
  },
  boxes: {
    "Your chats.Sidebar": { pad: [16, 12], gap: 12, fill: 0xf1eee7ff },
    "Your chats.Brand": { pad: [0, 8] },
    "Your chats.Places": { gap: 2 },
    Recent: {
      pad: [12, 12],
      ink: 0x5b616dff,
      words: { size: 13, weight: 600, line: 18 },
    },
    "Sidebar.User": {
      ...{ pad: [6, 8], gap: 12, round: 8, fill: NONE, line: 0, shadow: "none" },
      hover: { fill: 0x23262d0f },
      press: { fill: 0x23262d1f },
    },
    "Sidebar.Face": { wide: 36, high: 36, round: 18 },
    Who: { gap: 0 },
    "My name": { words: { weight: 600, line: 20 } },
    "My email": { ink: 0x5b616dff, words: { size: 13, line: 18 } },
    "User menu": { pad: 6, gap: 2, round: 10 },
    "Sign Out": plain,
    "Your chats.Bar": { pad: [0, 16], shadow: below },
    "Your chats.Page name": { pad: [0, 8], words: { weight: 600 } },
    "Your chats phone.Bar": { pad: [0, 12], shadow: below },
    "Your chats phone.Page name": { words: { weight: 600 } },
    "Your chats.Main": { pad: [32, 20], gap: 20 },
    Heading: { words: { size: 28, weight: 600, line: 36, track: -0.3 } },
    "New Chat": first,
    Create: first,
    List: { gap: 8 },
    Chat: {
      ...{ pad: [14, 16], gap: 2, round: 10, line: 1 },
      fill: 0xffffffff,
      edge: 0xe3dfd5ff,
      shadow: quiet,
      hover: { edge: 0x93b0ecff, shadow: { far: 3, soft: 10, strong: 0.12 } },
      press: { fill: 0xf3f6fdff, shadow: "none" },
    },
    "Chat title": { words: { weight: 600 } },
    About: { ink: 0x5b616dff, words: { size: 13, line: 18 } },
    Toast: { pad: 8, round: 12 },
    "What happened": { pad: [11, 12] },
  },
  dark: {
    behind: { fill: 0x1c1d21ff },
    paper: {
      shade: 0x0a0b0d99,
      shadow: 0x000000ff,
      ink: 0xeceae5ff,
      hint: 0xa3a7b0ff,
      ring: 0x8fb2ffff,
      mark: 0x5b8bf466,
      names: 0xa9adb6ff,
      depths: [NONE],
    },
    kinds: {
      picture: { fill: 0x5b8bf4ff },
      button: {
        ...{ fill: 0x2d2f35ff, edge: 0x4b4e57ff },
        hover: { fill: 0x34373eff, edge: 0x6b6f7aff },
        press: { fill: 0x26282dff },
        off: { fill: 0x24262bff, edge: 0x373a42ff, ink: 0x969ba6ff },
      },
      link: {
        ink: 0xc3c6cdff,
        hover: { fill: 0xffffff14, ink: 0xffffffff },
        press: { fill: 0xffffff24 },
        on: { fill: 0x5b8bf433, ink: 0xb4cbffff },
      },
      field: { fill: 0x17181bff, edge: 0x7b808cff, hover: { edge: 0xa9adb6ff } },
    },
    over: { fill: 0x2a2c32ff, edge: 0x44474fff },
    boxes: {
      "Your chats.Sidebar": { fill: 0x232429ff },
      Recent: { ink: 0xa9adb6ff },
      "Sidebar.User": { fill: NONE, hover: { fill: 0xffffff14 }, press: { fill: 0xffffff24 } },
      "My email": { ink: 0xa9adb6ff },
      "Sign Out": { fill: NONE, edge: NONE },
      "New Chat": nightFirst,
      Create: nightFirst,
      Chat: {
        ...{ fill: 0x26282dff, edge: 0x393c44ff },
        hover: { edge: 0x5b8bf4ff },
        press: { fill: 0x202227ff },
      },
      About: { ink: 0xa9adb6ff },
    },
  },
});
