// What a page asks of somebody, in plain words: every input on it, what kind it is, and whether something can be wrong
// with it. Worked out from the drawing alone, so the lab and an agent see it without running any code.
import { isIn, join, partAt, partOf, seek, whole } from "#bones/address";
import { canBeFor } from "#bones/fields";
import { asIn, insideAs } from "#bones/shown-as";
import { hasOneLine } from "#bones/takes";
import {
  type Box,
  isFilled,
  isMistake,
  isOpenChoice,
  isSearchChoice,
  isSwitch,
  mostOf,
  sayLines,
  type Side,
  type Tree,
  WRONG,
} from "#bones/tree";

/** So many boxes are looked at, as in `needs` and `read`. */
const MOST = 20_000;
/** Nobody draws a field higher than this for one line (matches `src/engine/lines.ts`). */
const ONE_LINE = 64;
/** Whether there's anything to hear in these words (matches `isSpoken` in `src/engine/heard.ts`). */
const isSpoken = (words = ""): boolean => /[\p{L}\p{N}]/u.test(words.replaceAll("ℹ", ""));

const HORIZONTAL = new Set<Side>(["left of", "right of"]);
const VERTICAL = new Set<Side>(["above", "below"]);

interface Scope {
  readonly seen: string;
  readonly part: string;
}
interface SeenBox {
  readonly seen: string;
  readonly written: string;
  readonly box: Box;
  readonly as: readonly string[];
  readonly parentIsRow: boolean;
  readonly parentSeen: string | undefined;
  readonly scopes: readonly Scope[];
}

/**
 * Summarizes every active input on `page` as `<Name>: <what>[, can be wrong]`, joined by `" · "`.
 * Returns `""` when no box matches `page` or when the page has no active inputs.
 */
export function inputsOf(tree: Tree, page: string): string {
  const found = seek(tree, page);
  if (typeof found === "string") {
    return "";
  }
  const seen = collect(
    tree,
    found.box,
    found.path,
    Boolean(found.parent && whole(tree, found.parent.box).row),
  );
  const kept = withoutUnreachable(seen);
  const { labels, mistakes } = textsForInputs(kept);
  const items: string[] = [];
  for (const one of kept) {
    const { box } = one;
    if (!isFilled(box.kind) || box.disabled === true) {
      continue;
    }
    const name = nameOf(one, labels.get(one.seen) ?? []);
    const what = whatOf(one);
    const wrong = mistakes.has(one.seen) && !one.as.includes(WRONG) ? ", can be wrong" : "";
    items.push(`${name}: ${what}${wrong}`);
  }
  return items.join(" · ");
}

function textsForInputs(kept: readonly SeenBox[]): {
  readonly labels: ReadonlyMap<string, readonly string[]>;
  readonly mistakes: ReadonlySet<string>;
} {
  const indexOfSeen = new Map<string, number>(kept.map((one, k) => [one.seen, k]));
  const labels = new Map<string, string[]>();
  const mistakes = new Set<string>();
  for (const [k, one] of kept.entries()) {
    const { box } = one;
    if (!canBeFor(box) || box.for === undefined) {
      continue;
    }
    const target = resolveRef(box.for, one.scopes);
    const targetAt = indexOfSeen.get(target);
    if (targetAt === undefined) {
      continue;
    }
    if (isMistake(box)) {
      mistakes.add(target);
    } else if (k < targetAt && isSpoken(box.words)) {
      const own = labels.get(target);
      if (own) {
        own.push(box.words as string);
      } else {
        labels.set(target, [box.words as string]);
      }
    }
  }
  return { labels, mistakes };
}

function collect(
  tree: Tree,
  rootBox: Box,
  rootPath: string,
  parentIsRow: boolean,
): readonly SeenBox[] {
  const seen: SeenBox[] = [];
  const own = whole(tree, rootBox);
  const rootAs = asIn(own, []);
  const rootPart = partAt(tree, rootPath, rootBox);
  const rootScopes: readonly Scope[] =
    rootBox.same === undefined ? [] : [{ seen: rootPath, part: rootPart }];
  seen.push({
    seen: rootPath,
    written: rootPath,
    box: own,
    as: rootAs,
    parentIsRow,
    parentSeen: undefined,
    scopes: rootScopes,
  });
  const walk = (
    partBox: Box,
    seenPrefix: string,
    partPrefix: string,
    as: readonly string[],
    isRow: boolean,
    scopes: readonly Scope[],
  ): void => {
    for (const { box: kid, whole: kidOwn, as: inner } of insideAs(tree, partBox, as).all) {
      if (seen.length >= MOST) {
        return;
      }
      const kidSeen = join(seenPrefix, kid.name);
      const kidWritten = join(partPrefix, kid.name);
      const kidPart = partAt(tree, kidWritten, kid);
      const kidScopes =
        kid.same === undefined ? scopes : [{ seen: kidSeen, part: kidPart }, ...scopes];
      seen.push({
        seen: kidSeen,
        written: kidWritten,
        box: kidOwn,
        as: inner,
        parentIsRow: isRow,
        parentSeen: seenPrefix,
        scopes: kidScopes,
      });
      walk(partOf(tree, kid), kidSeen, kidPart, inner, Boolean(kidOwn.row), kidScopes);
    }
  };
  walk(partOf(tree, rootBox), rootPath, rootPart, rootAs, Boolean(own.row), rootScopes);
  return seen;
}

function resolveRef(raw: string, scopes: readonly Scope[]): string {
  for (const { seen, part } of scopes) {
    if (isIn(raw, part)) {
      return `${seen}${raw.slice(part.length)}`;
    }
  }
  return raw;
}

/** Skips any `over` box whose directional `near` anchor is never seen on the page, and everything inside it. */
function withoutUnreachable(seen: readonly SeenBox[]): readonly SeenBox[] {
  let kept = seen;
  for (;;) {
    const aliveSeen = new Set(kept.map((one) => one.seen));
    const aliveWritten = new Set(kept.map((one) => one.written));
    const hasAnchor = (to: string, scopes: readonly Scope[]): boolean => {
      const mapped = resolveRef(to, scopes);
      return mapped === to ? aliveSeen.has(to) || aliveWritten.has(to) : aliveSeen.has(mapped);
    };
    const next = kept.filter((one) => {
      if (one.parentSeen === undefined) {
        return true;
      }
      if (!aliveSeen.has(one.parentSeen)) {
        return false;
      }
      if (one.box.over === undefined || !one.box.near?.length) {
        return true;
      }
      const horiz = one.box.near.filter(({ side }) => HORIZONTAL.has(side));
      const vert = one.box.near.filter(({ side }) => VERTICAL.has(side));
      const horizOk = horiz.length === 0 || horiz.some(({ to }) => hasAnchor(to, one.scopes));
      const vertOk = vert.length === 0 || vert.some(({ to }) => hasAnchor(to, one.scopes));
      return horizOk && vertOk;
    });
    if (next.length === kept.length) {
      return kept;
    }
    kept = next;
  }
}

function nameOf({ box }: SeenBox, labels: readonly string[]): string {
  const own = box.words ?? "";
  if (labels.length > 0) {
    const more = isSwitch(box.kind) && isSpoken(own) && !labels.includes(own) ? [own] : [];
    return [...labels, ...more].join(" ");
  }
  const canUseOwn = !isOpenChoice(box) && box.moreWords === undefined && box.kind !== "slider";
  return canUseOwn && isSpoken(own) ? own : box.name;
}

function fieldWhat(box: Box, parentIsRow: boolean): string {
  const base = box.takes ?? "words";
  if (hasOneLine(box.takes)) {
    return base;
  }
  if (box.rest === true && !parentIsRow && box.over === undefined) {
    return `${base}, many lines`;
  }
  if (box.high !== undefined) {
    return box.high > ONE_LINE ? `${base}, many lines` : base;
  }
  return box.lines !== undefined && mostOf(box.lines) > 1
    ? `${base}, ${sayLines(box.lines)}`
    : base;
}

function choiceWhat(box: Box): string {
  if (isSearchChoice(box)) {
    return box.several ? "several out of a list, with search" : "one out of a list, with search";
  }
  if (isOpenChoice(box)) {
    return box.several ? "several of a few" : "one of a few";
  }
  return "one out of a list";
}

function whatOf({ box, parentIsRow }: SeenBox): string {
  if (box.kind === "field") {
    return fieldWhat(box, parentIsRow);
  }
  if (box.kind === "choice") {
    return choiceWhat(box);
  }
  if (box.kind === "toggle") {
    return "switch";
  }
  return box.kind === "tick" ? "tick" : "slider";
}
