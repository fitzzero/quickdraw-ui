// A box that hangs on a hand. The page below shows already where it would land. Where the box comes from, and what is to be done
// in the end, only those know who carry it: `Carry` and `Bring`.
import { type Laid, numberOf, rectOf } from "#board/lay";
import { type Carry, type Reading, steady } from "#board/reading";
import type { Point, Rect } from "#board/rect";
import { type Act, draftOf, type Ghost, type Over, type Tells } from "#web/board/act";
import { inHand } from "#web/board/in-hand";
import type { Sheet } from "#web/board/sheets";
import { BoxSnapping, type Reach } from "#web/board/snap-box";
import type { Surface } from "#web/board/surface";

export type { Laid, Reading };
/** Where a hand is on a page, and what hangs on it. Which box that is, only those know who carry it. */
export type Hung = Omit<Carry, "box">;

/** So near beside a page, a box still goes into it, in pixels of the window. */
const NEAR = 34;

/** A box on a page, and where that lies on the board. */
export interface From extends Pick<Sheet, "laid" | "at"> {
  readonly path: string;
  /** Where the box is on that page, and how large, when that isn't what one sees there. */
  readonly size?: Rect;
  /** Where the box stands already. It clicks into nothing there. */
  readonly spots?: readonly string[];
}
export abstract class Hanging implements Act {
  readonly cursor = "grabbing";
  ghosts: readonly Ghost[] = [];
  readonly held: Sheet | undefined;
  protected readonly surface: Surface;
  protected reading: Reading | undefined;
  protected at: Point;
  /** The same, but it doesn't tremble along. That decides where the box lands. */
  private calm: Point;
  private readonly snapping: BoxSnapping;
  /** Where the hand has taken it, and how big it was there. */
  private readonly grip: Point;
  private readonly size: Rect;
  private readonly slack: number;

  constructor(surface: Surface, from: From, hand: Point, reach: Reach) {
    const { laid, path, at, spots = [] } = from;
    this.surface = surface;
    this.slack = reach.slack / surface.view.zoom;
    this.size = from.size ?? rectOf(laid.part, numberOf(laid.page, path));
    this.grip = [hand[0] - at[0] - this.size.x, hand[1] - at[1] - this.size.y];
    [this.at, this.calm] = [hand, hand];
    this.snapping = new BoxSnapping(surface, reach, spots);
    this.held = inHand(laid, path, this.size);
    this.hang();
  }
  abstract end(): void;
  /** What it means to let go of it here, on this page. */
  protected abstract land(laid: Laid, hung: Hung): Reading | undefined;
  /** What else looks different then. */
  protected abstract beside(page: string, reading: Reading): readonly Ghost[];
  /** Others hear of this box, and nobody else can change it meanwhile. */
  protected abstract readonly box: string | undefined;

  /** Where it hangs, on the board. */
  private get rect(): Rect {
    return this.rectAt(this.at);
  }
  private rectAt([x, y]: Point): Rect {
    const { grip, size } = this;
    return { ...size, x: x - grip[0], y: y - grip[1] };
  }
  private hang(): void {
    const { held, rect } = this;
    if (held) {
      held.at = [rect.x, rect.y];
    }
  }
  move(at: Point): void {
    this.at = at;
    this.hang();
    this.calm = steady(this.calm, at, this.slack);
    const { surface, calm, snapping } = this;
    const { zoom } = surface.view;
    const page = surface.sheetAt(calm) ?? surface.sheetAt(calm, NEAR / zoom);
    this.reading = page && this.landing(page);
    const { reading } = this;
    snapping.land(reading);
    // Beside all pages it goes back to where it was.
    this.ghosts =
      reading && page
        ? [
            { page: page.name, laid: reading.after, box: reading.box },
            ...this.beside(page.name, reading),
          ]
        : [];
  }
  private landing({ laid, at: [x, y] }: Sheet): Reading | undefined {
    const { slack, calm } = this;
    const rect = this.rectAt(calm);
    const own = { ...rect, x: rect.x - x, y: rect.y - y };
    return this.land(laid, { at: [calm[0] - x, calm[1] - y], rect: own, slack });
  }
  get tells(): Tells {
    const { box, rect } = this;
    return { does: "carries", ...(box !== undefined && { box }), draft: draftOf(rect) };
  }
  show(over: Over): void {
    over.box(this.rect, { edge: over.tint.hand, out: 2 });
  }
}
