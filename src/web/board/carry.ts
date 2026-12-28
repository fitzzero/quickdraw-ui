// A hand carries a box: in its page, or to another one. The box hangs on the hand, and the page below already
// shows where it lands.
import { drop } from "#board/drop";
import { type Laid, layPage } from "#board/lay";
import type { Carry as Hung, Reading } from "#board/reading";
import type { Point } from "#board/rect";
import type { Follow, Ghost } from "#web/board/act";
import { Hanging } from "#web/board/hanging";
import type { Sheet } from "#web/board/sheets";
import { type Reach, spotOf } from "#web/board/snap-box";
import type { Surface } from "#web/board/surface";

export class Carry extends Hanging {
  protected box: string;
  private home: string;

  constructor(
    surface: Surface,
    { laid, at, name }: Sheet,
    path: string,
    from: Point,
    reach: Reach,
  ) {
    super(surface, { laid, at, path, spots: [spotOf(laid, path)] }, from, reach);
    [this.box, this.home] = [path, name];
  }
  protected land(laid: Laid, carry: Omit<Hung, "box">): Reading | undefined {
    return drop(laid, { ...carry, box: this.box });
  }
  /** The page that it came from is without it. */
  protected beside(page: string, { after: { tree, means } }: Reading): readonly Ghost[] {
    const { home } = this;
    return page === home ? [] : [{ page: home, laid: layPage(tree, home, means) }];
  }
  follow(to: Follow): void {
    [this.box, this.home] = [to(this.box), to(this.home)];
  }
  end(): void {
    const { surface, reading, box } = this;
    if (!surface.has(box)) {
      surface.lose(box);
    } else if (reading && reading.changes.length > 0 && surface.make(reading.changes)) {
      surface.pick(surface.copy.whereIs(reading.box));
    }
  }
}
