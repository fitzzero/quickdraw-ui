// A hand carries a whole page by its name. That says nothing in the drawing, only where the page lies. It clicks into the
// lines of the pages around it.
import type { Point, Rect } from "#board/rect";
import { type Act, draftOf, type Follow, type Over, type Tells } from "#web/board/act";
import { rectOn, type Sheet } from "#web/board/sheets";
import { PageSnapping, type Reach } from "#web/board/snap-page";
import type { Surface } from "#web/board/surface";

export class PlacePage implements Act {
  readonly cursor = "grabbing";
  readonly ghosts = [];
  private readonly surface: Surface;
  private readonly snapping: PageSnapping;
  private name: string;
  /** Somebody else has taken it away. A new one that is called the same isn't in this hand. */
  private isLost = false;
  private readonly grip: Point;
  /** Where it goes when the hand lets go: to the nearest place where it lies on nothing else. */
  private free: Rect | undefined;

  constructor(surface: Surface, sheet: Sheet, from: Point, reach?: Reach) {
    const { name, at } = sheet;
    [this.surface, this.name, this.snapping] = [surface, name, new PageSnapping(surface, reach)];
    this.grip = [from[0] - at[0], from[1] - at[1]];
    // Whatever it's in line with already is nothing new.
    this.snapping.put(rectOn(sheet), "moved", new Set([name]));
  }
  get isBusy(): boolean {
    return this.snapping.isStale;
  }
  move([x, y]: Point): void {
    const { surface, snapping, grip, name } = this;
    snapping.listen();
    // Somebody else may have drawn in it meanwhile, and then it's another object.
    const sheet = this.isLost ? undefined : surface.sheetNamed(name);
    this.free = undefined;
    if (sheet) {
      const raw = { ...rectOn(sheet), x: x - grip[0], y: y - grip[1] };
      const { rect, isThere } = snapping.put(raw, "moved", new Set([name]));
      this.free = rect;
      const { x: left, y: top } = isThere ? rect : raw;
      sheet.at = [left, top];
    }
  }
  follow(to: Follow): void {
    this.name = to(this.name);
    this.isLost ||= !this.surface.has(this.name);
  }
  end(): void {
    const { free, name, surface } = this;
    if (this.isLost) {
      surface.lose(name);
    } else if (free) {
      surface.make([], { places: { [name]: [free.x, free.y] } });
    }
  }
  get hints(): PageSnapping["hints"] {
    return this.snapping.hints;
  }
  get tells(): Tells {
    const { name, surface, free, snapping } = this;
    const [x, y] = surface.sheetNamed(name)?.at ?? [0, 0];
    return {
      ...{ does: "carries", box: name, lines: snapping.lines },
      ...(free && { draft: draftOf({ ...free, x, y }) }),
    };
  }
  show(over: Over): void {
    const { free, snapping } = this;
    if (free) {
      over.box(free, { edge: over.tint.hand, line: 1, round: 8 * over.view.zoom });
    }
    snapping.show(over);
  }
}
