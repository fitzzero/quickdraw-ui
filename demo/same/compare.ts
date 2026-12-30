// Lays a page out twice, once by the browser and once by our own layout, and compares every box. It also
// asks a board where the lines of all words end, because a board has no HTML that it could ask.
import type { Tree } from "#bones/tree";
import { layOut, type Ruler } from "#engine/layout";
import { prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { newRuler } from "#web/ruler";
import { Twin } from "#web/twin";
import { boxesOf, type Difference } from "./boxes";
import { sheetOf } from "./sheet";
import { newBoard, type Text, textsOf } from "./texts";
import { BARE, resize, written } from "./written";

export type { Difference, Place } from "./boxes";
export { placeOf } from "./boxes";
export type { Text } from "./texts";

export interface Compared {
  readonly boxes: number;
  /** The box that is the furthest off. */
  readonly worst: Difference | undefined;
  readonly differences: readonly Difference[];
  readonly texts: readonly Text[];
}
/**
 * Both count in 64ths of a pixel, so they agree to the hundredth. But on a screen with 2.6 pixels for
 * each of the page, a browser rounds every line of a text, and that adds up in a long one.
 */
const CLOSE = 0.5;

export class Comparison {
  private readonly root = document.createElement("div");
  private readonly sheet = document.createElement("style");
  private readonly board = newBoard();
  private readonly skin: Skin;
  /** It needs a place on a page, or the browser wouldn't lay anything out. */
  constructor(place: HTMLElement, skin: Skin) {
    this.skin = skin;
    // Whatever a look has turned lies flat. At an angle, one sees another size than the one that a box has.
    this.root.className = "qd flat";
    place.append(this.sheet, this.root);
  }
  /** A page in a window of this size, as a browser shows it. */
  open(tree: Tree, screen: string, values: unknown, wide: number, high: number): Twin {
    const { root, sheet, skin } = this;
    const page = prepare(tree, screen, skin);
    sheet.textContent = sheetOf(page) + BARE;
    resize(root, wide, high);
    root.replaceChildren();
    return new Twin(root, page, values);
  }
  of(tree: Tree, screen: string, values: unknown, wide: number, high: number): Compared {
    const twin = this.open(tree, screen, values, wide, high);
    const ruler = newRuler(twin);
    layOut(twin.part, ruler, { wide, high });
    const texts = [...textsOf(twin, [ruler, this.board], twin.part)];
    const all = [...boxesOf(twin, twin.part)];
    if (writeIn(twin)) {
      // It's the same ruler, so whatever it still knows from before has to be true.
      layOut(twin.part, ruler, { wide, high });
      all.push(...boxesOf(twin, twin.part));
    }
    if (twin.root.querySelector("[role=table]")) {
      // Without a browser, as on a board, the engine finds out by itself how wide each column has to be.
      layOut(twin.part, alone(ruler), { wide, high });
      all.push(...boxesOf(twin, twin.part));
      all.push(...written(this.root, this.skin, { tree, screen, values }, [wide, high]));
    }
    return { ...summed(all), texts };
  }
}
/** The same ruler, but nobody has measured any columns for it. So the engine finds out by itself how wide they are. */
export const alone = ({ columns: _columns, known: _known, ...ruler }: Ruler): Ruler => ruler;
/** Somebody writes two lines more into each field that grows. Says whether any of them is higher by that. */
function writeIn(twin: Twin): boolean {
  const { root, fields } = twin;
  for (const field of root.querySelectorAll("textarea")) {
    const spot = twin.boxAt(field.parentElement);
    if (spot && fields.grows(spot)) {
      field.value += "\nand\nmore";
      fields.note(spot);
    }
  }
  return fields.hasGrown();
}
export function summed(all: readonly Difference[]): Omit<Compared, "texts"> {
  const worst = all.reduce<Difference | undefined>(
    (sofar, one) => (sofar && sofar.by >= one.by ? sofar : one),
    undefined,
  );
  return { boxes: all.length, worst, differences: all.filter(({ by }) => by > CLOSE) };
}
