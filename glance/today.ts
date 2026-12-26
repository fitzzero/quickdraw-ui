// Today's form: what the language was before this test. What it has no word for is left out.
import type { Ask, Question } from "./ask";
import type { Change } from "./change";
import type { Part, Said } from "./compare";
import { ARROWS, isUsual, showsAll } from "./form";
import { type Box, type Drawing, find, spots } from "./tree";

const TONES = ["ink", "accent", "soft", "mute", "ok", "warn", "agent"];

/** What stands behind a name: a size, the rest, a tone, a lift. */
const isMark = (word: string): boolean => /^(\d+|\^\d|fill)$/.test(word) || TONES.includes(word);
const isGroup = (name: string): boolean => name === "row" || name === "col";

/** A name that would read like something else stands in quotes. */
function naming(name: string): string {
  const last = name.split(" ").at(-1) ?? "";
  return isGroup(name) || (last !== name && isMark(last)) ? `"${name}"` : name;
}

const last = (path: string): string => path.split(".").at(-1) ?? path;

/** What a list draws in its own place. */
const usual = (box: Box): Box[] =>
  (box.kids ?? []).filter((kid) => kid.over === undefined && isUsual(kid));

export function write(drawing: Drawing): string {
  const all = spots(drawing);
  const out: string[] = [];
  const put = (depth: number, text: string): void => {
    out.push("  ".repeat(depth) + text);
  };
  const inside = (box: Box, depth: number): void => {
    const kids = usual(box);
    if (box.row && kids.length > 0) {
      put(depth, "row fill");
    }
    for (const kid of kids) {
      line(kid, box.row ? depth + 1 : depth, box.row === true);
    }
  };
  // The one number is a height in a column and a width in a row.
  const line = (box: Box, depth: number, inRow: boolean): void => {
    const size = box.rest ? "fill" : inRow ? box.w : box.h;
    const tone = box.kind === "title" ? "ink" : undefined;
    put(depth, [naming(box.name), size, tone].filter((word) => word !== undefined).join(" "));
    inside(box, depth + 1);
  };
  const frame = (box: Box): void => {
    out.push("");
    put(0, `frame ${naming(box.name)} ${box.w ?? 440}x${box.h ?? 300}`);
    inside(box, 1);
  };

  let framed = false;
  for (const box of drawing.boxes) {
    const lone = box.kind !== "screen" && box.kids === undefined;
    if (lone) {
      out.push(...(framed ? [""] : []));
      line(box, 0, false);
    } else {
      frame(box);
    }
    framed = !lone;
    // What lies over a page gets a frame beside it.
    for (const { box: on, path } of all) {
      if (on.over !== undefined && path.startsWith(`${box.name}.`)) {
        frame(on);
        framed = true;
      }
    }
  }
  const arrows = drawing.arrows.map(({ from, to, does }) => {
    const ends = `${naming(last(from))} -> ${naming(last(to))}`;
    return does === "" ? ends : `${ends}: ${does}`;
  });
  const blank = arrows.length > 0 ? [""] : [];
  return `${[...out, ...blank, ...arrows].join("\n").trimStart()}\n`;
}

/** Name and facts of a line that isn't an arrow. */
function readLine(text: string): { name: string; facts: string } {
  const [, frame, size = ""] = /^frame (.+?)(?: (\d+x\d+))?$/.exec(text) ?? [];
  if (frame !== undefined) {
    return { name: frame.replace(/^"(.*)"$/, "$1"), facts: `frame ${size}` };
  }
  const [, quoted, rest = ""] = /^"([^"]*)" ?(.*)$/.exec(text) ?? [];
  const words = (quoted === undefined ? text : rest).split(/\s+/).filter(Boolean);
  const marks: string[] = [];
  while (words.length > (quoted === undefined ? 1 : 0) && isMark(words.at(-1) ?? "")) {
    marks.push(words.pop() ?? "");
  }
  const name = quoted ?? words.join(" ");
  const group = quoted === undefined && isGroup(name);
  // A group without a size takes the rest anyway.
  const facts = marks.filter((mark) => !group || mark !== "fill").sort();
  return { name: group ? `(${name})` : name, facts: facts.join(" ") };
}

/** What a text says. Every line says something here, so none is ever lost. */
export function read(text: string): Said {
  const parts: Part[] = [];
  const arrows: string[] = [];
  const open: { indent: number; kids: Part[] }[] = [{ indent: -1, kids: parts }];
  for (const raw of text.split("\n").filter((row) => row.trim() !== "")) {
    const arrow = /^(.+?)\s*->\s*([^:]+)(?::\s*(.*))?$/.exec(raw.trim());
    if (arrow) {
      const [from, to] = [arrow[1], arrow[2]].map((end = "") => end.trim().replace(/"/g, ""));
      arrows.push(`${from} -> ${to}: ${arrow[3] ?? ""}`);
      continue;
    }
    const indent = raw.length - raw.trimStart().length;
    while ((open.at(-1)?.indent ?? -1) >= indent) {
      open.pop();
    }
    const kids: Part[] = [];
    (open.at(-1)?.kids ?? parts).push({ ...readLine(raw.trim()), kids });
    open.push({ indent, kids });
  }
  return { parts, arrows, lost: 0 };
}

const KINDS: readonly Ask[] = ["inside", "twins", "next", "count", ...ARROWS, "size", "grows"];

/** Whether the one number stands there: a height in a column, a width in a row. */
function showsSize({ needs: [path = ""] }: Question, drawing: Drawing): boolean {
  const { box, parent } = find(spots(drawing), path);
  if (!parent || box.rest || box.over !== undefined) {
    return false;
  }
  return (parent.box.row ? box.w : box.h) !== undefined;
}

/** Whether a group without a name holds what is inside. Then only that is directly inside. */
const isGrouped = ({ needs: [path = ""] }: Question, drawing: Drawing): boolean =>
  find(spots(drawing), path).box.row === true;

/** Whether this form says enough to answer a question. */
export function asks(question: Question, drawing: Drawing): boolean {
  if (!KINDS.includes(question.ask)) {
    return false;
  }
  if ((question.ask === "count" || question.ask === "grows") && isGrouped(question, drawing)) {
    return false;
  }
  // The arrows are a list at the end, with those of boxes that aren't drawn.
  const shown = ARROWS.includes(question.ask) || showsAll(question, drawing);
  return shown && (question.ask !== "size" || showsSize(question, drawing));
}

/** Whether this form shows a change, and every box that the change names. */
export function makes({ kind, names, touched, there }: Change, drawing: Drawing): boolean {
  const next = structuredClone(drawing);
  there.make(next);
  const before = write(drawing);
  if (kind === "words" || kind === "state" || before === write(next)) {
    return false;
  }
  const { parts, arrows } = read(before);
  const inside = (list: readonly Part[]): string[] =>
    list.flatMap(({ name, kids }) => [name, ...inside(kids)]);
  const shown = new Set([...inside(parts), ...arrows.flatMap((arrow) => arrow.split(/ -> |: /))]);
  const isNew = (name: string): boolean =>
    touched.includes(name) && !spots(drawing).some(({ box }) => box.name === name);
  return names.every((name) => shown.has(name) || isNew(name));
}
