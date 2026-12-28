// One look of a part, as a picture beside it. Whoever draws the board takes it for one more page: a smaller one, without the
// names of boxes and the words for their states.
import { type Laid, rectOf } from "#board/lay";
import { isLikeThis, layLook } from "#board/library";
import type { Point, Rect } from "#board/rect";
import type { Size } from "#board/shelf";
import { type Drawn, newDrawn } from "#engine/part";
import type { Look } from "#lab/looks";
import { Glide } from "#web/board/glide";
import type { Sheet } from "#web/board/sheets";

/** In so many milliseconds, it does two thirds of its way into sight. */
const PACE = 70;

export class Picture implements Sheet {
  /** The part itself. */
  of: Sheet;
  look: Look;
  readonly drawn: Drawn = newDrawn();
  readonly picture = { scale: 1, much: 0 };
  readonly tops = [];
  readonly parts = [];
  glide: Glide;
  /** How large it is by itself. At first that's as large as the part. */
  size: Size;
  /** What it was laid out for. The part can say something else by now. */
  private from: Laid["part"] | undefined;
  /** How far away from the part it stands. Without room for it, nobody sees it. */
  private away: Pick<Rect, "x" | "y"> | undefined;
  /** When it was laid out the last time, compared to the others. */
  turn = 0;
  /** The part itself shows this one right now. */
  isShown = false;

  constructor(of: Sheet, look: Look) {
    [this.of, this.look, this.glide] = [of, look, new Glide(of.glide.goal)];
    this.size = rectOf(this.glide.part, 0);
  }
  get name(): string {
    return this.of.name;
  }
  get box(): Sheet["box"] {
    return this.of.box;
  }
  get laid(): Laid {
    return this.glide.goal;
  }
  /** It goes along with its part, also when that hangs on a hand. */
  get at(): Point {
    const [x, y] = this.of.at;
    return this.away ? [x + this.away.x, y + this.away.y] : [x, y];
  }
  get place(): Point {
    return this.at;
  }
  /** Where one sees it on the board, if anywhere. */
  get rect(): Rect | undefined {
    const { at, size, picture } = this;
    const [wide, high] = [size.wide * picture.scale, size.high * picture.scale];
    return this.away && { x: at[0], y: at[1], wide, high };
  }

  get isLaid(): boolean {
    return this.from !== undefined;
  }
  /** It still shows what the part was before. */
  get isOld(): boolean {
    return this.from !== this.of.glide.goal.part;
  }
  /**
   * Lays it out like the part, which can be one that a hand only thinks about. Nothing in a picture ever moves. Says whether
   * it's of another size now.
   */
  lay(turn: number): boolean {
    const { glide } = this.of;
    [this.from, this.turn] = [glide.goal.part, turn];
    this.glide = new Glide(layLook(glide.goal, this.look, (path) => glide.pathOf(path)));
    this.drawn.moves = -1;
    this.isShown = isLikeThis(glide.goal, this.laid);
    const { wide, high } = this.size;
    this.size = rectOf(this.glide.part, 0);
    return wide !== this.size.wide || high !== this.size.high;
  }
  /** Where it stands from now on. In another size, it comes into sight anew. */
  put(away: Picture["away"], scale: number): void {
    const { picture } = this;
    if (!away || !this.away || scale !== picture.scale) {
      picture.much = 0;
    }
    [this.away, picture.scale] = [away, scale];
  }
  /** It comes into sight. Says whether it's still on its way. */
  come(passed: number): boolean {
    const { picture } = this;
    const much = 1 - (1 - picture.much) * Math.exp(-passed / PACE);
    const isMore = picture.much < 1;
    picture.much = much > 0.98 ? 1 : much;
    return isMore;
  }
}
