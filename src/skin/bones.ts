// The bones: the first skin, which shows a drawing as a drawing. Paper and thin edges. A box is
// darker the deeper it lies, violet can be pressed, and yellow lies over something.
import type { Color, Colors, Look, Off, Skin } from "#skin/skin";

const NONE: Color = 0;
/** What a finger can hit. */
const FINGER = 44;

/** Gray says that nobody can use it, whatever it is. */
const OFF: Off = { fill: 0xf4f5f9ff, edge: 0xb4bccfff, ink: 0x6d768fff };
const DARK_OFF: Off = { fill: 0x201d2bff, edge: 0x5a5273ff, ink: 0x9389adff };

const line = 1;
const round = 7;
const edge: Color = 0x8b9ac0ff;
const darkEdge: Color = 0x6d638fff;
/** A part of a back end. */
const part: Look = { pad: [6, 12], high: FINGER, middle: true, edge, line, round };
const darkPart: Colors = { edge: darkEdge };

export const bones: Skin = {
  name: "Bones",
  words: { font: "system-ui, sans-serif", size: 15, weight: 400, line: 22 },
  // No higher than this, or it covers the edge of what is inside of a row.
  names: { size: 11, line: 12 },
  paper: {
    ground: 0xffffffff,
    shade: 0x1b244038,
    ink: 0x1b2440ff,
    hint: 0x5f6a86ff,
    ring: 0x5b50d6ff,
    mark: 0x5b50d64d,
    names: 0x56638aff,
    depths: [0xffffffff, 0xf1f4fbff, 0xe5ebf7ff, 0xffffffff],
  },
  kinds: {
    screen: { pad: 12, gap: 10 },
    row: { pad: [6, 12], gap: 10, edge, line, round },
    column: { pad: [14, 12], gap: 10, edge, line, round },
    box: { wide: 36, high: 36, edge, line, round },
    title: { fill: NONE, words: { size: 18, weight: 700, line: 26 } },
    text: { fill: NONE },
    picture: { wide: 28, high: 28, edge, line, round, crossed: true },
    model: { wide: 120, high: 90, edge, line, round, crossed: true },
    button: {
      pad: [3, 12],
      high: FINGER,
      line,
      round,
      middle: true,
      words: { weight: 700 },
      fill: 0xeeedfbff,
      edge: 0x5b50d6ff,
      ink: 0x3d33b8ff,
      pressed: 0xd3cff5ff,
      off: OFF,
      on: { fill: 0x5b50d6ff, edge: 0x5b50d6ff, ink: 0xffffffff },
    },
    link: {
      ...{ pad: [3, 8], high: 28, round, fill: NONE, ink: 0x3d33b8ff },
      off: { ...OFF, fill: NONE },
      on: { fill: 0xd9d5f7ff, edge: NONE, ink: 0x2c2495ff },
    },
    // Below 16, an iPhone zooms in when somebody taps on it.
    field: {
      pad: [0, 12],
      wide: 120,
      high: FINGER,
      line,
      round,
      words: { size: 16 },
      fill: 0xffffffff,
      edge,
      off: OFF,
    },
    toggle: {
      pad: [3, 0],
      wide: 48,
      high: FINGER,
      line,
      round,
      fill: 0xffffffff,
      edge: 0x5b50d6ff,
      pressed: 0xd3cff5ff,
      off: OFF,
    },
    service: part,
    database: part,
    files: part,
    queue: part,
    job: part,
    external: part,
  },
  many: { pad: [6, 12], pressed: 0xcdd8f0ff },
  low: { pad: [2, 8], gap: 4 },
  inOver: { edge: 0xc98a00ff },
  over: { pad: [18, 14], gap: 12, line: 2, round, fill: 0xfff1cfff, edge: 0xc98a00ff },

  dark: {
    paper: {
      ground: 0x15141cff,
      shade: 0x07070b8c,
      ink: 0xe3def4ff,
      hint: 0x9a90b8ff,
      ring: 0xe4dcffff,
      mark: 0x9b87e666,
      names: 0xa89fc6ff,
      depths: [0x15141cff, 0x1b1926ff, 0x232031ff, 0x1b1926ff],
    },
    kinds: {
      row: { edge: darkEdge },
      column: { edge: darkEdge },
      box: { edge: darkEdge },
      picture: { edge: darkEdge },
      model: { edge: darkEdge },
      button: {
        fill: 0x3a3357ff,
        edge: 0xb7a5f2ff,
        ink: 0xf1edffff,
        pressed: 0x57498aff,
        off: DARK_OFF,
        on: { fill: 0xb7a5f2ff, edge: 0xb7a5f2ff, ink: 0x15141cff },
      },
      link: {
        ink: 0xc5b6ffff,
        off: { ...DARK_OFF, fill: NONE },
        on: { fill: 0x3a3357ff, edge: NONE, ink: 0xf1edffff },
      },
      field: { fill: 0x15141cff, edge: 0x8f82bdff, off: DARK_OFF },
      toggle: { fill: 0x15141cff, edge: 0xb7a5f2ff, pressed: 0x57498aff, off: DARK_OFF },
      service: darkPart,
      database: darkPart,
      files: darkPart,
      queue: darkPart,
      job: darkPart,
      external: darkPart,
    },
    many: { pressed: 0x3a3357ff },
    inOver: { edge: 0xe0a83aff },
    over: { fill: 0x322818ff, edge: 0xe0a83aff },
  },
};
