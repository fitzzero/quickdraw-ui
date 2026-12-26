// The neutral tree. Every form is written from it and read back into it, so no word of any
// form stands in here.

/** What a box on a screen can be. A question offers them in this order. */
export const ON_SCREEN = ["title", "text", "picture", "button", "link", "field", "switch"] as const;

/** What a box in a back end can be, in the same way. */
export const IN_BACK_END = ["service", "database", "files", "queue", "job", "external"] as const;

export const KINDS = ["screen", ...ON_SCREEN, "3D model", ...IN_BACK_END] as const;
export type Kind = (typeof KINDS)[number];

export const SIDES = ["behind", "in front of", "right of", "left of", "above", "below"] as const;
export type Side = (typeof SIDES)[number];

/** The state a list is in most of the time. Today's form and the picture draw no other. */
export const USUAL = "filled";

/** A place that another box gives, in depth too. */
export interface Near {
  side: Side;
  to: string;
  by?: number;
}

export interface Facts {
  /** Without one it's a plain box. */
  kind?: Kind;
  /** What the screen says. */
  words?: string;
  /** What is inside goes from left to right. Without it, from top to bottom. */
  row?: true;
  w?: number;
  h?: number;
  thick?: number;
  /** It takes all the room its neighbors leave. */
  rest?: true;
  /** One is drawn, any number can be there. */
  many?: true;
  /** It's there only in this state of the box around it. A name, never a condition. */
  state?: string;
  scrolls?: true;
  /** The address of the box it lies on. It takes no room. */
  over?: string;
  /** middle, right, bottom, top left ... */
  at?: string;
  near?: Near[];
  /** In degrees. Above zero its front looks to your left. */
  turned?: number;
  /** The address of the part it repeats. */
  same?: string;
}

export interface Box extends Facts {
  name: string;
  kids?: Box[];
}

export interface Arrow {
  from: string;
  to: string;
  /** Free words. */
  does: string;
}

export interface Drawing {
  title: string;
  boxes: Box[];
  arrows: Arrow[];
}

/** A box and where it is. */
export interface Spot {
  readonly box: Box;
  /** Its whole address: the names from the outside in, with dots. */
  readonly path: string;
  readonly parent?: Spot;
  /** The box and its neighbors. */
  readonly list: Box[];
  readonly index: number;
}

/** Every box, from top to bottom as a text lists them. */
export function spots(drawing: Drawing): Spot[] {
  const found: Spot[] = [];
  const walk = (list: Box[], parent?: Spot): void => {
    for (const [index, box] of list.entries()) {
      const path = parent ? `${parent.path}.${box.name}` : box.name;
      const spot: Spot = { box, path, list, index, ...(parent ? { parent } : {}) };
      found.push(spot);
      walk(box.kids ?? [], spot);
    }
  };
  walk(drawing.boxes);
  return found;
}

/** Whether an address can mean the box at this path. It may leave out names in between. */
export function means(path: string, address: string): boolean {
  const names = path.split(".");
  const want = address.split(".");
  if (names.pop() !== want.pop()) {
    return false;
  }
  let next = 0;
  for (const name of names) {
    if (name === want[next]) {
      next += 1;
    }
  }
  return next === want.length;
}

const indexes = new WeakMap<readonly Spot[], Map<string, Spot[]>>();

/** The boxes with this name. Drawings get looked up so often that a list by name pays off. */
function named(all: readonly Spot[], name: string): readonly Spot[] {
  let index = indexes.get(all);
  if (!index) {
    index = new Map();
    for (const spot of all) {
      const list = index.get(spot.box.name);
      if (list) {
        list.push(spot);
      } else {
        index.set(spot.box.name, [spot]);
      }
    }
    indexes.set(all, index);
  }
  return index.get(name) ?? [];
}

/**
 * The boxes an address fits. A panel and the heading inside it often have one name: then
 * the outer one is meant, and the inner one needs a longer address.
 */
function fitting(all: readonly Spot[], address: string): readonly Spot[] {
  const same = named(all, address.slice(address.lastIndexOf(".") + 1));
  const exact = same.find((spot) => spot.path === address);
  if (exact) {
    return [exact];
  }
  const fits = same.filter((spot) => means(spot.path, address));
  const outer = fits.find((spot) =>
    fits.every((other) => other === spot || other.path.startsWith(`${spot.path}.`)),
  );
  return outer ? [outer] : fits;
}

/** The one box an address means. */
export function find(all: readonly Spot[], address: string): Spot {
  const [first, ...more] = fitting(all, address);
  if (!first) {
    throw new Error(`no box is called "${address}"`);
  }
  if (more.length > 0) {
    const paths = [first, ...more].map((spot) => spot.path).join(", ");
    throw new Error(`"${address}" fits ${more.length + 1} boxes: ${paths}`);
  }
  return first;
}

/**
 * The shortest address that still means the box at this path. With `screen` it names the
 * screen too, as a part used again does.
 */
export function short(all: readonly Spot[], path: string, screen = false): string {
  const names = path.split(".");
  const last = names.pop() ?? path;
  const longer = names.map((name) => `${name}.${last}`);
  const tries = [...(screen ? longer.slice(0, 1) : []), last, ...longer.reverse()];
  const fits = tries.find((address) => {
    const [first, ...more] = fitting(all, address);
    return first?.path === path && more.length === 0;
  });
  return fits ?? path;
}

/** Which line of its text a box or an arrow stands in. */
export type Lines = ReadonlyMap<Box | Arrow, number>;

/** What is wrong with a text, and in which line. */
export class Wrong extends Error {
  readonly line: number;

  constructor(line: number, what: string) {
    super(`line ${line}: ${what}`);
    this.line = line;
  }
}

/** Runs `act` for a box or an arrow. When that fails, the error names its line. */
type Guard = <T>(part: Box | Arrow, act: () => T) => T;

/**
 * Looks up every address in a drawing. `write` puts them back, whole, wherever the boxes
 * are by then.
 */
function hold(drawing: Drawing, guard: Guard): { over: Map<Box, Box>; write: () => void } {
  const all = spots(drawing);
  const look = (address: string | undefined, from: Box): Box | undefined => {
    const found = address === undefined ? undefined : find(all, address).box;
    if (found === from) {
      throw new Error(`no other box is called "${address}"`);
    }
    return found;
  };
  const boxes = all.map(({ box }) =>
    guard(box, () => ({
      box,
      over: look(box.over, box),
      same: look(box.same, box),
      near: (box.near ?? []).map((near) => ({ ...near, box: look(near.to, box) ?? box })),
    })),
  );
  const arrows = drawing.arrows.map((arrow) =>
    guard(arrow, () => ({
      arrow,
      from: find(all, arrow.from).box,
      to: find(all, arrow.to).box,
    })),
  );

  const write = (): void => {
    const paths = new Map(spots(drawing).map((spot) => [spot.box, spot.path]));
    const whole = (to: Box, from: Box): string => {
      const path = paths.get(to);
      if (path === undefined) {
        throw new Error(`"${from.name}" still needs "${to.name}", which is gone`);
      }
      return path;
    };
    for (const { box, over, same, near } of boxes.filter((held) => paths.has(held.box))) {
      guard(box, () => {
        Object.assign(box, over && { over: whole(over, box) }, same && { same: whole(same, box) });
        if (near.length > 0) {
          box.near = near.map(({ box: to, ...place }) => ({ ...place, to: whole(to, box) }));
        }
      });
    }
    // An arrow goes with the box it starts from or ends at.
    drawing.arrows = arrows
      .filter(({ from, to }) => paths.has(from) && paths.has(to))
      .map(({ arrow, from, to }) =>
        Object.assign(arrow, { from: whole(from, to), to: whole(to, from) }),
      );
  };

  const over = new Map(boxes.flatMap((held) => (held.over ? [[held.box, held.over]] : [])));
  return { over, write };
}

/** Runs `act`, which moves or renames boxes, and keeps every arrow and address on its box. */
export function keeping(drawing: Drawing, act: () => void): void {
  const { write } = hold(drawing, (_part, run) => run());
  act();
  write();
}

/** Two neighbors can't have one name: no address could tell them apart. */
function checkNames(list: readonly Box[], guard: Guard): void {
  const seen = new Set<string>();
  for (const box of list) {
    guard(box, () => {
      const name = box.name.toLowerCase();
      if (seen.has(name)) {
        throw new Error(`"${box.name}" is already there, give one of them another name`);
      }
      seen.add(name);
    });
    checkNames(box.kids ?? [], guard);
  }
}

/** A part used again is the same part. What differs in it is up to the code. */
function checkSame(drawing: Drawing, guard: Guard): void {
  const all = spots(drawing);
  const visit = (box: Box, around: readonly Box[]): void => {
    guard(box, () => {
      if (around.includes(box)) {
        throw new Error(`"${box.name}" can't be a part of itself`);
      }
      if (box.same !== undefined && (box.kind ?? box.words ?? box.row ?? box.kids) !== undefined) {
        throw new Error(`"${box.name}" is a part used again, so it can't hold anything of its own`);
      }
      if (box.words !== undefined && box.kind === undefined) {
        throw new Error(`"${box.name}" says something, so it needs a kind, such as text or button`);
      }
    });
    const inside = box.same === undefined ? (box.kids ?? []) : [find(all, box.same).box];
    for (const kid of inside) {
      visit(kid, [...around, box]);
    }
  };
  for (const box of drawing.boxes) {
    visit(box, []);
  }
}

/** What lies over something becomes a direct part of its screen. */
function lift(drawing: Drawing, over: ReadonlyMap<Box, Box>, guard: Guard): void {
  const places = new Map(spots(drawing).map((spot) => [spot.box, spot]));
  const outermost = (box: Box): Box => {
    let spot = places.get(box);
    while (spot?.parent) {
      spot = spot.parent;
    }
    return spot?.box ?? box;
  };
  const screenOf = (box: Box, seen: ReadonlySet<Box>): Box => {
    const outer = outermost(box);
    const under = over.get(outer);
    if (!under) {
      return outer;
    }
    if (seen.has(outer)) {
      throw new Error(`"${outer.name}" can't lie over itself`);
    }
    return screenOf(under, new Set([...seen, outer]));
  };
  for (const [box, under] of over) {
    guard(box, () => {
      const [from, to] = [places.get(box), places.get(under)];
      const screen = screenOf(under, new Set());
      if (!from || !to || to.path === from.path || to.path.startsWith(`${from.path}.`)) {
        throw new Error(`"${box.name}" can't lie over itself`);
      }
      if (from.parent && screenOf(box, new Set()) !== screen) {
        throw new Error(`"${box.name}" can't lie over a box of another screen`);
      }
      screen.kids ??= [];
      if (from.list !== screen.kids) {
        from.list.splice(from.list.indexOf(box), 1);
        screen.kids.push(box);
      }
    });
  }
}

/** Orders lists of numbers like words: by the first one that differs, the shorter one first. */
function byRank(a: readonly number[], b: readonly number[]): number {
  const at = a.findIndex((value, index) => value !== b[index]);
  return at === -1 ? a.length - b.length : (a[at] ?? 0) - (b[at] ?? -1);
}

/** What lies over something comes after everything else, in the order of the boxes below it. */
function sortLifted(drawing: Drawing, over: ReadonlyMap<Box, Box>, guard: Guard): void {
  const all = spots(drawing);
  const places = new Map(all.map((spot, index) => [spot.box, { spot, index }]));
  /** The box that lies over something and holds this one, or is it. */
  const holder = (box: Box): Box | undefined => {
    let spot = places.get(box)?.spot;
    while (spot && !over.has(spot.box)) {
      spot = spot.parent;
    }
    return spot?.box;
  };
  const rank = (box: Box, trail: readonly Box[]): number[] => {
    const under = over.get(box);
    if (!under || trail.includes(box)) {
      throw new Error(`"${box.name}" can't lie over itself`);
    }
    const on = holder(under);
    const index = places.get(under)?.index ?? 0;
    return on ? [...rank(on, [...trail, box]), index] : [index];
  };
  const ranks = new Map([...over.keys()].map((box) => [box, guard(box, () => rank(box, []))]));
  const of = (box: Box): readonly number[] => ranks.get(box) ?? [];
  for (const screen of drawing.boxes) {
    const kids = screen.kids ?? [];
    const lifted = kids.filter((kid) => over.has(kid)).sort((a, b) => byRank(of(a), of(b)));
    if (lifted.length > 0) {
      screen.kids = [...kids.filter((kid) => !over.has(kid)), ...lifted];
    }
  }
}

/**
 * Puts a drawing in order that was just read: addresses become whole, and what lies over
 * something gets the one place it has in the tree. So every wording gives the same tree.
 */
export function settle(drawing: Drawing, lines: Lines = new Map()): Drawing {
  const guard: Guard = (part, act) => {
    try {
      return act();
    } catch (error) {
      throw new Wrong(lines.get(part) ?? 0, error instanceof Error ? error.message : String(error));
    }
  };
  checkNames(drawing.boxes, guard);
  const { over, write } = hold(drawing, guard);
  lift(drawing, over, guard);
  checkNames(drawing.boxes, guard);
  sortLifted(drawing, over, guard);
  write();
  checkSame(drawing, guard);
  return drawing;
}

const ORDER = [
  "name",
  "kind",
  "words",
  "row",
  "w",
  "h",
  "thick",
  "rest",
  "many",
  "scrolls",
  "over",
  "at",
  "near",
  "turned",
  "same",
  "state",
] as const;

/** The box with its facts in one fixed order: what gets saved and compared. */
export function tidy(box: Box): Box {
  const facts: Partial<Record<(typeof ORDER)[number] | "kids", unknown>> = {};
  for (const key of ORDER) {
    if (box[key] !== undefined) {
      facts[key] = box[key];
    }
  }
  if (box.near) {
    facts.near = box.near.map(({ side, to, by }) => ({ side, to, ...(by ? { by } : {}) }));
  }
  if (box.kids && box.kids.length > 0) {
    facts.kids = box.kids.map(tidy);
  }
  return facts as unknown as Box;
}

/** Whether two drawings say the same. The order of the arrows says nothing. */
export function equal(a: Drawing, b: Drawing): boolean {
  const [one, two] = [a, b].map(({ boxes, arrows }) => {
    const ends = arrows.map(({ from, to, does }) => `${from} -> ${to}: ${does}`);
    return JSON.stringify([boxes.map(tidy), ends.sort()]);
  });
  return one === two;
}
