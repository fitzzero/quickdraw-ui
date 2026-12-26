// The same tree as the HTML that a web developer would write by hand. What HTML has no word
// for goes into data attributes.
import type { Part, Said } from "./compare";
import { type Blocks, type Mark, mend } from "./mend";
import { type Box, type Drawing, type Kind, type Side, short, type Spot, spots } from "./tree";

const TAGS = new Map<Kind | undefined, string>([
  ["screen", "main"],
  ["title", "h2"],
  ["text", "p"],
  ["picture", "img"],
  ["button", "button"],
  ["link", "a"],
  ["field", "input"],
  ["switch", "input"],
  ["3D model", "model-viewer"],
]);
/** Elements that hold nothing, so they have no end. */
const EMPTY = new Set(["img", "input"]);

type Attribute = readonly [name: string, value?: string];

export interface Element {
  readonly tag: string;
  readonly attributes: Attribute[];
  text: string;
  readonly kids: Element[];
}

const escape = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const unescape = (text: string): string =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");

/** How a box stands among its neighbors, or on the box it covers. */
function place(box: Box, inRow: boolean): string[] {
  const words = box.at?.split(" ") ?? [];
  const middle = words.includes("middle");
  if (box.over !== undefined) {
    const edges = words.filter((word) => word !== "middle").map((word) => `${word}:0`);
    const all = middle || (words.length === 0 && !box.near) ? ["inset:0", "margin:auto"] : edges;
    return ["position:absolute", ...all, "z-index:10"];
  }
  const [end, along] = inRow ? ["bottom", "right"] : ["right", "bottom"];
  const across = middle ? "center" : words.includes(end) ? "flex-end" : "flex-start";
  return [
    ...(words.length === 0 || (words.length === 1 && words[0] === along)
      ? []
      : [`align-self:${across}`]),
    ...(words.includes(along) ? [`margin-${inRow ? "left" : "top"}:auto`] : []),
  ];
}

const DEPTH = new Map<Side, number>([
  ["behind", -1],
  ["in front of", 1],
]);
const MARGINS = new Map<Side, string>([
  ["right of", "margin-left"],
  ["left of", "margin-right"],
  ["below", "margin-top"],
  ["above", "margin-bottom"],
]);

/** The distance to another box: a step back or forward, or a margin. And how it's turned. */
function steps({ near = [], turned }: Box): string[] {
  const given = near.flatMap(({ side, by }) => (by === undefined ? [] : [{ side, by }]));
  const margins = given.flatMap(({ side, by }) =>
    MARGINS.has(side) ? [`${MARGINS.get(side)}:${by}px`] : [],
  );
  const moves = given.flatMap(({ side, by }) =>
    DEPTH.has(side) ? [`translateZ(${(DEPTH.get(side) ?? 0) * by}px)`] : [],
  );
  // Above zero CSS turns the front to the right.
  const turns = turned === undefined ? [] : [`rotateY(${-turned}deg)`];
  const all = [...moves, ...turns].join(" ");
  return all === "" ? margins : [...margins, `transform:${all}`];
}

function style(box: Box, inRow: boolean, covered: boolean): string {
  const flow = (box.kids ?? []).some((kid) => kid.over === undefined);
  return [
    ...(box.w === undefined ? [] : [`width:${box.w}px`]),
    ...(box.h === undefined ? [] : [`height:${box.h}px`]),
    ...(box.rest ? ["flex:1"] : []),
    ...(flow ? ["display:flex", box.row ? "flex-wrap:wrap" : "flex-direction:column"] : []),
    ...(box.scrolls ? ["overflow:auto"] : []),
    ...(covered && box.over === undefined ? ["position:relative"] : []),
    ...place(box, inRow),
    ...steps(box),
  ].join(";");
}

const WORDS = new Map<Kind | undefined, string>([
  ["field", "placeholder"],
  ["picture", "alt"],
  ["switch", "aria-label"],
  ["3D model", "alt"],
]);

/** The facts that HTML has words of its own for. */
function own(box: Box, looks: string): Attribute[] {
  const words = WORDS.get(box.kind);
  const isSwitch = box.kind === "switch";
  return [
    ...(isSwitch ? [["type", "checkbox"] as const, ["role", "switch"] as const] : []),
    ["data-name", box.name],
    ...(looks === "" ? [] : [["style", looks] as const]),
    ...(box.kind !== undefined && !TAGS.has(box.kind) ? [["class", box.kind] as const] : []),
    ...(words === undefined || box.words === undefined ? [] : [[words, box.words] as const]),
  ];
}

/** The facts that it has no word for. */
function made(box: Box, all: readonly Spot[]): Attribute[] {
  // A distance in depth is in the style already.
  const near = (box.near ?? []).filter(({ side, by }) => by === undefined || !DEPTH.has(side));
  return [
    ...(box.many ? [["data-repeat"] as const] : []),
    ...(box.state === undefined ? [] : [["data-state", box.state] as const]),
    ...(box.same === undefined ? [] : [["data-same-as", short(all, box.same, true)] as const]),
    ...(box.thick === undefined ? [] : [["data-thickness", `${box.thick}px`] as const]),
    ...near.map(({ side, to }) => [`data-${side.replace(/ /g, "-")}`, short(all, to)] as const),
  ];
}

/** The arrows that start at a box. A link that has only one is a real link. */
function starts(
  box: Box,
  path: string | undefined,
  drawing: Drawing,
  all: readonly Spot[],
): Attribute[] {
  const [first, ...more] = drawing.arrows.filter(({ from }) => from === path);
  if (!first) {
    return [];
  }
  if (box.kind === "link" && more.length === 0) {
    const title = first.does === "" ? [] : [["title", first.does] as const];
    return [["href", `#${short(all, first.to)}`], ...title];
  }
  const list = [first, ...more].map(({ to, does }) => `${short(all, to)}: ${does}`);
  return [["data-arrows", list.join("; ")]];
}

/** The drawing as elements. What lies over a box stands inside it. */
export function elements(drawing: Drawing): Element[] {
  const all = spots(drawing);
  const paths = new Map(all.map((spot) => [spot.box, spot.path]));
  const element = (box: Box, inRow: boolean): Element => {
    const path = paths.get(box);
    const on = all.filter((spot) => spot.box.over === path).map((spot) => spot.box);
    const flow = (box.kids ?? []).filter((kid) => kid.over === undefined);
    const tag = TAGS.get(box.kind) ?? "div";
    if (EMPTY.has(tag) && flow.length + on.length > 0) {
      throw new Error(`HTML can't put anything inside "${box.name}"`);
    }
    return {
      tag,
      attributes: [
        ...own(box, style(box, inRow, on.length > 0)),
        ...made(box, all),
        ...starts(box, path, drawing, all),
      ],
      text: WORDS.has(box.kind) ? "" : (box.words ?? ""),
      kids: [
        ...flow.map((kid) => element(kid, box.row === true)),
        ...on.map((kid) => element(kid, false)),
      ],
    };
  };
  return drawing.boxes.map((box) => element(box, false));
}

/** Writes elements, one a line, and what is inside indented. */
export function print(list: readonly Element[], depth = 0): string {
  const pad = "  ".repeat(depth);
  return list
    .map(({ tag, attributes, text, kids }) => {
      const about = attributes.map(([name, value]) =>
        value === undefined ? ` ${name}` : ` ${name}="${escape(value)}"`,
      );
      const open = `${pad}<${tag}${about.join("")}>`;
      if (EMPTY.has(tag)) {
        return `${open}\n`;
      }
      if (kids.length === 0) {
        return `${open}${escape(text)}</${tag}>\n`;
      }
      const first = text === "" ? "" : `${pad}  ${escape(text)}\n`;
      return `${open}\n${first}${print(kids, depth + 1)}${pad}</${tag}>\n`;
    })
    .join("");
}

export const write = (drawing: Drawing): string => print(elements(drawing));

const TOKEN =
  /<!--[\s\S]*?-->|<\/\s*([\w-]+)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|([^<]+|<)/g;
const ATTRIBUTE = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

function readAttributes(text: string): Attribute[] {
  return [...text.matchAll(ATTRIBUTE)].map(([, name = "", double, single, plain]) => {
    const value = double ?? single ?? plain;
    return value === undefined ? [name] : [name, unescape(value)];
  });
}

interface Parsed {
  readonly list: Element[];
  /** How many pieces belong nowhere. */
  readonly lost: number;
  /** How many elements don't end where they should. */
  readonly loose: number;
}

function parseTags(html: string): Parsed {
  const root: Element = { tag: "", attributes: [], text: "", kids: [] };
  const open = [root];
  let [lost, loose] = [0, 0];
  for (const [, end, tag, attributes = "", closed, text = ""] of html.matchAll(TOKEN)) {
    const around = open.at(-1) ?? root;
    if (tag !== undefined) {
      const name = tag.toLowerCase();
      const next: Element = {
        tag: name,
        attributes: readAttributes(attributes),
        text: "",
        kids: [],
      };
      around.kids.push(next);
      if (closed !== "/" && !EMPTY.has(name)) {
        open.push(next);
      }
    } else if (end !== undefined) {
      const at = open.map((one) => one.tag).lastIndexOf(end.toLowerCase());
      if (at > 0) {
        loose += open.splice(at).length - 1;
      } else {
        [lost, loose] = [lost + 1, loose + 1];
      }
    } else if (text.trim() !== "") {
      lost += around === root ? 1 : 0;
      around.text = [around.text, unescape(text.trim())].filter(Boolean).join(" ");
    }
  }
  return { list: root.kids, lost, loose: loose + open.length - 1 };
}

const TAGS_IN: Blocks = {
  marksIn: (row) =>
    [...row.matchAll(TOKEN)].flatMap(({ 0: text, 1: end, 2: tag, 4: closed, index }): Mark[] => {
      if (tag !== undefined && closed !== "/" && !EMPTY.has(tag.toLowerCase())) {
        return [{ at: index, text, end: `</${tag}>` }];
      }
      return end === undefined ? [] : [{ at: index, text }];
    }),
  between: () => "",
  goesOn: () => false,
};

/** Reads HTML into elements. Where tags don't match, the indentation says what belongs where. */
export function parse(html: string): Parsed {
  const plain = parseTags(html);
  if (plain.loose === 0) {
    return plain;
  }
  const mended = mend(html, TAGS_IN);
  const other = parseTags(mended.text);
  return other.loose < plain.loose ? { ...other, lost: other.lost + mended.lost } : plain;
}

/** The arrows that an element starts, and its other attributes. */
function arrowsOf(attributes: readonly Attribute[]): { ends: string[]; rest: Attribute[] } {
  const value = (name: string): string | undefined => attributes.find(([one]) => one === name)?.[1];
  const href = value("href");
  const list =
    value("data-arrows")
      ?.split(/\s*;\s*/)
      .filter(Boolean) ?? [];
  const link = href === undefined ? [] : [`${href.replace(/^#/, "")}: ${value("title") ?? ""}`];
  const names = ["data-arrows", ...(href === undefined ? [] : ["href", "title"])];
  return { ends: [...list, ...link], rest: attributes.filter(([name]) => !names.includes(name)) };
}

/** Two ways to say what a flex box does without being told. */
const USUAL = ["flex-wrap:wrap", "flex-direction:row"];

/** A style without what says nothing: the order of its rules, spaces, and the usual. */
const plain = (rules: string): string =>
  rules
    .split(";")
    .map((rule) => rule.trim().replace(/\s*:\s*/, ":"))
    .filter((rule) => rule !== "" && !USUAL.includes(rule))
    .sort()
    .join(";");

/** What an HTML text says. The order of attributes says nothing. */
export function read(text: string): Said {
  const { list, lost } = parse(text);
  const arrows: { name: string; path: string; end: string }[] = [];
  const names = new Map<string, number>();
  const part = ({ tag, attributes, text: words, kids }: Element, around: string): Part => {
    const { ends, rest } = arrowsOf(attributes);
    const name = rest.find(([one]) => one === "data-name")?.[1] ?? tag;
    const path = around === "" ? name : `${around}.${name}`;
    names.set(name, (names.get(name) ?? 0) + 1);
    arrows.push(...ends.map((end) => ({ name, path, end })));
    const facts = rest
      .filter(([one]) => one !== "data-name")
      .map(([one, value = ""]) => `${one}=${one === "style" ? plain(value) : value}`);
    return {
      name,
      facts: [tag, ...facts.sort(), words].join(" "),
      kids: kids.map((kid) => part(kid, path)),
    };
  };
  const parts = list.map((one) => part(one, ""));
  // An arrow stands in its box. The name is enough where no other box has it.
  const from = ({ name, path }: { name: string; path: string }): string =>
    names.get(name) === 1 ? name : path;
  return { parts, arrows: arrows.map((arrow) => `${from(arrow)} -> ${arrow.end}`), lost };
}
