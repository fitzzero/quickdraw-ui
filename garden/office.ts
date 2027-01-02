import { dress, palette } from "@fitzzero/quickdraw-ui/flesh";
import YourChats from "../drawings/your-chats";

const NONE = 0;
const FONT =
  '"Avenir Next", "Segoe UI Variable Text", "Segoe UI", "Noto Sans", system-ui, sans-serif';

const { page, pane, side, well, rim, ink, soft, line, touch, shadow, shade } = palette({
  //      by day      at night
  page: [0xfaf9f6ff, 0x1c1d21ff],
  pane: [0xffffffff, 0x2a2c32ff],
  side: [0xf1eee7ff, 0x232429ff],
  // What one fills in or turns on, and the edge of that.
  well: [0xffffffff, 0x17181bff],
  rim: [0x8d887bff, 0x7b808cff],
  ink: [0x23262dff, 0xeceae5ff],
  soft: [0x545a66ff, 0xb2b6bfff],
  line: [0xd5d0c4ff, 0x4b4e57ff],
  // The words of what the mouse is on. A little of it lies over what is below them.
  touch: [0x23262dff, 0xffffffff],
  shadow: [0x23262dff, 0x000000ff],
  // One sees through that, so the page is still there below a dialog.
  shade: [0x23262d47, 0x0a0b0d99],
});
/** There's only one blue, and `brand` is for what a screen is there for. */
const { brand, sky, lit, mark } = palette({
  brand: [0x2155c4ff, 0x3a6fe0ff],
  // For words and lines on the page itself. At night, it has to be lighter there.
  sky: [0x2155c4ff, 0x8fb2ffff],
  // Where somebody is, and the edge of a chat that the mouse is on.
  lit: [0x93b0ecff, 0x5b8bf4ff],
  // Over marked words.
  mark: [0x2155c440, 0x5b8bf466],
});
/** For charts: the kinds of things. */
const things = palette({
  words: [0x2155c4ff, 0x5b9ff4ff],
  photos: [0x951c5aff, 0xd0425dff],
  calls: [0x4d6b20ff, 0x79a832ff],
  rest: [0x7a8192ff, 0x747a8cff],
});
/** What comes first and last in an order, and what somebody should look at. */
const { first, last, alarm } = palette({
  first: [0x122e6bff, 0xc3d8ffff],
  last: [0x6d8dd0ff, 0x4a6bb5ff],
  alarm: [0xd2771eff, 0xffb46eff],
});
/** What nobody can use right now is quieter, and so is a hint. One can still read both. */
const [flat, faint] = [side.mix(page, 30), soft.mix(page, 12)];

const quiet = { far: 1, soft: 3, strong: 0.1 };
/** A shadow without any blur is a thin line below the box. */
const below = { far: 1, soft: 0, strong: 0.1 };

/** What a screen is there for. It's the only thing in the one color. */
const main = {
  ...{ fill: brand, edge: brand, ink: brand.on },
  hover: {
    ...{ fill: brand.darker(12), edge: sky.darker(10) },
    shadow: { far: 2, soft: 6, strong: 0.2 },
  },
  press: { fill: brand.darker(26), edge: brand.darker(26), shadow: "none" },
} as const;
/** In a menu, a button is as quiet as a link. */
const plain = {
  pad: [8, 12],
  shadow: "none",
  ...{ middle: false, words: { weight: 500 }, fill: NONE, edge: NONE },
} as const;

export default dress(YourChats, {
  name: "Office",
  words: { font: FONT, size: 15, weight: 400, line: 22 },
  behind: { fill: page },
  paper: {
    ...{ ink, hint: faint, names: soft, ring: sky, mark, shade, shadow },
    ...{ things, order: [first, last], alarm },
  },
  kinds: {
    screen: { pad: 0, gap: 0 },
    row: { gap: 12 },
    column: { gap: 4 },
    title: { words: { size: 18, weight: 600, line: 26 } },
    picture: { wide: 32, high: 32, round: 8, fill: brand, ink: brand.on },
    button: {
      ...{ pad: [8, 16], high: 44, wide: 44, middle: true, round: 8, words: { weight: 600 } },
      ...{ line: 1, fill: pane, edge: line, shadow: quiet },
      hover: { fill: pane.mix(ink, 4), edge: line.mix(ink, 21) },
      press: { fill: side, shadow: "none" },
      off: { fill: flat, edge: line.mix(page, 35), ink: faint, shadow: "none" },
    },
    link: {
      ...{ pad: [8, 12], high: 44, round: 8, words: { weight: 500 }, ink: soft.mix(ink, 28) },
      hover: { fill: touch.at(7), ink: touch },
      press: { fill: touch.at(13) },
      on: { fill: lit.at(22), ink: sky.mix(ink, 30) },
    },
    field: {
      ...{ pad: [0, 14], high: 48, round: 8, line: 1, words: { size: 16 } },
      ...{ fill: well, edge: rim, hover: { edge: soft } },
    },
    toggle: {
      ...{ high: 44, line: 1, fill: well, edge: rim.mix(ink, 15), hover: { edge: soft } },
      press: { fill: side },
      on: { fill: brand, edge: brand.on },
      off: { fill: flat, edge: line.mix(rim, 42), ink: faint },
    },
  },
  many: { pad: [8, 12] },
  placed: {
    // The name of a thing can lie on its roof, in the full color of that. So each has the color of the page behind it.
    ...{ pad: [0, 8], high: 22, wide: 0, round: 6, line: 0, fill: page.at(80), shadow: "none" },
    words: { size: 13, weight: 500, line: 18 },
    hover: { fill: page.mix(touch, 7).at(80) },
    press: { fill: page.mix(touch, 13).at(80) },
    on: { fill: page.mix(lit, 22).at(80), ink: sky.mix(ink, 30) },
  },
  over: {
    ...{ pad: 24, gap: 16, round: 12, line: 1, fill: pane, edge: line.mix(pane, 27) },
    shadow: { far: 12, soft: 36, strong: 0.2 },
  },
  boxes: {
    "Your chats.Sidebar": { pad: [16, 12], gap: 12, fill: side },
    "Your chats.Brand": { pad: [0, 8] },
    "Your chats.Places": { gap: 2 },
    Recent: { pad: [12, 12], ink: soft, words: { size: 13, weight: 600, line: 18 } },
    "Sidebar.User": {
      ...{ pad: [6, 8], gap: 12, round: 8, fill: NONE, line: 0, shadow: "none" },
      ...{ hover: { fill: touch.at(7) }, press: { fill: touch.at(13) } },
    },
    "Sidebar.Face": { wide: 36, high: 36, round: 18 },
    Who: { gap: 0 },
    "My name": { words: { weight: 600, line: 20 } },
    "My email": { ink: soft, words: { size: 13, line: 18 } },
    "User menu": { pad: 6, gap: 2, round: 10 },
    "Sign Out": plain,
    "Your chats.Bar": { pad: [0, 16], shadow: below },
    "Your chats.Page name": { pad: [0, 8], words: { weight: 600 } },
    "Your chats phone.Bar": { pad: [0, 12], shadow: below },
    "Your chats phone.Page name": { words: { weight: 600 } },
    "Your chats.Main": { pad: [32, 20], gap: 20 },
    Heading: { words: { size: 28, weight: 600, line: 36, track: -0.3 } },
    "New Chat": main,
    Create: main,
    List: { gap: 8 },
    Chat: {
      ...{ pad: [14, 16], gap: 2, round: 10, line: 1, fill: pane, shadow: quiet },
      edge: line.mix(page, 35),
      hover: { edge: lit, shadow: { far: 3, soft: 10, strong: 0.12 } },
      press: { fill: page.mix(sky, 3), shadow: "none" },
    },
    "Chat title": { words: { weight: 600 } },
    About: { ink: soft, words: { size: 13, line: 18 } },
    Toast: { pad: 8, round: 12 },
    "What happened": { pad: [11, 12] },
  },
});
