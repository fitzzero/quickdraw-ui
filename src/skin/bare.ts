// The bones before any ink: how large everything is, how much room there is in it, and how round its corners are.
// `inked` in ink.ts gives them their colors.
import type { Look, Skin } from "#skin/skin";

const NONE = 0;
/** What a finger can hit. */
const FINGER = 44;

const line = 1;
const round = 7;
/** A part of a back end. */
const part: Look = { pad: [6, 12], high: FINGER, middle: true, line, round };

export const bare: Omit<Skin, "paper" | "dark"> = {
  name: "Bones",
  words: { font: "system-ui, sans-serif", size: 15, weight: 400, line: 22 },
  // Half of its line is in the box. With a higher one, it touches what is inside of a row.
  names: { size: 10.5, line: 10 },
  kinds: {
    screen: { pad: 12, gap: 10 },
    row: { pad: [6, 12], gap: 10, line, round },
    column: { pad: [14, 12], gap: 10, line, round },
    box: { wide: 36, high: 36, line, round },
    title: { fill: NONE, words: { size: 18, weight: 700, line: 26 } },
    text: { fill: NONE },
    picture: { wide: 28, high: 28, line, round, crossed: true },
    model: { wide: 120, high: 90, line, round, crossed: true },
    button: { pad: [3, 12], high: FINGER, line, round, middle: true, words: { weight: 700 } },
    link: { pad: [3, 8], high: 28, line, round },
    // Below 16, an iPhone zooms in when somebody taps on it.
    field: { pad: [0, 12], wide: 120, high: FINGER, line, round, words: { size: 16 } },
    toggle: { pad: [3, 0], wide: 48, high: FINGER, line, round },
    tick: { pad: [3, 0], wide: 30, high: FINGER, line, round },
    slider: { pad: [3, 0], wide: 120, high: FINGER, line, round },
    service: part,
    database: part,
    files: part,
    queue: part,
    job: part,
    external: part,
  },
  many: { pad: [6, 12] },
  // It stands beside what it belongs to, and often there are several of them below each other.
  placed: { pad: [0, 4], high: 22, wide: 0, line: 0, words: { size: 13, weight: 400, line: 18 } },
  low: { pad: [7, 8], gap: 2 },
  over: { pad: [18, 14], gap: 12, line: 2, round },
};
