// Where code wants boxes of the page, while a browser draws it. The engine isn't there to work that out, so all of them are
// measured where they stand in their row, and then their elements go to their places. On paper they stay in the row: nobody knows
// how large a page is there before it's printed.
import type { Id } from "#engine/list";
import type { Part } from "#engine/given";
import type { Point } from "#engine/shape";
import type { Seat, Sketches } from "#engine/sketch";
import { css } from "#twin/color";
import { lying } from "#web/angles";
import { tell, toldOf } from "#web/seating";
import type { Twin } from "#web/twin";

/** A box that code gives a place, with who draws around it. */
interface Placed {
  readonly element: HTMLElement;
  readonly part: Part;
  readonly seat: Seat | null;
}
function placedIn(twin: Twin, part: Part, sketches: Sketches): readonly Placed[] {
  return part.list.cells
    .filter(({ box, at }) => box.placed && part.isThere[at])
    .flatMap(({ at, rows }): readonly Placed[] => {
      const seatOf = (id?: Id): Seat | null => sketches.seatOf(part, at, id);
      const list = twin.listAt(part, at);
      return rows
        ? twin.rowsAt(part, at).map((row) => {
            return { element: twin.elementAt(row, 0), part, seat: seatOf(list?.idOf(row)) };
          })
        : [{ element: twin.elementAt(part, at), part, seat: seatOf() }];
    });
}
/** What one of them gets: where it goes, how much one sees of it there, and its color. */
interface Wanted extends Pick<Seat, "much" | "ink"> {
  readonly element: HTMLElement;
  readonly says: string;
}
/** What each element was told, by which everybody knows that code has given it a place. */
export type Told = ReadonlyMap<HTMLElement, string>;

/** Brings all of these to their places, and back to their row whatever isn't one of them any more. */
export function placeAll(twin: Twin, sketches: Sketches, parts: Iterable<Part>, last: Told): Told {
  // All of them are asked for their places first, then measured, and only then moved. So the page is laid out once.
  const all = [...new Set(parts)].flatMap((part) => placedIn(twin, part, sketches));
  for (const element of new Set([...last.keys(), ...all.map((one) => one.element)])) {
    tell(element, "");
    [element.style.opacity, element.style.color] = ["", ""];
  }
  const cornerOf = (element: Element): DOMRect => element.getBoundingClientRect();
  const wantedBy = ({ element, part, seat }: Placed): Wanted => {
    if (!seat || seat.much === 0) {
      return { element, says: toldOf(undefined), much: 0, ink: undefined };
    }
    const [own, home] = [cornerOf(element), cornerOf(twin.elementAt(part, seat.by))];
    const { at, from, much, ink } = seat;
    const by: Point = [
      (home.x - own.x - from[0] * own.width) / twin.zoom + at[0],
      (home.y - own.y - from[1] * own.height) / twin.zoom + at[1],
    ];
    return { element, says: toldOf(by), much, ink };
  };
  const wanted = lying(twin, () => all.map(wantedBy));
  for (const { element, says, much, ink } of wanted) {
    tell(element, says);
    element.style.opacity = much > 0 && much < 1 ? String(Math.round(much * 100) / 100) : "";
    element.style.color = ink === undefined ? "" : css(ink);
  }
  return new Map(wanted.map(({ element, says }) => [element, says]));
}
/** The engine draws the page from here on, and says itself where they are. One sees them in its picture. */
export function letGo(last: Told): void {
  for (const { style } of last.keys()) {
    [style.opacity, style.color] = ["", ""];
  }
}
