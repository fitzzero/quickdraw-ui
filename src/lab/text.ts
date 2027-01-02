// All states of a part as text, for whoever can't see a picture, or doesn't want to pay for one. Each is written as a drawing
// is, but with only what is there in it.
import { freeName } from "#board/fit";
import { isSeenWrong, statesNow } from "#board/states";
import { join, whole, writtenAt } from "#bones/address";
import { withFacts } from "#bones/anew";
import { asIn, type Inner, insideAs, statesWithin } from "#bones/shown-as";
import { writeText } from "#bones/text";
import {
  type Box,
  isMistake,
  isSearchChoice,
  packedStates,
  statesOf,
  type Tree,
} from "#bones/tree";
import { aloneFor, asksIn, isOtherPart, type Look, looksFor } from "#lab/alone";
import { appOf, type Drawings, isForPhone } from "#lab/pieces";
import { optionsFor } from "#twin/sample";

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
  const asks = asksIn(alone);
  return [
    ...(asks === "" ? [] : [{ says: "asks for", text: `${asks}\n` }]),
    ...looksFor(app, piece, alone).map((look) => ({
      says: look.says || "as usual",
      text: textOf({ tree: alone.tree, isOther, look, places: new Map(), top: alone.name }),
    })),
  ];
}
interface In {
  readonly tree: Tree;
  /** Whether a part of its own stands at this address. */
  readonly isOther: (path: string) => boolean;
  readonly look: Look;
  /** Where one sees each box in this text, by where the drawing has it. */
  readonly places: Map<string, string>;
  readonly top: string;
}
function textOf(within: In, name = within.top): string {
  const { tree, places } = within;
  const top = tree.boxes.find((one) => one.name === name) ?? { name };
  const box = placed(seen(within, top, { written: name, path: name, as: [] }), places);
  const root = withFacts(box, { over: undefined, near: undefined });
  const popup = searchPopupOf(within, top, name, [root]);
  return writeText({ boxes: popup ? [root, popup] : [root], arrows: [] });
}
interface Where {
  readonly written: string;
  readonly path: string;
  /** The states in which one always sees all that is around it. */
  readonly as: readonly string[];
}
/** The box with what is there in this look. Whoever reads it needn't know which state that takes. */
function seen(within: In, box: Box, { written, path, as: around }: Where): Box {
  const { tree, isOther, look, places } = within;
  const at = writtenAt(tree, written);
  places.set(written, path).set(at, path);
  const all = whole(tree, box);
  const as = asIn(all, around);
  if (box.same !== undefined && isOther(at)) {
    // Its page says how large it is there, where it stands, and in which state one always sees it. The part says all else.
    const { name, wide, high, rest, over } = box;
    const known = as.length === 0 ? undefined : statesWithin(tree, box);
    const own = packedStates(as.filter((state) => known?.has(state)));
    return withFacts({ name, same: at }, { as: own, wide, high, rest, over, at: box.at });
  }
  const now = statesNow(tree, look.states, at);
  const isThere = ({ box: kid, whole: own, always }: Inner): boolean => {
    const states = statesOf(own);
    const isOpen = own.over === undefined || look.open.includes(join(at, kid.name));
    const isMeant = !isMistake(own) || isSeenWrong(tree, look.states, own.for ?? "", as);
    const isNow = states.every((one) => now.includes(one));
    return isMeant && (states.length === 0 && !always ? isOpen : isNow);
  };
  const shown = insideAs(tree, box, as)
    .all.filter(isThere)
    .map(({ box: kid }) => {
      const { name } = kid;
      return [
        kid,
        seen(within, kid, { written: join(at, name), path: join(path, name), as }),
      ] as const;
    });
  const inside: Box[] = [];
  const taken = shown.map(([, built]) => built);
  for (const [kid, built] of shown) {
    inside.push(built);
    const popup = searchPopupOf(within, kid, join(path, kid.name), [...taken, ...inside]);
    if (popup) {
      inside.push(popup);
    }
  }
  const { inside: _inside, onlyIn: _state, same: _same, as: _as, ...facts } = all;
  return { ...facts, name: box.name, ...(inside.length > 0 && { inside }) };
}
function searchPopupOf(
  { tree, look, top }: In,
  box: Box,
  path: string,
  siblings: readonly Box[],
): Box | undefined {
  const own = whole(tree, box);
  if (!isSearchChoice(own) || own.disabled) {
    return undefined;
  }
  const now = statesNow(tree, look.states, path);
  const inside: readonly Box[] | undefined = now.includes("on its way")
    ? [{ name: "Waiting", kind: "text", words: "One moment…" }]
    : now.includes("empty")
      ? [{ name: "Empty", kind: "text", words: "Nothing fits" }]
      : now.includes("open")
        ? [
            {
              name: "Option",
              kind: "text",
              words: optionsFor(own)[0] ?? "First",
              example: true,
              many: true,
            },
          ]
        : undefined;
  return inside
    ? {
        name: freeName(`${box.name} options`, siblings),
        over: top,
        scrolls: true,
        near: [{ side: "below", to: path }],
        inside,
      }
    : undefined;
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
