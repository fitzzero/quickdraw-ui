// What a press would do with a tool that makes something. The page opens a gap for it before anybody has pressed, or shows
// its outline there.
import { type Pull, type Reading, steady } from "#board/reading";
import type { Point } from "#board/rect";
import { pullAround } from "#board/pressed";
import type { Act, Follow, Ghost, Over } from "#web/board/act";
import type { Making } from "#web/board/draw-box";
import { Finder } from "#web/board/finder";
import { saysSame, type Sheet } from "#web/board/sheets";
import { BoxSnapping, type Reach } from "#web/board/snap-box";
import type { Surface } from "#web/board/surface";

/** So many milliseconds of a picture may go by with looking for a place. */
const LONG = 3.5;

export class PutThing implements Act {
  readonly cursor = "crosshair";
  ghosts: readonly Ghost[] = [];
  readonly page: string;
  private readonly surface: Surface;
  private readonly sheet: Sheet;
  private readonly slack: number;
  private readonly making: Making;
  private readonly finder: Finder;
  private readonly snapping: BoxSnapping;
  private at: Point | undefined;
  private searched: Point | undefined;
  private reading: Reading | undefined;

  constructor(surface: Surface, sheet: Sheet, reach: Reach, making: Making) {
    [this.surface, this.sheet, this.page, this.making] = [surface, sheet, sheet.name, making];
    this.slack = reach.slack / surface.view.zoom;
    this.finder = new Finder(sheet.laid, making.thing);
    this.snapping = new BoxSnapping(surface, reach, []);
  }
  /** Whether it's still about this page, as it is now. */
  isOn(sheet: Sheet | undefined): boolean {
    return sheet?.name === this.page && saysSame(sheet.box, this.sheet.box);
  }
  get isBusy(): boolean {
    return this.searched !== this.at || this.finder.isBusy || this.snapping.isStale;
  }
  /** Here it's a point of the board, as for every other hand. */
  move([x, y]: Point): void {
    const isOther = this.snapping.isStale;
    this.snapping.listen();
    const [left, top] = this.sheet.at;
    const at: Point = [x - left, y - top];
    const next = this.at ? steady(this.at, at, this.slack / 2) : at;
    if (next[0] !== this.at?.[0] || next[1] !== this.at[1]) {
      this.at = next;
    }
    if (isOther || this.isBusy) {
      this.look(performance.now() + LONG);
    }
  }
  private look(until: number): void {
    const { finder, at = [0, 0], sheet, slack, making, page, snapping } = this;
    if (!finder.isBusy) {
      this.searched = this.at;
    }
    const pull: Pull = pullAround(sheet.laid, at, making.thing, slack);
    const landing = finder.find({ pull, at }, until);
    if (landing) {
      const found = landing === "none" ? undefined : landing;
      const reading = snapping.fit(found, finder.pulled, sheet.at);
      this.reading = reading;
      this.ghosts = reading ? [{ page, laid: reading.after, box: reading.box }] : [];
    }
  }
  follow(_to: Follow): void {
    // Whatever somebody else has drawn, the next move of the mouse looks for a place on the page as it is then.
  }
  /** Somebody has pressed right there. */
  end(): void {
    while (this.at && this.isBusy) {
      this.look(Number.POSITIVE_INFINITY);
    }
    const { reading, surface, making } = this;
    if (reading && surface.make(reading.changes)) {
      const box = surface.copy.whereIs(reading.box);
      surface.pick(box);
      making.onMade?.(box);
    }
  }
  /** The page itself shows where it goes. */
  show(over: Over): void {
    this.snapping.show(over);
  }
}
