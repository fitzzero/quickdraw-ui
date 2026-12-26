// The edges of what is selected that a hand can pull. The board asks for them with each picture and each move
// of the mouse, but they only change with the drawing.
import type { Laid } from "#board/lay";
import { type Grip, gripsOf } from "#board/resize";
import type { Surface } from "#web/board/surface";

export type { Grip };
const known = new WeakMap<Laid, Map<string, readonly Grip[]>>();

export function gripsFor(surface: Surface): readonly Grip[] {
  const { picked } = surface;
  const laid = surface.sheetNamed(picked?.split(".")[0])?.laid;
  if (picked === undefined || !laid) {
    return [];
  }
  const boxes = known.get(laid) ?? new Map<string, readonly Grip[]>();
  known.set(laid, boxes);
  const grips = boxes.get(picked) ?? gripsOf(laid, picked);
  boxes.set(picked, grips);
  return grips;
}
