// What somebody sees who only has one text: from JSON, from HTML, and from today's form.
// Nothing here looks at the tree, so it can't repeat a mistake that was made there.
import type { Part } from "../compare";
import { type Element, parse } from "../html";
import * as today from "../today";

export interface Thing {
  readonly name: string;
  around?: Thing | undefined;
  /** What stands inside, in order. What lies on top is apart. */
  readonly inside: Thing[];
  readonly onTop: Thing[];
  /** Whether what is inside stands from left to right. */
  row?: boolean;
  kind?: string;
  words?: string;
  w?: number;
  h?: number;
  grows?: boolean;
  /** Whether only a group without a name is directly inside, and the boxes are in there. */
  grouped?: boolean;
  many?: boolean;
  state?: string;
  scrolls?: boolean;
  covers?: Thing;
  same?: Thing | undefined;
  /** How far away it is. */
  far?: number;
  turned?: "left" | "right";
  thick?: number;
}

export interface Sheet {
  readonly things: readonly Thing[];
  readonly arrows: readonly (readonly [from: Thing, to: Thing])[];
}

const thing = (name: string): Thing => ({ name, inside: [], onTop: [] });

interface Entry {
  readonly id: string;
  readonly type: string;
  readonly name?: string;
  readonly text?: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly parent?: string;
  readonly over?: string;
  readonly near?: readonly { side: string; to: string; by?: number }[];
  readonly depth?: number;
  readonly turned?: { degrees: number; to: "left" | "right" };
  readonly repeat?: boolean;
  readonly scrolls?: boolean;
  readonly state?: string;
  readonly sameAs?: string;
  readonly from?: string;
  readonly to?: string;
}

/** What JSON says. Which way boxes stand only follows from their places. */
export function fromJson(text: string): Sheet {
  const all = JSON.parse(text) as Entry[];
  const boxes = all.filter(({ type }) => type !== "arrow");
  const things = new Map(boxes.map(({ id, name = "" }) => [id, thing(name)]));
  const of = (id: string | undefined): Thing | undefined => things.get(id ?? "");
  for (const entry of boxes) {
    const own = of(entry.id) ?? thing("");
    const around = of(entry.parent);
    const behind = entry.near?.find(({ side, by }) => side === "behind" && by !== undefined);
    Object.assign(own, {
      around,
      kind: entry.type,
      words: entry.text,
      many: entry.repeat,
      state: entry.state,
      scrolls: entry.scrolls,
      covers: of(entry.over),
      same: of(entry.sameAs),
      far: behind?.by,
      turned: entry.turned?.to,
      thick: entry.depth,
    });
    (entry.over === undefined ? around?.inside : of(entry.over)?.onTop)?.push(own);
  }
  for (const own of things.values()) {
    const [a, b] = own.inside.map((kid) => boxes.find(({ id }) => things.get(id) === kid));
    own.row = a !== undefined && b !== undefined && b.x >= a.x + a.w;
  }
  const arrows = all.flatMap(({ from, to }) => {
    const [a, b] = [of(from), of(to)];
    return a && b ? [[a, b] as const] : [];
  });
  return { things: [...things.values()], arrows };
}

/** The thing that an address means: the names have to be around each other in this order. */
function meant(things: readonly Thing[], address: string): Thing | undefined {
  const names = address.split(".");
  const last = names.pop();
  const fits = things.filter((one) => {
    const left = [...names];
    for (let around = one.around; around; around = around.around) {
      if (around.name === left.at(-1)) {
        left.pop();
      }
    }
    return one.name === last && left.length === 0;
  });
  const depth = (one: Thing): number => (one.around ? 1 + depth(one.around) : 0);
  return [...fits].sort((a, b) => depth(a) - depth(b))[0];
}

const TAGS: Readonly<Record<string, string>> = {
  main: "screen",
  h2: "title",
  p: "text",
  img: "picture",
  button: "button",
  a: "link",
  "model-viewer": "3D model",
};

type Values = ReadonlyMap<string, string>;

const number = (text: string | undefined): number | undefined =>
  text === undefined ? undefined : Number.parseInt(text, 10);

/** What an element says about itself with its style. */
function looks(style: Values): Partial<Thing> {
  const transform = style.get("transform") ?? "";
  // Positive angles turn the right edge away, so the front looks to the right.
  const angle = /rotateY\((-?)\d+deg\)/.exec(transform)?.[1];
  return {
    row: style.get("display") === "flex" && style.get("flex-direction") !== "column",
    w: number(style.get("width")),
    h: number(style.get("height")),
    grows: style.get("flex") === "1",
    scrolls: style.get("overflow") === "auto",
    far: number(/translateZ\(-(\d+)px\)/.exec(transform)?.[1]),
    ...(angle === undefined ? {} : { turned: angle === "-" ? "left" : "right" }),
  };
}

/** What it says with its tag, its text and its other attributes. */
function saysOf({ tag, text }: Element, value: Values): Partial<Thing> {
  const input = value.get("role") === "switch" ? "switch" : "field";
  const said = value.get("placeholder") ?? value.get("alt") ?? value.get("aria-label");
  return {
    kind: tag === "input" ? input : (TAGS[tag] ?? value.get("class") ?? "box"),
    words: said ?? (text === "" ? undefined : text),
    many: value.has("data-repeat"),
    state: value.get("data-state"),
    thick: number(value.get("data-thickness")),
  };
}

/** What HTML says, by the rules of CSS. */
export function fromHtml(text: string): Sheet {
  const things: Thing[] = [];
  const arrows: (readonly [Thing, Thing])[] = [];
  // An address can only be looked up when everything is there.
  const later: (() => void)[] = [];
  const visit = (element: Element, around: Thing | undefined): void => {
    const value: Values = new Map(element.attributes.map(([name, one = ""]) => [name, one]));
    const rules = (value.get("style") ?? "").split(";").map((rule) => rule.split(":"));
    const style: Values = new Map(rules.map(([name = "", one = ""]) => [name, one]));
    const top = style.get("position") === "absolute";
    const own = thing(value.get("data-name") ?? "");
    Object.assign(own, { around }, looks(style), saysOf(element, value), top && { covers: around });
    things.push(own);
    (top ? around?.onTop : around?.inside)?.push(own);
    later.push(() => {
      own.same = meant(things, value.get("data-same-as") ?? "");
      const list = (value.get("data-arrows") ?? "").split("; ").map((end) => end.split(": ")[0]);
      for (const end of [...list, value.get("href")?.slice(1)]) {
        const to = meant(things, end ?? "");
        arrows.push(...(to ? [[own, to] as const] : []));
      }
    });
    for (const kid of element.kids) {
      visit(kid, own);
    }
  };
  for (const element of parse(text).list) {
    visit(element, undefined);
  }
  for (const act of later) {
    act();
  }
  return { things, arrows };
}

/** What today's form says. Its arrows only have names, not addresses. */
export function fromToday(text: string): Sheet {
  const { parts, arrows } = today.read(text);
  const things: Thing[] = [];
  const visit = ({ name, facts, kids }: Part, around: Thing | undefined): void => {
    const own = thing(name);
    const [group, ...more] = kids;
    const row = group !== undefined && more.length === 0 && group.name === "(row)";
    const [, w, h] = /(\d+)x(\d+)/.exec(facts) ?? [];
    const size = number(/(?:^| )(\d+)(?: |$)/.exec(facts)?.[1]);
    Object.assign(own, {
      around,
      row,
      grouped: row,
      grows: facts.split(" ").includes("fill"),
      w: number(w) ?? (around?.row ? size : undefined),
      h: number(h) ?? (around?.row ? undefined : size),
    });
    things.push(own);
    around?.inside.push(own);
    for (const kid of row ? group.kids : kids) {
      visit(kid, own);
    }
  };
  for (const part of parts) {
    visit(part, undefined);
  }
  // The list of arrows also names boxes that aren't drawn.
  const named = (name: string): Thing => {
    const found = things.find((one) => one.name === name) ?? thing(name);
    things.push(...(things.includes(found) ? [] : [found]));
    return found;
  };
  return {
    things,
    arrows: arrows.map((arrow) => {
      const [from = "", to = ""] = arrow.split(/ -> |: /);
      return [named(from), named(to)] as const;
    }),
  };
}
