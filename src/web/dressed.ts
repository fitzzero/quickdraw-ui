// What the engine needs to draw a page in the skin that it has on: somebody who knows how big words are, somebody who writes
// them, and whoever draws more than flat colors.
import type { Dresser, Spot } from "#engine/flesh";
import type { Part } from "#engine/given";
import { isSlider } from "#engine/page";
import type { Pen } from "#engine/part";
import { isSteep } from "#skin/skin";
import { isFlat } from "#web/angles";
import type { Gliding } from "#web/gliding";
import { newPen } from "#web/pen";
import type { Pictures } from "#web/pictures";
import { newRuler, type WebRuler } from "#web/ruler";
import type { Twin } from "#web/twin";

/** A point of the window. */
export type Point = readonly [x: number, y: number];
/** What a hand does right now. */
export interface Touched {
  /** The mouse is on these boxes, from the inside out. */
  readonly hovered: readonly Spot[];
  /** Somebody holds down this one. */
  readonly held: Spot | undefined;
  /** Where the mouse is. A finger is nowhere. */
  readonly mouse?: Point | undefined;
}
export interface Dressed {
  readonly ruler: WebRuler;
  readonly pen: Pen;
  readonly dresser: Dresser | undefined;
}
export function dressed(
  { twin, leaning }: Pick<Gliding, "twin" | "leaning">,
  pictures: Pictures,
  { hovered, held }: Touched,
): Dressed {
  const { skin } = twin.page;
  const ruler = newRuler(twin, (then) => leaning.flat(then));
  const dresser = skin.flesh?.newDresser(skin.paper);
  dresser?.touch(hovered, held);
  const isSketched: Pen["isSketched"] = (part, cell) =>
    twin.faces?.sketched?.isIn(part, cell) === true;
  const own = newPen(twin, ruler, pictures, skin);
  const write: Pen["write"] = (part, cell, ink, shapes) => {
    if (isSlider(cell)) {
      const range = twin.fields.elementAt(part, cell.at) as HTMLInputElement;
      twin.fields.sliders?.draw(range, [part, cell], shapes, dresser);
      return;
    }
    pictures.fine = finenessOf(twin, part, cell.at);
    own.write(part, cell, ink, shapes);
  };
  const name: Pen["name"] = (part, cell, shapes) => {
    pictures.fine = finenessOf(twin, part, cell.at);
    own.name(part, cell, shapes);
  };
  return { ruler, dresser, pen: { ...own, write, name, dresser, isSketched } };
}
/** So many times finer words are drawn that lie on something at an angle. The screen makes them smaller again. */
const FINE = 2;
/** The same for the words of a box, and 1 for those that stand upright. */
const finenessOf = (twin: Twin, part: Part, at: number): number =>
  !isFlat(twin) && liesTurned(twin, part, at) ? FINE : 1;
function liesTurned(twin: Twin, part: Part, at: number): boolean {
  const { cells } = part.list;
  for (let cell = cells[at]; cell; cell = cells[cell.up]) {
    if (isSteep(cell.look)) {
      return true;
    }
  }
  const home = twin.homeOf(part);
  return home !== undefined && liesTurned(twin, home.part, home.at);
}
