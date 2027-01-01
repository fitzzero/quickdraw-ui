// What the boxes of a pasted drawing can say about their place on the board: what they lie over, what they stand
// beside, and in which state they are there.
import { freeName } from "#board/fit";
import { now } from "#board/follow";
import { lookOn, type Read } from "#board/paste-read";
import { type Change, pick } from "#bones/act";
import { entryAt, isIn, join, nameIn, whole } from "#bones/address";
import { none, withFacts, withInside } from "#bones/anew";
import { listIn, pointingInto } from "#bones/edit";
import { canHaveLabel, forNobody } from "#bones/fields";
import { pointsOf, type Seek, whyNoRest } from "#bones/resolve";
import {
  type Box,
  type Entry,
  isMistake,
  type Near,
  packedStates,
  saidStates,
  statesOf,
  type Tree,
  WRONG,
} from "#bones/tree";

/** Knows where each box of the text is on the board after this, and what it can say about its place there. */
export class Settler {
  private readonly text: Read;
  private readonly moved: ReadonlyMap<string, string>;
  private readonly look: Seek;
  private readonly tree: Tree;

  constructor(tree: Tree, text: Read, moved: ReadonlyMap<string, string>) {
    [this.tree, this.text, this.moved, this.look] = [tree, text, moved, lookOn(tree)];
  }
  /** The address on the board of a box in the text, or of one that was there before. */
  at(address: string): string {
    return address.startsWith("/") ? address.slice(1) : now(address, this.moved);
  }
  /**
   * A box at the top of the text, as it can stand in this other one, and with the name that it has there. `state` is the
   * one that it's meant for. An agent can have written another one, and `isOwn` says that a hand has copied it here.
   */
  settle(top: Box, home: Box | undefined, state: Box["onlyIn"], isOwn: boolean): Box {
    const box = eachIn(top, top.name, (one, path) => this.pointed(one, path));
    const { onlyIn: said } = this.text.loose.get(top.name) ?? {};
    // A state is one of the box around it. In one that doesn't know it, nobody would see the new box.
    const known = new Set((home?.inside ?? []).flatMap(statesOf));
    const written =
      said !== undefined && statesOf({ onlyIn: said }).every((one) => known.has(one))
        ? said
        : undefined;
    const there = isOwn ? (state ?? written) : (written ?? state);
    // What is wrong with a field that comes along is there with that one.
    const all = [...saidStates({ onlyIn: there }), ...(isMistake(box) ? [WRONG] : [])];
    const onlyIn = packedStates(all);
    const canRest = !box.rest || !home || whyNoRest(box, home) === undefined;
    const own = withFacts(box, {
      ...(onlyIn !== undefined && { onlyIn }),
      ...(!canRest && { rest: undefined }),
    });
    return { ...own, name: nameIn(this.at(top.name)) };
  }
  /** With the addresses that it points to there. */
  private pointed(box: Box, was: string): Box {
    const loose = this.text.loose.get(was) ?? {};
    const path = this.at(was);
    const over = box.over ?? loose.over;
    const near = [...(box.near ?? []), ...(loose.near ?? [])];
    const address = box.for ?? loose.for;
    const field = address === undefined ? undefined : this.field(box, address, path);
    const text = address === undefined ? box : { ...box, for: field ?? address };
    return withFacts(field === undefined ? forNobody(text) : text, {
      ...(over !== undefined && { over: this.under(over, path) }),
      ...(near.length > 0 && { near: this.beside(near, path) }),
      ...(box.same !== undefined && { same: this.at(box.same) }),
    });
  }
  /**
   * The field on its page that a text is for. When the same text is there already, this one is a copy of that, and for nobody: one
   * would hear the name of that field twice.
   */
  private field(box: Box, address: string, path: string): string | undefined {
    const [to, own] = [this.found(address, path), entryAt(this.text.tree, address)];
    if (to === undefined) {
      return undefined;
    }
    // One of the text comes along. Any other one is on the board already.
    const tree = own ? this.text.tree : this.tree;
    const field = own ?? entryAt(tree, to);
    const isTwin = ({ box: one }: Entry): boolean =>
      one.for === to && one.words === box.words && isMistake(one) === isMistake(box);
    const isCopy = !own && pointingInto(tree, to).some(isTwin);
    return field && canHaveLabel(whole(tree, field.box)) && !isCopy ? to : undefined;
  }
  /** What it stands beside there, or nothing at all. */
  private beside(near: readonly Near[], path: string): readonly Near[] | undefined {
    const all = near.flatMap((one): readonly Near[] => {
      const to = this.found(one.to, path);
      return to === undefined || isIn(path, to) ? [] : [{ ...one, to }];
    });
    return all.length > 0 ? all : undefined;
  }
  /** What it lies over: the same as before, or else the page. On the board itself, that's only one from the text. */
  private under(over: string, path: string): string | undefined {
    const [found, page] = [this.found(over, path), pageOf(path)];
    if (path !== page) {
      return found ?? page;
    }
    return this.text.tree.boxes.some(({ name }) => isIn(over, name)) ? found : undefined;
  }
  /** The box that it lies over or stands beside, if it can do that. It has to be on the same page. */
  private found(address: string, path: string): string | undefined {
    const found = this.look(this.text.tree, address);
    const to = typeof found === "string" ? undefined : this.at(found.path);
    const isThere = to !== undefined && !isIn(to, path);
    return isThere && (!path.includes(".") || isIn(to, pageOf(path))) ? to : undefined;
  }
}
const pageOf = (path: string): string => path.split(".")[0] ?? path;

/** The addresses that they get, with names that are free there. Those that go to the same place need two as well. */
export function pathsFor(
  tree: Tree,
  boxes: readonly Box[],
  homes: readonly { readonly into: string }[],
): readonly string[] {
  const names = boxes.map(({ name }) => name);
  return homes.map(({ into }, k) => {
    const others = names.flatMap((name, j) => (j !== k && homes[j]?.into === into ? { name } : []));
    names[k] = freeName(names[k] ?? "", listIn(tree, into), others);
    return join(into, names[k] ?? "");
  });
}

/** A box can only point to one that is there. So whatever points to one that comes later is said in the end. */
export function withoutLater(
  own: Box,
  path: string,
  next: readonly string[],
): { readonly box: Box; readonly rest: readonly Change[] } {
  const rest: Change[] = [];
  const box = eachIn(own, path, (one, at) => {
    const late = pointsOf(one).filter(({ to }) => next.some((other) => isIn(to, other)));
    // In which state one sees a part goes with that part.
    const names = late.flatMap(({ as }) => (as === "same" ? ([as, "as"] as const) : [as]));
    const { facts } = pick(one, names);
    if (late.length === 0) {
      return one;
    }
    // What is wrong with a field is no state of the box around the text. So that waits for the field as well.
    const free = "for" in facts ? forNobody(one) : one;
    const { onlyIn } = one;
    const isLate = onlyIn !== undefined && onlyIn !== free.onlyIn;
    rest.push({ do: "set", box: at, facts: { ...facts, ...(isLate && { onlyIn }) } });
    return withFacts(free, none(Object.keys(facts)));
  });
  return { box, rest };
}
/** A box with other facts, and so is each one in it. */
function eachIn(box: Box, path: string, anew: (box: Box, path: string) => Box): Box {
  const next = anew(box, path);
  const inside = box.inside?.map((one) => eachIn(one, join(path, one.name), anew));
  return inside ? withInside(next, inside) : next;
}
