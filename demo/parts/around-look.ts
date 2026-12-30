// What stands around a part is quiet, so that one looks at the part. It wears the ink of the bones, by day and by night.
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, ink, type Shades, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./around-drawing";

const NONE = 0;
const start = asLook(withoutNames(bones));
const { day, night } = ink("bone");
/** Whatever one can choose here looks alike. Only what somebody has chosen has a ground. */
const quiet = { pad: [6, 12], high: 44, round: 8, line: 0, fill: NONE, middle: false } as const;
const chosen = ({ press, depths, ink: words }: Shades) => ({
  hover: { fill: depths[2] ?? NONE },
  on: { fill: press.pressed, edge: NONE, ink: words },
});
/** The room around the lines of a file. */
const sheet = ({ line, depths }: Shades) => ({ edge: line, fill: depths[1] ?? NONE });

export default dress(Drawing, {
  ...start,
  name: "Around a part",
  paper: { ...start.paper, depths: [NONE] },
  marks: { code: { fill: NONE, size: 13, pad: 0 } },
  kinds: {
    ...start.kinds,
    screen: { pad: 12, gap: 12 },
    row: { gap: 4 },
    column: { gap: 0 },
    link: { ...quiet, ...chosen(day) },
    button: { ...quiet, words: { weight: 400 }, ...chosen(day) },
  },
  boxes: {
    "List.Heading": { pad: [4, 12] },
    "List.Way": { middle: true },
    Code: { pad: [16, 20], gap: 20 },
    File: { pad: 0, gap: 8 },
    Copy: { wide: 88, middle: true, line: 1, fill: day.press.fill, edge: day.press.edge },
    Lines: { pad: [14, 16], round: 8, line: 1, ...sheet(day) },
    Line: { words: { line: 20 } },
  },
  dark: {
    behind: { fill: night.depths[0] ?? NONE },
    paper: { ...start.paper, ...start.dark?.paper, depths: [NONE] },
    kinds: { ...start.dark?.kinds, link: chosen(night), button: chosen(night) },
    boxes: {
      Copy: { fill: night.press.fill, edge: night.press.edge },
      Lines: sheet(night),
    },
  },
});
