// A hand takes a look of a part, which stands beside it, into a page. There, the part is always in that state from then on. The
// look itself stays where it is.
import { forAll, handWith } from "#board/bring";
import type { Point } from "#board/rect";
import type { Act, Follow, Ghost } from "#web/board/act";
import { fills, FINGER, type Reach } from "#web/board/aim";
import { type From, Hanging } from "#web/board/hanging";
import type { Picture } from "#web/board/picture";
import type { Press } from "#web/board/press";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

class Bring extends Hanging {
  /** It's a new one, so nobody has to wait for anything meanwhile. */
  protected readonly box = undefined;
  private part: string;
  private readonly look: Picture["look"];

  constructor(surface: Surface, picture: Picture, from: Point, reach: Reach) {
    super(surface, inFront(picture, from), from, reach);
    [this.part, this.look] = [picture.name, picture.look];
  }
  protected over({ laid }: Sheet): Pick<From, "laid" | "path"> {
    const { tree, path } = handWith(laid.tree, this.part, this.look);
    return { laid: { ...laid, tree }, path };
  }
  protected beside(): readonly Ghost[] {
    return [];
  }
  follow(to: Follow): void {
    this.part = to(this.part);
  }
  end(): void {
    const { surface, reading, part, look } = this;
    if (!surface.has(part)) {
      surface.lose(part);
    } else if (reading) {
      const held = handWith(surface.copy.shown, part, look);
      if (surface.make(forAll(held, reading.changes))) {
        surface.pick(surface.copy.whereIs(reading.box));
      }
    }
  }
}
/** In the hand it's as large as the part itself, and the hand has it at the same spot as in the small one. */
function inFront({ laid, name, look, at, size, picture: { scale } }: Picture, [x, y]: Point): From {
  const { tree, path } = handWith(laid.tree, name, look);
  const [left, top] = [(x - at[0]) / scale, (y - at[1]) / scale];
  return { laid: { ...laid, tree }, path, at: [x - left, y - top], size: { x: 0, y: 0, ...size } };
}
/** Nothing comes back when the hand isn't on one, or when nobody can draw here. */
export function bring({ look, target, at, reach }: Press, surface: Surface): Act | undefined {
  const { rect } = look ?? {};
  if (!look || !rect || target || !surface.canDraw || surface.camera) {
    return undefined;
  }
  // For a finger, one that is small or fills the window is as good as free ground. It has to push the board somewhere.
  const isSmall = rect.wide * surface.view.zoom < reach.least.wide * 2;
  const isGround = reach === FINGER && (isSmall || fills(surface, rect));
  return isGround ? undefined : new Bring(surface, look, surface.pointAt(at), reach);
}
