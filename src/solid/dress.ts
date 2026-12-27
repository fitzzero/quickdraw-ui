// The same as `dress` in src/flesh, for a look in which things have a thickness.
import type { Drawing } from "#draw/check";
import type { Flesh } from "#engine/flesh";
import { dress as dressFlat } from "#flesh/dress";
import { PROGRAM } from "#solid/shader";
import { Carpenter } from "#solid/dresser";
import type { Skin, WholeLook } from "#skin/skin";

let solid: Flesh | undefined;
export function dress(drawing: Drawing, look: WholeLook): Skin {
  const skin = (dressFlat as (one: Drawing, other: WholeLook) => Skin)(drawing, look);
  const { flesh } = skin;
  solid ??= flesh && { ...flesh, program: PROGRAM, newDresser: (paper) => new Carpenter(paper) };
  return { ...skin, ...(solid && { flesh: solid }) };
}
