// What the engine needs to draw a page in the skin that it has on: somebody who knows how big words are, somebody who writes
// them, and whoever draws more than flat colors.
import type { Dresser, Spot } from "#engine/flesh";
import type { Pen } from "#engine/part";
import { finenessOf } from "#web/angles";
import type { Gliding } from "#web/gliding";
import { newPen } from "#web/pen";
import type { Pictures } from "#web/pictures";
import { newRuler, type WebRuler } from "#web/ruler";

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
    twin.faces?.sketched.isIn(part, cell) === true;
  const own = newPen(twin, ruler, pictures, skin);
  const write: Pen["write"] = (part, cell, ink, shapes) => {
    pictures.fine = finenessOf(twin, part, cell.at);
    own.write(part, cell, ink, shapes);
  };
  const name: Pen["name"] = (part, cell, shapes) => {
    pictures.fine = finenessOf(twin, part, cell.at);
    own.name(part, cell, shapes);
  };
  return { ruler, dresser, pen: { ...own, write, name, dresser, isSketched } };
}
