// What a line says about a step, piece by piece: words in quotes, what it shows, what it looks at, and which other step it
// goes after.
import { MAX_NAMED } from "#board/check";
import type { MapAddress } from "#board/follow";
import { readSideAxis } from "#board/settle";
import { ALL, endsOf } from "#board/walk";
import { boxBy, isAll, namedBy } from "#board/walk-names";
import { arrowAt, arrowNow } from "#bones/address";
import { isPlace } from "#bones/lines";
import { readArrow } from "#bones/text";
import type { Tree } from "#bones/tree";
import { bare, readFact } from "#bones/words";

export interface Own {
  says?: string;
  shows?: readonly string[] | undefined;
  looks?: readonly string[] | undefined;
}
/** Without a number, it's before all others or after them. */
export interface Where {
  readonly side: "after" | "before";
  readonly number?: number;
}
const IN_QUOTES = /^"(?:[^"\\]|\\.)*"$/;
const NAMES = /^(show|look)s?(?:\s+at)?(?::|\s)\s*(.+)$/i;
const NEAR = /^(after|before)\s+(?:step\s+)?(\d+)$/i;
const AT_AN_END = /^(?:(?:to|at)\s+)?(?:the\s+)?(?:(first|start|beginning)|last|end)$/i;

/** No box is called by a number alone, so nothing else can stand after 5. */
const NEAR_NUMBER = /^(?:after|before)\s+\d+$/i;

/** What a piece of a line says that only a step has. */
export const partOfStep = (part: string): "words" | "names" | "near" | undefined =>
  IN_QUOTES.test(part)
    ? "words"
    : NAMES.test(part)
      ? "names"
      : NEAR_NUMBER.test(part)
        ? "near"
        : undefined;
/** Where a step goes. A box can also go "first", or after another one that is called "Step 2". */
export function whereIn(part: string): Where | undefined {
  const [, side = "", number] = NEAR.exec(part) ?? [];
  const [end, isFirst] = AT_AN_END.exec(part) ?? [];
  if (number !== undefined) {
    return { side: side.toLowerCase() === "after" ? "after" : "before", number: Number(number) };
  }
  return end === undefined ? undefined : { side: isFirst ? "after" : "before" };
}

/** What all pieces say together, or which of them says nothing. `map` is for a box with another name since these lines. */
export function readOwn(
  tree: Tree,
  map: MapAddress,
  parts: readonly string[],
): (Own & { readonly where?: Where }) | string {
  const reader = new Reader(tree, map, parts);
  for (const part of parts) {
    const why = reader.read(part);
    if (why !== undefined) {
      return why;
    }
  }
  return reader.own;
}
class Reader {
  readonly own: { says?: string; shows?: string[]; looks?: string[]; where?: Where } = {};
  private readonly tree: Tree;
  private readonly map: MapAddress;
  /** Only one piece stands in quotes. So that's the words, also when a box is called the same. */
  private readonly isAlone: boolean;
  /** What a name alone belongs to: `show Save, Confirm` shows both. */
  private to: "shows" | "looks" | undefined;
  /** What an arrow does can have commas in it. This is what is still to come of that. */
  private rest = "";

  constructor(tree: Tree, map: MapAddress, parts: readonly string[]) {
    [this.tree, this.map] = [tree, map];
    this.isAlone = parts.filter((part) => IN_QUOTES.test(part)).length === 1;
  }
  /** Says why nobody understands it, if so. */
  read(part: string): string | undefined {
    if (this.rest.startsWith(`, ${part}`)) {
      this.rest = this.rest.slice(part.length + 2);
      return undefined;
    }
    // A box can be called "Show more".
    const isName = this.to !== undefined && typeof namedBy(this.tree, part) !== "string";
    if (IN_QUOTES.test(part) && (this.isAlone || !isName)) {
      return this.say(readFact(part)?.words ?? "");
    }
    return isName ? this.name(part) : this.readOther(part);
  }
  private say(words: string): undefined {
    const { says } = this.own;
    [this.own.says, this.to] = [says === undefined ? words : `${says} ${words}`, undefined];
  }
  private readOther(part: string): string | undefined {
    const where = whereIn(part);
    if (where) {
      [this.own.where, this.to] = [where, undefined];
      return undefined;
    }
    const [, verb, names = part] = NAMES.exec(part) ?? [];
    if (verb !== undefined) {
      this.to = verb.toLowerCase() === "show" ? "shows" : "looks";
    }
    return this.name(names);
  }
  private name(said: string): string | undefined {
    const { tree, map, own, to } = this;
    if (to === undefined) {
      return whyNot(said);
    }
    const names = namesIn(tree, map, said, to);
    if (typeof names === "string") {
      return names;
    }
    const all = [...new Set([...(own[to] ?? []), ...names])];
    own[to] = all;
    const does = readArrow(said)?.does ?? "";
    const drawn = arrowAt(tree, names[0])?.does ?? "";
    this.rest = does !== "" && drawn.startsWith(does) ? drawn.slice(does.length) : "";
    return all.length > MAX_NAMED ? `a step names at most ${MAX_NAMED} boxes` : undefined;
  }
}
function namesIn(
  tree: Tree,
  map: MapAddress,
  said: string,
  to: "shows" | "looks",
): readonly string[] | string {
  if (isAll(said) && boxBy(tree, said) === undefined) {
    return to === "looks"
      ? [ALL]
      : "what no step shows is there from the beginning, so show names only what comes later";
  }
  const all = [said, arrowNow(bare(said), map)].map((one) => namedBy(tree, one));
  const found = all.find((one) => typeof one !== "string");
  if (found) {
    return to === "looks" ? endsOf(found[0]) : found;
  }
  const several = said.split(/ and | & /);
  const each = several.length > 1 ? several.map((one) => namedBy(tree, one)) : [];
  return each.length > 0 && each.every((one) => typeof one !== "string")
    ? each.flat()
    : (all[0] as string);
}
function whyNot(part: string): string {
  if (readFact(part) || isPlace(part) || readSideAxis(part)) {
    return `\`${part}\`: a step says no sizes, no places and no times`;
  }
  return `I don't know \`${part}\`. A step has words in quotes, and then \`show Save\` or \`look at Toolbar\``;
}
