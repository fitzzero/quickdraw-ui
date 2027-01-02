// A hand takes a look of a part, which stands beside it, into a page. There, the part is always in that state from then on. The
// look itself stays where it is.
import { Bringing } from "#board/bring";
import { handWith, type Taken, takenFrom } from "#board/taken";
import type { Point, Rect } from "#board/rect";
import type { Act, Follow, Ghost } from "#web/board/act";
import { fills, FINGER, type Reach } from "#web/board/aim";
import { type From, Hanging, type Hung, type Laid, type Reading } from "#web/board/hanging";
import type { Picture } from "#web/board/picture";
import type { Press } from "#web/board/press";
import type { Surface } from "#web/board/surface";

/** So many milliseconds of a picture may go by with looking for a place. */
const LONG = 3.5;

/** What is known about the page below the hand. */
interface Known {
  readonly laid: Laid;
  readonly bringing: Bringing;
  /** Where it landed there. One goes on seeing that as long as the board looks for another place. */
  last?: Reading | undefined;
}
export class Bring extends Hanging {
  /** It's a new one, so nobody has to wait for anything meanwhile. */
  protected readonly box = undefined;
  private taken: Taken;
  private known: Known | undefined;
  isBusy = false;
  private isEnding = false;

  constructor(surface: Surface, picture: Picture, from: Point, reach: Reach) {
    // Right after a change, the picture can still show its part as it was, maybe by another name.
    const taken = takenFrom(picture.of.laid.tree, picture.name, picture.look);
    super(surface, inFront(picture, taken, from), from, reach);
    this.taken = taken;
  }
  move(at: Point): void {
    // Beside all pages, nobody looks for a place.
    this.isBusy = false;
    super.move(at);
  }
  protected land(laid: Laid, hung: Hung): Reading | undefined {
    const known = this.knownOf(laid);
    const until = this.isEnding ? Number.POSITIVE_INFINITY : performance.now() + LONG;
    const reading = known.bringing.at(hung, () => performance.now() > until);
    this.isBusy = reading === "later";
    if (reading !== "later") {
      known.last = reading;
    }
    return known.last;
  }
  /** Each change on that page begins all of it anew. */
  private knownOf(laid: Laid): Known {
    const { known, taken } = this;
    if (known?.laid === laid) {
      return known;
    }
    const isSame = known?.laid.page.screen === laid.page.screen;
    const last = isSame ? known?.last : undefined;
    return (this.known = { laid, bringing: new Bringing(laid, taken), last });
  }
  protected beside(): readonly Ghost[] {
    return [];
  }
  follow(to: Follow): void {
    const { part, as } = this.taken;
    this.taken = { part: to(part), as };
  }
  end(): void {
    if (this.isBusy) {
      this.isEnding = true;
      this.move(this.at);
    }
    const { surface, reading, taken } = this;
    if (!surface.has(taken.part)) {
      surface.lose(taken.part);
    } else if (reading && (reading.changes.length === 0 || surface.make(reading.changes))) {
      surface.pick(surface.copy.whereIs(reading.box));
    }
  }
}
/**
 * In the hand it's as large as the part itself, and the hand has it at the same spot as in the small one. What lies open on top in a
 * look, such as a menu, is closed there, because no page shows that.
 */
function inFront(
  { of, laid, at, size, picture: { scale } }: Picture,
  taken: Taken,
  [x, y]: Point,
): From {
  const { tree, path } = handWith(of.laid.tree, taken);
  const means = { ...laid.means, over: undefined };
  const [left, top] = [(x - at[0]) / scale, (y - at[1]) / scale];
  return {
    ...{ laid: { ...laid, tree, means }, path, at: [x - left, y - top] },
    size: { x: 0, y: 0, ...size },
  };
}
/** Whether a pull can take this one. One without room beside its part is only words, one that lies on top isn't put into a page, and from the side a pull turns the board. */
export const canBring = (
  { canDraw, camera }: Surface,
  look: Picture | undefined,
): look is Picture & { readonly rect: Rect } =>
  look?.rect !== undefined && look.box.over === undefined && canDraw && !camera;
/** Nothing comes back when the hand isn't on one. */
export function bring({ look, target, at, reach }: Press, surface: Surface): Act | undefined {
  if (target || !canBring(surface, look)) {
    return undefined;
  }
  // For a finger, one that is small or fills the window is as good as free ground. It has to push the board somewhere.
  const { rect } = look;
  const { zoom } = surface.view;
  const isSmall = rect.wide * zoom < reach.least.wide || rect.high * zoom < reach.least.high;
  const isGround = reach === FINGER && (isSmall || fills(surface, rect));
  return isGround ? undefined : new Bring(surface, look, surface.pointAt(at), reach);
}
