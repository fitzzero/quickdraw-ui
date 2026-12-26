// Blocks: what a box is comes first, a state is a block of its own, and an arrow stands
// below the box it starts from.
import {
  type Arrow,
  type Box,
  type Drawing,
  type Facts,
  KINDS,
  settle,
  short,
  spots,
} from "./tree";
import {
  bare,
  checkName,
  closeTo,
  head,
  isKind,
  lines,
  naming,
  onLine,
  places,
  quote,
  readShared,
  SHARED,
  sizes,
  split,
  take,
  unknown,
} from "./words";

/** The whole wording on one page. */
export const PAGE = `One line is one box, except lines that start with "state", "over it" or "->".
 1 box           box Name: fact, fact. What it is comes first, then its name, then the facts in any order
 2 inside        lines indented below a box are inside it. In an address a dot says so: Home.Sidebar
 3 screen        screen Home: 1280 x 800
 4 side by side  what is inside goes from left to right. Without it, from top to bottom
 5 kind          title, text, picture, button, link, field, switch, 3D model,
                 service, database, files, queue, job, external
 6 words         button Save "Save changes" is what the screen says. button "Save" has it as its name too
 7 size          280 wide, 64 high, 12 thick (a solid slab). takes the rest: all the room the others leave.
                 With less room a box shrinks. Without a size it is as big as what is inside
 8 each          each Message, each service Vint: one is drawn, any number can be there
 9 state         a line "state empty": what is indented below it is there only in that state of the box around
10 scrolls       it can hold more than fits
11 over it       a line "over it": what is indented below it lies on the box around and takes no room
12 place         middle, left, right, top, bottom, top left. turned 30 left. 400 behind Home,
                 in front of Home, right of Home, left of Home, above Home, below Home
13 use           use Home.Sidebar: the same part once more. use Home.Sidebar as Drawer: under another name
14 arrow         below the box it starts from: -> Confirm: opens. What stands behind the colon is free
A name has no . : , or quotes in it and is used once among neighbors. Where it fits two boxes, use the address.
If one of the two is inside the other, the name alone means the outer one.
`;

const FLAGS = new Map<string, Facts>([
  ["side by side", { row: true }],
  ["takes the rest", { rest: true }],
]);

/** One example of everything a line can start with. */
export const FIRST = [
  "box",
  ...KINDS,
  "each",
  "use Home.Sidebar as Drawer",
  "state empty",
  "over it",
];

/** One example of every fact the reader knows. */
export const KNOWN = [...SHARED, ...FLAGS.keys()];

/** A box can leave out "box" behind "each", unless its name then reads like something else. */
function kindOf(box: Box): string {
  if (box.kind !== undefined || !box.many) {
    return `${box.kind ?? "box"} `;
  }
  const word = /^(3D model|[a-z]+)(?= |$)/.exec(box.name)?.[1] ?? "";
  const clear = box.words !== box.name && !isKind(word) && !["box", "use"].includes(word);
  return clear ? "" : "box ";
}

export function write(drawing: Drawing): string {
  const all = spots(drawing);
  const paths = new Map(all.map((spot) => [spot.box, spot.path]));
  const shorten = (path: string): string => short(all, path);
  const out: string[] = [];
  const put = (depth: number, text: string): void => {
    out.push("  ".repeat(depth) + text);
  };

  /** What a line says before its colon. */
  const first = (box: Box): string => {
    const each = box.many ? "each " : "";
    if (box.same !== undefined) {
      const as = box.same.split(".").at(-1) === box.name ? "" : ` as ${box.name}`;
      return `${each}use ${short(all, box.same, true)}${as}`;
    }
    const words = box.words === undefined || box.words === box.name ? "" : ` ${quote(box.words)}`;
    return each + kindOf(box) + naming(box) + words;
  };

  const line = (box: Box, depth: number): void => {
    const about = [
      ...sizes(box),
      ...(box.row ? ["side by side"] : []),
      ...(box.rest ? ["takes the rest"] : []),
      ...(box.scrolls ? ["scrolls"] : []),
      ...places(box, shorten),
    ];
    put(depth, first(box) + (about.length > 0 ? `: ${about.join(", ")}` : ""));
    for (const { from, to, does } of drawing.arrows) {
      if (from === paths.get(box)) {
        put(depth + 1, `-> ${shorten(to)}${does === "" ? "" : `: ${does}`}`);
      }
    }
    group(
      (box.kids ?? []).filter((kid) => kid.over === undefined),
      depth + 1,
    );
    const on = all.filter((spot) => spot.box.over === paths.get(box)).map((spot) => spot.box);
    if (on.length > 0) {
      put(depth + 1, "over it");
      group(on, depth + 2);
    }
  };

  /** Neighbors in the same state share one line that names it. */
  const group = (list: readonly Box[], depth: number): void => {
    let state: string | undefined;
    for (const box of list) {
      if (box.state !== undefined && box.state !== state) {
        put(depth, `state ${box.state}`);
      }
      state = box.state;
      line(box, state === undefined ? depth : depth + 1);
    }
  };

  for (const box of drawing.boxes) {
    if (box.kind === "screen" && out.length > 0) {
      out.push("");
    }
    group([box], 0);
  }
  return `${out.join("\n")}\n`;
}

/** Reads one fact. */
export function readFact(text: string): Facts {
  const fact = FLAGS.get(text) ?? readShared(text);
  if (!fact) {
    throw unknown(text, KNOWN);
  }
  return fact;
}

/** `Name "words"`, or only one of them. */
function readName(text: string): { name: string; words?: string } {
  const [, name = text, words] = /^([^"]*?) ?(?:"([^"]*)")?$/.exec(text) ?? [];
  return words === undefined ? { name } : { name: name === "" ? words : name, words };
}

/** What a line says before its colon. */
function readFirst(text: string): Box {
  const many = text.startsWith("each ");
  const rest = many ? text.slice("each ".length) : text;
  const each = many ? { many } : {};
  const [, same, as] = /^use (.+?)(?: as (.+))?$/.exec(rest) ?? [];
  if (same !== undefined) {
    const address = bare(same);
    return { name: bare(as ?? address.split(".").at(-1) ?? ""), same: address, ...each };
  }
  const [, word = "", named = ""] = /^(3D model|[a-z]+)(?: (.+))?$/.exec(rest) ?? [];
  if (isKind(word)) {
    return { ...readName(named), kind: word, ...each };
  }
  if (word === "box") {
    return { ...readName(named), ...each };
  }
  if (!many) {
    throw unknown(rest.split(" ")[0] ?? "", FIRST);
  }
  return { ...readName(rest), ...each };
}

/** Something a line can be indented below: a box, a state, or "over it". */
interface Open {
  readonly depth: number;
  readonly box?: Box;
  readonly state?: string;
  readonly under?: Box;
}

class Reader {
  readonly drawing: Drawing = { title: "", boxes: [], arrows: [] };
  readonly where = new Map<Box | Arrow, number>();
  private readonly open: Open[] = [];
  private readonly lifted: { box: Box; under: Box }[] = [];
  private readonly screens = new Map<Box, Box>();
  private readonly starts = new Map<Arrow, Box>();

  read(line: number, depth: number, text: string): void {
    closeTo(this.open, depth);
    const [first, about] = head(text);
    const last = this.open.at(-1);
    if (first.startsWith("->")) {
      this.arrow(line, { from: "", to: bare(first.slice(2).trim()), does: about });
    } else if (first === "over it" && about === "") {
      if (!last?.box) {
        throw new Error("over what? This stands inside a box");
      }
      this.open.push({ depth, under: last.box });
    } else if (first.startsWith("state ") && about === "") {
      if (last?.state !== undefined) {
        throw new Error("a box can only be in one state");
      }
      const state = bare(first.slice("state ".length));
      checkName(state);
      this.open.push({ depth, state });
    } else {
      this.box(line, depth, first, about);
    }
  }

  private arrow(line: number, arrow: Arrow): void {
    const from = this.open.at(-1)?.box;
    if (!from) {
      throw new Error("an arrow stands below the box it starts from");
    }
    this.drawing.arrows.push(arrow);
    this.starts.set(arrow, from);
    this.where.set(arrow, line);
  }

  private box(line: number, depth: number, first: string, about: string): void {
    const box = readFirst(first);
    checkName(box.name, box.words);
    for (const fact of split(about)) {
      take(box, readFact(fact), fact);
    }
    const around = [...this.open].reverse();
    const holder = around.find((one) => one.state === undefined);
    const [last] = around;
    if (last?.state !== undefined) {
      box.state = last.state;
    }
    if (holder?.under) {
      this.lifted.push({ box, under: holder.under });
    } else {
      (holder?.box ? (holder.box.kids ??= []) : this.drawing.boxes).push(box);
    }
    const inside = holder?.box ?? holder?.under;
    this.screens.set(box, inside ? (this.screens.get(inside) ?? inside) : box);
    this.open.push({ depth, box });
    this.where.set(box, line);
  }

  /** What lies over a box goes to its screen, and every arrow gets its start. */
  finish(): Drawing {
    for (const { box, under } of this.lifted) {
      const screen = this.screens.get(under) ?? under;
      (screen.kids ??= []).push(box);
    }
    const paths = new Map(spots(this.drawing).map((spot) => [spot.box, spot.path]));
    for (const { box, under } of this.lifted) {
      box.over = paths.get(under) ?? under.name;
    }
    for (const [arrow, from] of this.starts) {
      arrow.from = paths.get(from) ?? from.name;
    }
    return settle(this.drawing, this.where);
  }
}

export function read(text: string): Drawing {
  const reader = new Reader();
  for (const { line, depth, text: said } of lines(text)) {
    onLine(line, () => {
      reader.read(line, depth, said);
    });
  }
  return reader.finish();
}
