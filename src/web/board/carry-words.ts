// A hand carries a sentence to another place on the board. No sentence ends up below a page.
import type { Point } from "#board/rect";
import { type Act, draftOf, type Tells } from "#web/board/act";
import { freeSpot } from "#web/board/lying";
import type { Over } from "#web/board/over";
import type { Sentence } from "#web/board/sentences";
import type { Surface } from "#web/board/surface";

export class CarryWords implements Act {
  readonly cursor = "grabbing";
  readonly ghosts = [];
  private readonly surface: Surface;
  private carried: Sentence;
  private readonly grip: Point;
  /** Where it goes when the hand lets go. */
  private spot: Point;

  constructor(surface: Surface, words: Sentence, from: Point) {
    const { x, y } = words.rect;
    [this.surface, this.carried, this.spot] = [surface, words, [x, y]];
    this.grip = [from[0] - x, from[1] - y];
    surface.note(words.id);
  }
  get words(): readonly [Sentence] {
    return [this.carried];
  }
  move([x, y]: Point): void {
    const { carried, grip, surface } = this;
    const rect = { ...carried.rect, x: x - grip[0], y: y - grip[1] };
    this.carried = { ...carried, rect };
    this.spot = freeSpot(surface, rect);
  }
  end(): void {
    const { surface, carried, spot } = this;
    const note = surface.copy.notes.get(carried.id);
    if (note) {
      surface.make([], { notes: [{ ...note, at: spot }] });
    }
  }
  get tells(): Tells {
    return { does: "carries", draft: draftOf(this.carried.rect) };
  }
  show(over: Over): void {
    const { rect } = this.carried;
    const [x, y] = this.spot;
    if (Math.hypot(x - rect.x, y - rect.y) > 1) {
      over.box({ ...rect, x, y }, { edge: over.tint.hand, line: 1, out: 6 });
    }
  }
}
