// What the lab itself looks like: quiet, so that one looks at the parts of the app. It wears the ink of the bones, by day and
// by night, as the device says.
import { asLook, dress } from "#flesh/index";
import { bone } from "#skin/ink";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { Lab } from "#web/lab/drawing";

const start = asLook(withoutNames(bones));
const NONE = 0;
const [day, night] = [bone.day, bone.night];
/** What somebody has chosen in a row of several. It stands out from the ground of that row. */
const chosen = (shades: typeof day) => ({
  on: { fill: shades.press.fill, edge: NONE, ink: shades.ink },
});
/** Where somebody is in the list. Its words keep their color, so its ground is only a little darker. */
const here = (shades: typeof day) => ({ on: { fill: shades.press.pressed, edge: NONE } });

/** A word that says what the things below it are about. */
const about = { words: { size: 12, weight: 500, line: 18 } } as const;
/** A button that is only a sign. */
const sign = { pad: 0, round: 8, fill: NONE, edge: NONE, line: 0 } as const;

const mouse = {
  ...start,
  name: "The lab",
  behind: { fill: day.depths[1] ?? NONE },
  paper: { ...start.paper, depths: [NONE] },
  kinds: {
    ...start.kinds,
    screen: { ...start.kinds.screen, pad: 0, gap: 0 },
    row: { pad: 0, gap: 8, line: 0 },
    column: { pad: 0, gap: 0, line: 0 },
    box: { line: 0 },
    title: { words: { size: 17, weight: 700, line: 24 } },
    link: { pad: [4, 10], round: 7, line: 0, ink: day.ink, off: { ink: day.names } },
    button: { ...start.kinds.button, pad: [5, 12], round: 8, words: { weight: 500 } },
    field: { ...start.kinds.field, pad: [5, 11], round: 8, edge: day.line },
  },
  many: { pad: 0 },
  over: { ...start.over, pad: 14, gap: 12, round: 12, line: 1, edge: day.line },
  boxes: {
    "Lab.Nav": { pad: [12, 10], gap: 8, fill: day.depths[0] ?? NONE },
    "Lab.Nav.Files": { gap: 0 },
    File: { pad: [6, 0], gap: 1 },
    Called: { ink: day.names, ...about, pad: [3, 10] },
    Piece: { pad: [5, 10], round: 7, ...here(day) },
    Count: { ink: day.names, words: { size: 13 } },
    "Lab.Main.Head": { pad: [0, 24], gap: 12 },
    "Lab.Main.Head.This look": { ink: day.names },
    "Lab phone.Head": { pad: [0, 6], gap: 4 },
    "Lab phone.Head.Open": sign,
    "Lab phone.Head.More": sign,
    "Lab phone.One look": { pad: [0, 14] },
    "Lab phone.One look.This look": { ink: day.names },
    "Lab.Main.Ways": { pad: [2, 24], gap: 16 },
    "Lab.Main.Ways.Way": { gap: 3 },
    About: { ink: day.names, ...about, pad: [0, 2] },
    "Lab.Main.Ways.Way.Choices": { pad: 2, gap: 0, round: 9, fill: day.board.fill },
    Choice: { pad: [3, 10], round: 7, words: { size: 14 }, ink: day.names, ...chosen(day) },
    "Lab.Its pages": { pad: 6, gap: 0 },
    "Lab.Its pages.Its page": { pad: [6, 10] },
    "Lab phone.Choices.Its page": { pad: [6, 10] },
    "Lab phone.Choices.Shown on": { ink: day.names, ...about, pad: [0, 2] },
  },
  dark: {
    ...start.dark,
    behind: { fill: night.depths[1] ?? NONE },
    paper: { ...(start.dark?.paper ?? start.paper), depths: [NONE] },
    boxes: {
      "Lab.Nav": { fill: night.depths[0] ?? NONE },
      Called: { ink: night.names },
      Piece: here(night),
      Count: { ink: night.names },
      "Lab.Main.Head.This look": { ink: night.names },
      "Lab phone.One look.This look": { ink: night.names },
      About: { ink: night.names },
      "Lab.Main.Ways.Way.Choices": { fill: night.board.fill },
      Choice: { ink: night.names, ...chosen(night) },
      "Lab phone.Choices.Shown on": { ink: night.names },
    },
  },
} as const;
const high = { pad: [6, 10], high: 44 } as const;
/** Whatever a finger hits is higher than for a mouse. */
const finger = {
  ...mouse,
  boxes: {
    ...mouse.boxes,
    Choice: { ...mouse.boxes.Choice, high: 40, middle: true },
    Piece: { ...mouse.boxes.Piece, pad: [11, 10] },
    "Lab phone.Choices.Its page": high,
    "Lab.Its pages.Its page": high,
  },
} as const;
export const look = dress(Lab, mouse);
export const lookForFinger = dress(Lab, finger);
