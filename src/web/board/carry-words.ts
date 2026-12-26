// A hand carries a sentence to another place on the board. No sentence ends up below a page.
import type { Point } from "#board/rect";
import { type Act, draftOf, type Tells } from "#web/board/act";
import type { Over } from "#web/board/over";
import type { Sentence } from "#web/board/sentences";
import type { Surface } from "#web/board/surface";

export class CarryWords implements Act {
  readonly cursor = "grabbing";
  readonly ghosts = [];
  words: Sentence;
  private readonly surface: Surface;
  private readonly grip: Point;
  /** Where it goes when the hand lets go. */
  private spot: Point;

  constructor(surface: Surface, words: Sentence, from: Point) {
    const { x, y } = words.rect;
    [this.surface, this.words, this.spot] = [surface, words, [x, y]];
    this.grip = [from[0] - x, from[1] - y];
    surface.note(words.id);
  }
  move([x, y]: Point): void {
    const { words, grip, surface } = this;
    const rect = { ...words.rect, x: x - grip[0], y: y - grip[1] };
    this.words = { ...words, rect };
    this.spot = surface.freeSpot(rect);
  }
  end(): void {
    const { surface, words, spot } = this;
    const note = surface.copy.notes.get(words.id);
    if (note) {
      surface.make([], { notes: [{ ...note, at: spot }] });
    }
  }
  get tells(): Tells {
    return { does: "carries", draft: draftOf(this.words.rect) };
  }
  show(over: Over): void {
    const { rect } = this.words;
    const [x, y] = this.spot;
    if (Math.hypot(x - rect.x, y - rect.y) > 1) {
      over.box({ ...rect, x, y }, { edge: over.tint.hand, line: 1, out: 6 });
    }
  }
}
