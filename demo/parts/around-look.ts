// What stands around a part is quiet, so that one looks at the part. It wears the ink of the bones, by day and by night.
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./around-drawing";

const NONE = 0;
/** Each color in there is one for the day and one for the night already. So this look needs no second part. */
const start = asLook(withoutNames(bones));
const { box, button } = start.kinds;
const [sheet = NONE, below = NONE] = start.paper.depths;
/** Whatever one can choose here looks alike. Only what somebody has chosen has a ground. */
const quiet = { pad: [6, 12], high: 44, round: 8, line: 0, fill: NONE, middle: false } as const;
const chosen = {
  hover: { fill: below },
  on: { fill: button?.press?.fill, edge: NONE, ink: start.paper.ink },
};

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
    link: { ...quiet, ...chosen },
    button: { ...quiet, words: { weight: 400 }, ...chosen },
  },
  boxes: {
    "List.Heading": { pad: [4, 12] },
    "List.Way": { middle: true },
    Code: { pad: [16, 20], gap: 20 },
    File: { pad: 0, gap: 8 },
    Copy: { wide: 88, middle: true, line: 1, fill: button?.fill, edge: button?.edge },
    // The room around the lines of a file.
    Lines: { pad: [14, 16], round: 8, line: 1, edge: box?.edge, fill: sheet },
    Line: { words: { line: 20 } },
  },
});
