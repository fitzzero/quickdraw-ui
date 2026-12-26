// A hand carries a whole page by its name. That says nothing in the drawing, only where the page lies.
import type { Point, Rect } from "#board/rect";
import { type Act, draftOf, type Follow, type Tells } from "#web/board/act";
import type { Over } from "#web/board/over";
import { rectOn, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

export class PlacePage implements Act {
  readonly cursor = "grabbing";
  readonly ghosts = [];
  private readonly surface: Surface;
  private name: string;
  private readonly grip: Point;
  /** Where it goes when the hand lets go: to the nearest place where it lies on nothing else. */
  private free: Rect | undefined;

  constructor(surface: Surface, { name, at }: Sheet, from: Point) {
    [this.surface, this.name] = [surface, name];
    this.grip = [from[0] - at[0], from[1] - at[1]];
  }
  move([x, y]: Point): void {
    const { surface, grip, name } = this;
    // Somebody else may have drawn in it meanwhile, and then it's another object.
    const sheet = surface.sheetNamed(name);
    if (sheet) {
      sheet.at = [x - grip[0], y - grip[1]];
      const rect = { ...rectOn(sheet), x: sheet.at[0], y: sheet.at[1] };
      this.free = surface.freePlace(rect, name);
    }
  }
  follow(to: Follow): void {
    this.name = to(this.name);
  }
  end(): void {
    const { free, name, surface } = this;
    if (!surface.has(name)) {
      surface.lose(name);
    } else if (free) {
      surface.make([], { places: { [name]: [Math.round(free.x), Math.round(free.y)] } });
    }
  }
  get tells(): Tells {
    const { name, surface, free } = this;
    const sheet = surface.sheetNamed(name);
    const [x, y] = sheet?.at ?? [0, 0];
    return { does: "carries", box: name, ...(free && { draft: draftOf({ ...free, x, y }) }) };
  }
  show(over: Over): void {
    const { free } = this;
    if (free) {
      over.box(free, { edge: over.tint.hand, line: 1, round: 8 * over.view.zoom });
    }
  }
}
