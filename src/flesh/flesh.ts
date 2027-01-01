// Who draws a look that goes beyond flat colors: the browser with a style sheet, and the engine with a shader. A skin brings it along.
import type { Flesh } from "#engine/flesh";
import { Way } from "#flesh/change";
import { CSS } from "#flesh/css";
import { Tailor } from "#flesh/dresser";
import { settle } from "#flesh/settle";
import { PROGRAM } from "#flesh/shader";

export const flesh: Flesh = {
  ...{ settle, program: PROGRAM, css: CSS },
  newDresser: (paper) => new Tailor(paper),
  newChange: (from, wave) => new Way(from, wave),
};
