// What somebody is doing with a box right now. Meanwhile, nobody else can change it.
import { common, type Rect } from "#board/rect";
import type { Hand, Who } from "#board/wire";
import { isIn, nameIn } from "#bones/address";

/** Why nobody else can change this box: somebody types in it, or carries it away. */
export function whyHeld(
  { name }: Pick<Who, "name">,
  { box = "", does }: Pick<Hand, "box" | "does">,
  path: string,
): string | undefined {
  const isHeld = (does === "types" || does === "carries") && (isIn(box, path) || isIn(path, box));
  const action = does === "types" ? "is typing in" : "is carrying";
  return isHeld ? `${name} ${action} ${nameIn(box)} right now` : undefined;
}
/** Or somebody draws in it, and would lose what they draw. `rect` is where the box is. */
export function whyDrawnIn(
  { name }: Pick<Who, "name">,
  { draft }: Pick<Hand, "draft">,
  rect: Rect | undefined,
): string | undefined {
  const [x = 0, y = 0, wide = 0, high = 0] = draft ?? [];
  const isDrawnIn = draft && rect && common(rect, { x, y, wide, high }) > 0;
  return isDrawnIn ? `${name} is drawing there right now` : undefined;
}
