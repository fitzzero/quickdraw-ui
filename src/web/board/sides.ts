// What stands at the right on the edge of a box, opposite to its name: the states that it can show, or the sign of a part
// that is used again.
import { type Lettering, patchOf, ROOM, signOf, statesOf, type Word } from "#board/labels";
import { cellAt, statesAt } from "#board/lay";
import { end } from "#board/rect";
import type { Part } from "#engine/given";
import type { Cell, Page } from "#engine/page";
import type { Rect, Shapes } from "#engine/shape";
import type { Color, Skin } from "#skin/skin";
import { faded, mixed } from "#web/board/tint";
import type { Letters } from "#web/letters/letters";

/** What it takes to draw it. */
interface Pens {
  readonly lettering: Lettering;
  readonly store: Pick<Letters, "put">;
  readonly skin: Skin;
}
/** Whether there is anything of that at this box, also when it shows no name. */
export const hasSides = (part: Part, { at, box }: Cell): boolean =>
  box.same !== undefined || statesAt(part, at) !== undefined;

export function putSides(part: Part, cell: Cell, shapes: Shapes, pens: Pens): void {
  const { lettering, skin } = pens;
  const [sign, words] = [signOf(part, cell, lettering), statesOf(part, cell, lettering)];
  const [first, last] = [words[0]?.rect, words.at(-1)?.rect];
  const all = sign ?? (first && last && { ...first, wide: end(last, 0) - first.x });
  if (!all) {
    return;
  }
  // The line of the box ends beside it, and as far from the patch behind a word as from a name.
  const { place } = cell;
  const [fill, room] = [fillBehind(part, cell), sign ? ROOM : ROOM * 2];
  shapes.box({ ...all, x: all.x - room, wide: all.wide + room * 2 }, { place, fill, round: 3 });
  if (sign) {
    putSign(sign, { place, fill, edge: skin.paper.names }, shapes);
  } else {
    putWords(words, place, shapes, pens);
  }
}
/** The sign once more, for the one that is below the mouse. */
export function putLitSign(part: Part, cell: Cell, shapes: Shapes, pens: Pens): void {
  const sign = signOf(part, cell, pens.lettering);
  if (sign) {
    const { place } = cell;
    putSign(sign, { place, fill: fillBehind(part, cell), edge: pens.skin.paper.ink }, shapes);
  }
}
/** Two small pages. The one behind says that it's somewhere else as well. */
function putSign(
  { x, y, high }: Rect,
  look: { readonly place: number; readonly fill: Color; readonly edge: Color },
  shapes: Shapes,
): void {
  const size = high - STEP;
  for (const by of [STEP, 0]) {
    const page = { x: x + by, y: y + STEP - by, wide: size, high: size };
    shapes.box(page, { ...look, line: 1, round: 2 });
  }
}
/** So far one of the two lies beside the other. */
const STEP = 3;
function putWords(
  all: readonly Word[],
  place: number,
  shapes: Shapes,
  { lettering, store, skin }: Pens,
): void {
  const { ink, names, ground, ring, board } = skin.paper;
  const { letters } = lettering;
  const canPress = all.some(({ turn }) => turn);
  for (const { words, rect, isOn } of all) {
    if (isOn && canPress) {
      shapes.box(patchOf(rect), { place, fill: board?.hand ?? ring, round: ROUND });
    }
    const color = canPress ? (isOn ? ground : names) : paler(isOn ? ink : names);
    store.put({ words, letters, ink: color }, { x: rect.x, y: rect.y, place }, shapes);
  }
}
/** The corners of whatever is filled behind such a word. */
const ROUND = 3;
/** A word that looks different for a moment: the one below the mouse, or one for something new. */
export interface Light {
  /** A state, and whether that's what a press shows, or only what somebody has drawn in. */
  readonly to: string | undefined;
  readonly isPress: boolean;
  /** Of one's own hand, or of whoever has drawn there. */
  readonly color: Color;
  /** For words on that color. */
  readonly raised: Color;
  /** How much one sees of it, from 0 to 1. Below the mouse, that's all of it. */
  readonly share: number;
}
/** How such a word looks. Below the mouse, its patch covers the word that stands there already. */
export function lookOf(
  { isPress, color, raised, share }: Light,
  isOn: boolean,
  behind: Color,
): { readonly fill: Color; readonly ink: Color } {
  if (!isPress) {
    return { fill: faded(color, share), ink: faded(raised, share) };
  }
  return isOn
    ? { fill: mixed(color, raised, 0.25), ink: raised }
    : { fill: mixed(behind, color, 0.14), ink: color };
}
/** Where there is no room for all words, it's the one for how many there are. */
export function litAmong(all: readonly Word[], { to, isPress }: Light): readonly Word[] {
  return isPress
    ? all.filter(({ turn }) => turn && turn.to === to)
    : [all.find(({ words }) => words === to) ?? all.at(-1)].flatMap((one) => one ?? []);
}
export function putLight(part: Part, cell: Cell, shapes: Shapes, light: Light, pens: Pens): void {
  const { place } = cell;
  const { letters } = pens.lettering;
  for (const { words, rect, isOn } of litAmong(statesOf(part, cell, pens.lettering), light)) {
    const { fill, ink } = lookOf(light, isOn, fillBehind(part, cell));
    shapes.box(patchOf(rect), { place, fill, round: ROUND });
    pens.store.put({ words, letters, ink }, { x: rect.x, y: rect.y, place }, shapes);
  }
}
/** For words that one can only read, because their box stands in a part that is used again. */
const paler = (ink: Color): Color => ((ink & 0xffffff00) | 0x99) >>> 0;
/** What one sees behind something on the edge of a box. A row that nobody drew has no fill of its own. */
function fillBehind(part: Part, { up, look }: Cell): Color {
  const isClear = look.fill % 256 === 0 && up >= 0;
  return isClear ? fillBehind(part, cellAt(part.list as Page, up)) : look.fill;
}
