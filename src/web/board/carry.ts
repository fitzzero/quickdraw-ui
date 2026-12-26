// A hand carries a box: in its page, or to another one. The box hangs on the hand, and the page below already
// shows where it lands.
import { drop } from "#board/drop";
import { layPage, numberOf, rectOf } from "#board/lay";
import type { Reading } from "#board/reading";
import type { Point, Rect } from "#board/rect";
import { type Act, draftOf, type Follow, type Ghost, type Tells } from "#web/board/act";
import type { Over } from "#web/board/over";
import { inHand, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** So near beside a page, a box still goes into it, in pixels of the window. */
const NEAR = 34;

export class Carry implements Act {
  readonly cursor = "grabbing";
  ghosts: readonly Ghost[] = [];
  readonly held: Sheet | undefined;
  private at: Point;
  private readonly surface: Surface;
  private path: string;
  private home: string;
  /** Where the hand has taken it, and how big it was there. */
  private readonly grip: Point;
  private readonly size: Rect;
  private readonly slack: number;
  private reading: Reading | undefined;

  constructor(surface: Surface, sheet: Sheet, path: string, from: Point, slack: number) {
    [this.surface, this.path, this.home] = [surface, path, sheet.name];
    this.slack = slack / surface.view.zoom;
    const { laid, at } = sheet;
    this.size = rectOf(laid.part, numberOf(laid.page, path));
    this.grip = [from[0] - at[0] - this.size.x, from[1] - at[1] - this.size.y];
    this.at = from;
    this.held = inHand(laid, path, this.size);
    this.hang();
  }
  /** Where it hangs, on the board. */
  private get rect(): Rect {
    const { at, grip, size } = this;
    return { ...size, x: at[0] - grip[0], y: at[1] - grip[1] };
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
    const { surface, home } = this;
    const { zoom } = surface.view;
    const over = surface.sheetAt(at) ?? surface.sheetAt(at, NEAR / zoom);
    this.reading = over && this.over(over);
    const { reading } = this;
    if (!reading || !over) {
      // Beside all pages it goes back to where it was.
      this.ghosts = [];
      return;
    }
    const ghost = { page: over.name, laid: reading.after, box: reading.box };
    const { means } = reading.after;
    const left =
      over.name === home ? [] : [{ page: home, laid: layPage(reading.after.tree, home, means) }];
    this.ghosts = [ghost, ...left];
  }
  private over({ laid, at: [x, y] }: Sheet): Reading | undefined {
    const { rect, path, slack, at } = this;
    const own = { ...rect, x: rect.x - x, y: rect.y - y };
    return drop(laid, { box: path, at: [at[0] - x, at[1] - y], rect: own, slack });
  }
  follow(to: Follow): void {
    [this.path, this.home] = [to(this.path), to(this.home)];
  }
  end(): void {
    const { surface, reading, path } = this;
    if (!surface.has(path)) {
      surface.lose(path);
    } else if (reading && reading.changes.length > 0 && surface.make(reading.changes)) {
      surface.pick(surface.copy.whereIs(reading.box));
    }
  }
  get tells(): Tells {
    return { does: "carries", box: this.path, draft: draftOf(this.rect) };
  }
  show(over: Over): void {
    over.box(this.rect, { edge: over.tint.hand, out: 2 });
  }
}
