// A part or a page as something that can be shown by itself: which drawing that takes, and how large a page is.
import { freeName } from "#board/fit";
import { mapBox } from "#board/follow";
import type { Asked } from "#lab/address";
import { type Look, looksOf } from "#lab/looks";
import type { App, Piece } from "#lab/pieces";

export type { Look } from "#lab/looks";
import { around, entryAt, join, nameIn, whole } from "#bones/address";
import { inputsOf } from "#bones/inputs";
import type { Box, Facts, Tree } from "#bones/tree";

export type Device = Asked["device"];
export interface Alone {
  readonly tree: Tree;
  /** Its name in there, at the top. */
  readonly name: string;
  /** Where it stands in the drawing. */
  readonly path: string;
}
/** What a box says about its place on a page. By itself, it has none. */
const PLACE = ["at", "rest", "many", "turned", "placed", "onlyIn", "over", "near"] as const;
export const UNSAID = Object.fromEntries(PLACE.map((fact) => [fact, undefined])) as Facts;

const known = new WeakMap<Tree, Map<string, Alone>>();
/** On a phone, that's the page for a phone, or the part of that, if somebody has drawn one. */
export function aloneFor({ tree, path: own, phone }: Piece, device: Device): Alone {
  const path = device === "phone" ? (phone ?? own) : own;
  const before = known.get(tree) ?? new Map<string, Alone>();
  known.set(tree, before);
  const found = before.get(path ?? "") ?? madeOf(tree, path);
  before.set(path ?? "", found);
  return found;
}
export const asksIn = ({ tree, name }: Alone): string => inputsOf(tree, name);
/** Whether the box at this address in it is a part itself. */
export function isOtherPart(app: App, piece: Piece, path: string): boolean {
  const part = app.partAt(piece.file, path);
  return part !== undefined && part !== piece;
}
/** All that it can look like. What is a part itself, or stands in one, has its looks there. */
export function looksFor(app: App, piece: Piece, { tree, name }: Alone): readonly Look[] {
  const isElsewhere = (path: string): boolean =>
    ![piece.path, piece.phone].includes(path) &&
    (isOtherPart(app, piece, path) || (path.includes(".") && isElsewhere(around(path))));
  return looksOf(tree, name, isElsewhere);
}
/**
 * A part that stands in a page is shown from there, as a page of its own. So all of its boxes keep their addresses, by which
 * a skin knows them.
 */
function madeOf(tree: Tree, path: string | undefined): Alone {
  if (path === undefined) {
    return wholeOf(tree);
  }
  if (!path.includes(".")) {
    return { tree, name: path, path };
  }
  const name = freeName(nameIn(path), tree.boxes, []);
  const page: Box = { ...UNSAID, name, same: path };
  return { tree: { ...tree, boxes: [...tree.boxes, page] }, name, path };
}
/** All boxes at the top of a drawing on one page. */
function wholeOf(tree: Tree): Alone {
  const { boxes } = tree;
  const name = freeName("All of it", boxes);
  const to = (address: string): string => join(name, address);
  const inside = boxes.map((one): Box => {
    const { near, rest: _rest, ...box } = mapBox(one, to);
    return whole(tree, one).over === undefined
      ? { at: "top", ...box }
      : { ...box, ...(near && { near }) };
  });
  const page: Box = { name, kind: "screen", scrolls: true, row: true, inside };
  return { tree: { boxes: [page], arrows: [] }, name, path: name };
}

/** No page for a phone is wider. */
export const PHONE = 500;
export const SIZES = { phone: { wide: 390, high: 844 }, desk: { wide: 1280, high: 800 } } as const;
/** How large a page is on such a device. Nothing comes back for a part. */
export function pageSize(
  { tree, name }: Pick<Alone, "tree" | "name">,
  device: Device,
): Size | undefined {
  const { kind, wide, high } = whole(tree, entryAt(tree, name)?.box ?? { name });
  const usual = SIZES[device];
  if (kind !== "screen") {
    return undefined;
  }
  // One that is only there for a desk still opens on a phone, and is as wide as that.
  const isWide = device === "phone" && (wide ?? 0) > PHONE;
  return isWide ? usual : { wide: wide ?? usual.wide, high: high ?? usual.high };
}
export interface Size {
  readonly wide: number;
  readonly high: number;
}
