// All states of a part as text, for whoever can't see a picture, or doesn't want to pay for one. Each is written as a drawing
// is, but with only what is there in it.
import { statesNow } from "#board/states";
import { join, partOf, whole, writtenAt } from "#bones/address";
import { withFacts } from "#bones/anew";
import { writeText } from "#bones/text";
import { type Box, isMistake, statesOf, type Tree, WRONG } from "#bones/tree";
import { aloneFor, isOtherPart, looksFor } from "#lab/alone";
import type { Look } from "#lab/looks";
import { appOf, type Drawings, isForPhone } from "#lab/pieces";

export interface StateAsText {
  /** What one calls it, such as "signed out". */
  readonly says: string;
  readonly text: string;
}
/**
 * All states of a part or a page, by its name or its address, such as "Sidebar" or "Frame.Sidebar": as usual, loading, with its
 * menu open. A part in there that has states of its own only stands there as `same as`. When no part and no page is called that,
 * the list is empty.
 */
export function statesAsText(
  drawings: Drawings,
  name: string,
  { on: device = "desk" }: { readonly on?: "desk" | "phone" | undefined } = {},
): readonly StateAsText[] {
  const app = appOf(drawings);
  const piece = app.called(name);
  if (!piece) {
    return [];
  }
  const alone = aloneFor(piece, isForPhone(piece, name) ? "phone" : device);
  const isOther = (path: string): boolean => isOtherPart(app, piece, path);
  return looksFor(app, piece, alone).map((look) => ({
    says: look.says || "as usual",
    text: textOf({ tree: alone.tree, isOther, look, places: new Map() }, alone.name),
  }));
}
interface In {
  readonly tree: Tree;
  /** Whether a part of its own stands at this address. */
  readonly isOther: (path: string) => boolean;
  readonly look: Look;
  /** Where one sees each box in this text, by where the drawing has it. */
  readonly places: Map<string, string>;
}
function textOf(within: In, name: string): string {
  const { tree, places } = within;
  const top = tree.boxes.find((one) => one.name === name) ?? { name };
  const box = placed(seen(within, top, { written: name, path: name }), places);
  return writeText({ boxes: [withFacts(box, { over: undefined, near: undefined })], arrows: [] });
}
interface Where {
  readonly written: string;
  readonly path: string;
}
/** The box with what is there in this look. Whoever reads it needn't know which state that takes. */
function seen(within: In, box: Box, { written, path }: Where): Box {
  const { tree, isOther, look, places } = within;
  const at = writtenAt(tree, written);
  places.set(written, path).set(at, path);
  const all = withFacts(whole(tree, box), { onlyIn: undefined, same: undefined });
  if (box.same !== undefined && isOther(at)) {
    // Its page says how large it is there, and where it stands. The part says all else.
    const { name, wide, high, rest, over } = box;
    return withFacts({ name, same: at }, { wide, high, rest, over, at: box.at });
  }
  const now = statesNow(tree, look.states, at);
  const isThere = (kid: Box): boolean => {
    const own = whole(tree, kid);
    const states = statesOf(own);
    const isOpen = own.over === undefined || look.open.includes(join(at, kid.name));
    const isMeant = !isMistake(own) || statesNow(tree, look.states, own.for ?? "").includes(WRONG);
    return isMeant && (states.length === 0 ? isOpen : states.every((one) => now.includes(one)));
  };
  const inside = (partOf(tree, box).inside ?? []).filter(isThere).map((kid) => {
    const { name } = kid;
    return seen(within, kid, { written: join(at, name), path: join(path, name) });
  });
  const { inside: _inside, ...facts } = all;
  return { ...facts, name: box.name, ...(inside.length > 0 && { inside }) };
}
/** Whatever lies over another one, stands at it or is for it still does so, unless that one isn't there. */
function placed(box: Box, places: In["places"]): Box {
  const { over, near = [], for: field, inside } = box;
  const beside = near.flatMap(({ to, ...one }) => {
    const now = places.get(to);
    return now === undefined ? [] : [{ ...one, to: now }];
  });
  return {
    ...withFacts(box, {
      ...{ over: over && places.get(over), for: field && places.get(field) },
      near: beside.length > 0 ? beside : undefined,
    }),
    ...(inside && { inside: inside.map((kid) => placed(kid, places)) }),
  };
}
