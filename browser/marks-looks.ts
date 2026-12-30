// Two looks for marks-app.ts. One says what words that stand out look like, for the whole page and for a single box in it. The other one
// says nothing about them.
import type { Drawing } from "@fitzzero/quickdraw-ui/draw";
import { asLook, dress, type WholeLook } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";

const start = asLook(withoutNames(inLight(bones)));
const MONO = '"DejaVu Sans Mono", ui-monospace, Menlo, monospace';
const loud: WholeLook = {
  ...start,
  name: "Loud",
  marks: {
    bold: { weight: 800, ink: 0x9a3412ff },
    code: { font: MONO, size: 13, fill: 0x2155c426, ink: 0x163a88ff, round: 5, pad: 4 },
  },
  kinds: {
    ...start.kinds,
    title: { words: { size: 28, weight: 800, line: 36, track: -0.3 } },
  },
  boxes: {
    // Its ground is dark, so nothing of the page can be read on it.
    Intro: {
      ...{ pad: [10, 12], round: 12, fill: 0x1b2f5cff, ink: 0xffffffff },
      marks: { bold: { ink: 0xffd9a0ff }, code: { fill: 0xffffff2e, ink: 0xffffffff } },
    },
  },
  dark: {
    paper: { ...start.paper, ink: 0xeceae3ff, shadow: 0x000000ff },
    behind: { fill: 0x121316ff },
    marks: { bold: { ink: 0xffb48aff }, code: { ink: 0xb4cbffff, fill: 0x5b8bf433 } },
    boxes: { Intro: { fill: 0x24262cff, marks: { bold: { ink: 0xffe0b0ff } } } },
  },
};
export const looksOf = (drawing: Drawing): Readonly<Record<"loud" | "calm", Skin>> => ({
  loud: dress(drawing, loud),
  calm: dress(drawing, { ...start, name: "Calm" }),
});
