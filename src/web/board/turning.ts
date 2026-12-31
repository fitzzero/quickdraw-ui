// From where one looks at the board right now, and the way to another view. What was in sight stays in sight there.
import type { Point } from "#board/rect";
import {
  type Camera,
  cameraFor,
  flatAt,
  FRONT,
  type High,
  isFace,
  isFront,
  isSameTurn,
  NEAREST,
  onTheWay,
  shareAfter,
  stepTo,
  through,
  type Turn,
  TURNS,
} from "#board/turn";
import type { Pane, View } from "#board/view";
import { Kept } from "#web/board/kept";
import type { Surface } from "#web/board/surface";

export type { Camera, High };
interface Way {
  readonly from: Turn;
  readonly to: Turn;
  passed: number;
}

interface Known {
  readonly turn: Turn;
  readonly pane: Pane;
  readonly camera: Camera;
}
export class Turning {
  at: Turn = FRONT;
  private way: Way | undefined;
  /** From where somebody has looked last when it wasn't the front. */
  private lastAside: Turn = TURNS[1] ?? FRONT;
  private known: Known | undefined;
  private readonly surface: Surface;
  private readonly kept: Kept;
  constructor(surface: Surface) {
    [this.surface, this.kept] = [surface, new Kept(surface)];
  }

  /** Where it's going to end. */
  get goal(): Turn {
    return this.way?.to ?? this.at;
  }
  /** Whether somebody looks from the side, or is about to. */
  get isAside(): boolean {
    return !isFront(this.goal);
  }
  /** Whether they look from one of the faces, and don't turn right now. */
  get isAtRest(): boolean {
    return this.way === undefined && isFace(this.at);
  }
  /** `isAtOnce` is for a hand that pulls it. */
  goTo(to: Turn, isAtOnce = false): void {
    const { tools } = this.surface;
    if (!isFront(to) && !tools.isLooking) {
      // Nobody makes anything from the side.
      tools.rest();
    }
    this.kept.begin(this.at);
    if (isAtOnce || isSameTurn(this.at, to)) {
      [this.at, this.way] = [to, undefined];
    } else {
      this.way = { from: this.at, to, passed: 0 };
    }
    this.lastAside = isAtOnce || isFront(to) || !isFace(to) ? this.lastAside : to;
    this.kept.turnTo(to, isAtOnce);
  }
  /** Whoever draws or types does that from the front. Says whether there is anything to do. */
  goToFront(): boolean {
    const { isAside } = this;
    if (isAside) {
      this.goTo(FRONT);
    }
    return isAside;
  }
  /** It's there at once, wherever it was going to. */
  arrive(): void {
    if (this.way) {
      this.goTo(this.way.to, true);
    }
  }
  /** To the side from which somebody has looked last, or back to the front. */
  turnOver(): void {
    this.goTo(isFront(this.goal) ? this.lastAside : FRONT);
  }
  /** So many milliseconds later. Says whether that takes another picture. */
  step(passed: number): boolean {
    const { way, at } = this;
    let share = 1;
    if (way) {
      way.passed += passed;
      share = shareAfter(way.passed);
      this.at = onTheWay(way.from, way.to, share);
      this.way = share < 1 ? way : undefined;
    }
    this.kept.step(this.at, share);
    // Right before the next picture, a mouse at rest finds out what is below it now that it's the front, or no longer.
    return this.way !== undefined || isFront(at) !== isFront(this.at);
  }

  // --- the view from there

  /** The view from here that shows the same as this one from the front. */
  viewFor(view: View): View {
    const isAside = !isFront(this.at) || !isFront(this.goal);
    return isAside ? this.kept.viewFor(view, this.goal) : view;
  }
  /** Whatever the editor does to the view. From the side, that's no move of one's own. */
  stay(then: () => void): void {
    if (this.way === undefined && isFront(this.at)) {
      then();
    } else {
      this.kept.stay(then);
    }
  }
  /** Whether the view is still where the last turn has brought it, and nobody has moved it since. */
  get isStill(): boolean {
    return this.kept.isStill;
  }
  /** The same, although the window can be another one by now. */
  get isUntouched(): boolean {
    return this.kept.isUntouched;
  }
  /** How much smaller everything is than from the front, only because more has to fit in from here. */
  get share(): number {
    return isFront(this.at) ? 1 : this.kept.share;
  }
  /** What it does to each point of this window. From the front, that's nothing. */
  cameraIn(pane: Pane): Camera | undefined {
    const { at, known } = this;
    if (isFront(at)) {
      return undefined;
    }
    if (known?.turn !== at || known.pane !== pane) {
      this.known = { turn: at, pane, camera: cameraFor(at, pane) };
    }
    return this.known?.camera;
  }
  /** Through which camera one sees something that is so high, and how high it is there in pixels of the window. */
  through(pane: Pane, view: View, high: High): ReturnType<typeof through<Camera | undefined>> {
    return through(this.cameraIn(pane), view, high);
  }
  /** Where one sees this point of the flat window, so high above the board. */
  seenIn(pane: Pane, at: Point, height: number, camera = this.cameraIn(pane)): Point {
    if (!camera) {
      return at;
    }
    // Whoever looks right along a box that stands turned is below what stands on it, and still has all of that in front of them.
    const isFlat = camera === this.cameraIn(pane);
    const up = isFlat ? liftedBy(camera, height) : height * camera.rise;
    const [across, along, away] = stepTo(camera, pane, inFront(camera, pane, at, up), up);
    const far = Math.max(NEAREST, 1 + away);
    return [pane.wide / 2 + across / far, pane.high / 2 + along / far];
  }
  /** The way back: what of a layer at this height is there, as if one looked from the front. */
  flatIn(pane: Pane, at: Point, height: number, camera = this.cameraIn(pane)): Point {
    return camera ? flatAt(camera, pane, at, liftedBy(camera, height)) : at;
  }
}
/** Whatever has gone past the eye is right below it for whoever asks where that is. */
const liftedBy = (camera: Camera, height: number): number =>
  Math.min(height * camera.rise, camera.most);
/**
 * A board like a table goes on behind whoever looks at it. What is there is seen as far out as anything, on the side to which
 * one would turn for it.
 */
function inFront(
  { right, down, up, from }: Camera,
  { wide, high }: Pane,
  at: Point,
  height: number,
): Point {
  const [x, y] = [at[0] - wide / 2, at[1] - high / 2];
  const [middle, more] = [1 + from[2] + up[2] * height, right[2] * x + down[2] * y];
  if (middle + more >= NEAREST || middle <= NEAREST) {
    return at;
  }
  const share = (NEAREST - middle) / more;
  return [wide / 2 + x * share, high / 2 + y * share];
}
