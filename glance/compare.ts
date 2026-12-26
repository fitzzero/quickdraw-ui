// What a text says, in one shape for every form, and how much of it is still the same after
// somebody changed it.
import { type Box, type Drawing, short, spots, tidy } from "./tree";

/** A box as a text shows it. `facts` is everything its line says about it. */
export interface Part {
  /** In round brackets for a group that has no name. */
  readonly name: string;
  readonly facts: string;
  readonly kids: readonly Part[];
}

export interface Said {
  readonly parts: readonly Part[];
  /** `from -> to: does`, with addresses as short as the text has them. */
  readonly arrows: readonly string[];
  /** How many lines couldn't be read. */
  readonly lost: number;
}

export interface Share {
  readonly same: number;
  readonly of: number;
}

/**
 * What a drawing says. Its addresses are as short as in a text: a whole one would change with
 * every box around it, and a line that nobody touched would look like another one.
 */
export function said(drawing: Drawing, lost = 0): Said {
  const all = spots(drawing);
  const shorten = (path: string): string => short(all, path);
  const part = (box: Box): Part => {
    const { name, kids = [], over, same, near, ...facts } = tidy(box);
    const pointing = {
      over: over && shorten(over),
      same: same && short(all, same, true),
      near: near?.map(({ side, to, by }) => ({ side, to: shorten(to), by })),
    };
    return { name, facts: JSON.stringify({ ...facts, ...pointing }), kids: kids.map(part) };
  };
  return {
    parts: drawing.boxes.map(part),
    arrows: drawing.arrows.map(
      ({ from, to, does }) => `${shorten(from)} -> ${shorten(to)}: ${does}`,
    ),
    lost,
  };
}

interface Place {
  readonly name: string;
  readonly facts: string;
  /** The path of the box around it. */
  readonly around: string;
  /** What its path ends with: its name, with a number when a neighbor has the same one. */
  readonly label: string;
  /** The labels of all its neighbors and its own, in their order. */
  readonly list: readonly string[];
}

/** Every part by its path. */
function places({ parts }: Said): Map<string, Place> {
  const found = new Map<string, Place>();
  const walk = (list: readonly Part[], around: string): void => {
    const names = list.map(({ name }) => name);
    const labels = names.map((name, index) => {
      const nth = names.slice(0, index).filter((one) => one === name).length + 1;
      return nth === 1 ? name : `${name} #${nth}`;
    });
    for (const [index, { name, facts, kids }] of list.entries()) {
      const label = labels[index] ?? name;
      const path = around === "" ? label : `${around}.${label}`;
      found.set(path, { name, facts, around, label, list: labels });
      walk(kids, path);
    }
  };
  walk(parts, "");
  return found;
}

/** How often each of these is there. */
function tally(things: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const thing of things) {
    counts.set(thing, (counts.get(thing) ?? 0) + 1);
  }
  return counts;
}

/** What two lists have in common. What is there twice counts twice. */
function common(a: readonly string[], b: readonly string[]): string[] {
  const left = tally(b);
  return a.filter((thing) => {
    const count = left.get(thing) ?? 0;
    left.set(thing, count - 1);
    return count > 0;
  });
}

/** The most of these that stand in the same order in the other list. */
function inOrder(list: readonly string[], other: readonly string[]): Set<string> {
  // The longest row of them that ends with each one.
  const rows: { end: number; row: string[] }[] = [];
  let longest: string[] = [];
  for (const one of list.filter((label) => other.includes(label))) {
    const end = other.indexOf(one);
    const before = rows.filter((row) => row.end < end).sort((a, b) => b.row.length - a.row.length);
    const row = [...(before[0]?.row ?? []), one];
    rows.push({ end, row });
    longest = row.length > longest.length ? row : longest;
  }
  return new Set(longest);
}

/**
 * How much of what nobody mentioned is still the same: boxes with their address, their facts
 * and their place among their neighbors, and arrows. `key` is the text with the changes made
 * right, `changed` holds the names of the boxes that they change. A box that nobody asked
 * for and a line that nobody can read count against it.
 */
export function kept(start: Said, key: Said, now: Said, changed: ReadonlySet<string>): Share {
  const [first, wanted] = [places(start), places(key)];
  // A box also changes when it points to one that does.
  const quiet = ([path, { name }]: [string, Place]): boolean =>
    !changed.has(name) && first.get(path)?.facts === wanted.get(path)?.facts;
  const before = [...first].filter(quiet);
  const after = new Map([...places(now)].filter(quiet));
  const orders = new Map<string, Set<string>>();
  const ordered = ({ around, list, label }: Place, path: string): boolean => {
    const order =
      orders.get(around) ??
      inOrder(
        list.filter((one) => !changed.has(one)),
        after.get(path)?.list ?? [],
      );
    orders.set(around, order);
    return order.has(label);
  };
  const boxes = before.filter(([path, place]) => {
    const found = after.get(path);
    return found !== undefined && found.facts === place.facts && ordered(place, path);
  });
  const arrows = common(start.arrows, key.arrows);
  const asked = key.arrows.length - arrows.length;
  const others = now.arrows.length - Math.min(asked, now.arrows.length);
  return {
    same: boxes.length + common(arrows, now.arrows).length,
    of: Math.max(before.length + arrows.length, after.size + others + now.lost),
  };
}

/** Everything a text says, without where the boxes stand. */
function units({ parts, arrows }: Said): Map<string, number> {
  const all = (list: readonly Part[]): string[] =>
    list.flatMap(({ name, facts, kids }) => [`${name} | ${facts}`, ...all(kids)]);
  return tally([...all(parts), ...arrows]);
}

/** The name of the box around a place. Groups without a name don't count. */
const holderOf = ({ around }: Place): string | undefined =>
  around
    .split(".")
    .filter((label) => label !== "" && !label.startsWith("("))
    .at(-1);

/** The one box with this name, or nothing when there are more of them. */
function theOne(name: string, text: Said): Place | undefined {
  const [first, ...more] = [...places(text).values()].filter((place) => place.name === name);
  return more.length > 0 ? undefined : first;
}

/** Whether a box has the right one around it and stands on the right side of every neighbor. */
function stands(name: string, key: Said, now: Said): boolean {
  const [want, has] = [theOne(name, key), theOne(name, now)];
  if (!want || !has || holderOf(has) !== holderOf(want)) {
    return false;
  }
  const [own, mine] = [want.list.indexOf(want.label), has.list.indexOf(has.label)];
  return want.list.every((other, at) => {
    const found = has.list.indexOf(other);
    return at === own || found < 0 || at < own === found < mine;
  });
}

/** Whether a box is gone and what was around it isn't. An empty text has removed nothing. */
function isGone(name: string, before: Said, now: Said): boolean {
  const was = theOne(name, before);
  const names = new Set([...places(now).values()].map((place) => place.name));
  const holder = was && holderOf(was);
  const left = holder === undefined ? (was?.list ?? []) : [holder];
  return !names.has(name) && (!was || left.some((one) => names.has(one)));
}

/**
 * Whether one change was made just as asked. `key` is the text with all changes made right,
 * `without` the one with all but this. Everything it brings has to be there, everything it
 * takes away has to be gone, and the boxes it touches have to stand where they belong.
 */
export function isDone(key: Said, without: Said, now: Said, touched: readonly string[]): boolean {
  const [want, before, has] = [units(key), units(without), units(now)];
  const differs = [...new Set([...want.keys(), ...before.keys()])].filter(
    (unit) => want.get(unit) !== before.get(unit),
  );
  return (
    differs.every((unit) => has.get(unit) === want.get(unit)) &&
    touched.every((name) =>
      theOne(name, key) ? stands(name, key, now) : isGone(name, without, now),
    )
  );
}

/** Takes a box away and leaves what is inside it in its place. */
export function dissolve({ parts, arrows, lost }: Said, name: string): Said {
  const open = (list: readonly Part[]): Part[] =>
    list.flatMap((part) => {
      const kids = open(part.kids);
      if (part.name !== name) {
        return [{ ...part, facts: part.facts.replaceAll(`.${name}.`, "."), kids }];
      }
      // Today's form has a line of its own for what stands side by side.
      const [only] = kids;
      return kids.length === 1 && only?.name.startsWith("(") ? [...only.kids] : kids;
    });
  return {
    parts: open(parts),
    arrows: arrows.map((arrow) => arrow.replaceAll(`.${name}.`, ".")),
    lost,
  };
}

/** Gives a box its old name back, everywhere. The new one is a word that nothing else has. */
export function renameBack({ parts, arrows, lost }: Said, now: string, before: string): Said {
  const old = (part: Part): Part => ({
    name: part.name === now ? before : part.name,
    facts: part.facts.replaceAll(now, before),
    kids: part.kids.map(old),
  });
  return { parts: parts.map(old), arrows: arrows.map((one) => one.replaceAll(now, before)), lost };
}
