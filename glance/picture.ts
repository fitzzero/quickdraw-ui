// The usual state as a picture: boxes with their names, words in quotes, arrows as straight
// lines. What lies over a page stands beside it.
import { spawnSync } from "node:child_process";
import type { Ask, Question } from "./ask";
import { ARROWS, isUsual, showsAll } from "./form";
import { Layout, type Rect } from "./measure";
import { type Box, type Drawing, spots } from "./tree";

/** Claude shrinks a picture that is wider or higher than this. */
const LONGEST = 2576;
const MARGIN = 20;
const APART = 60;

type Point = readonly [x: number, y: number];

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const middle = ({ x, y, w, h }: Rect): Point => [x + w / 2, y + h / 2];
const holds = (a: Rect, b: Rect): boolean =>
  a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;

/** Everything that gets a frame of its own, as it looks in the usual state. */
function frames(drawing: Drawing): { frames: Box[]; paths: Map<Box, string> } {
  const paths = new Map<Box, string>();
  const copy = (box: Box, path: string): Box => {
    const { kids = [], ...facts } = box;
    const seen: Box = { ...facts };
    const usual = kids.filter((kid) => kid.over === undefined && isUsual(kid));
    if (usual.length > 0) {
      seen.kids = usual.map((kid) => copy(kid, `${path}.${kid.name}`));
    }
    paths.set(seen, path);
    return seen;
  };
  const found = drawing.boxes.flatMap((box) => [
    copy(box, box.name),
    ...(box.kids ?? [])
      .filter((kid) => kid.over !== undefined)
      .map((kid) => copy(kid, `${box.name}.${kid.name}`)),
  ]);
  return { frames: found, paths };
}

/** Puts the frames side by side, and goes on below when a line is full. */
function arrange(layout: Layout, list: readonly Box[]): { w: number; h: number } {
  let [x, y, line, widest] = [0, 0, 0, 0];
  for (const box of list) {
    const [w, h] = [layout.need(box, "w"), layout.need(box, "h")];
    if (x > 0 && x + w > LONGEST - MARGIN * 2) {
      [x, y, line] = [0, y + line + APART, 0];
    }
    layout.put(box, { x, y, w, h });
    [x, line, widest] = [x + w + APART, Math.max(line, h), Math.max(widest, x + w)];
  }
  return { w: widest, h: y + line };
}

/** Where the line from the middle of a box to `to` leaves the box. */
function edge(box: Rect, from: Point, to: Point): Point {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const sideways =
    dx === 0 ? 1 : (dx > 0 ? box.x + box.w - from[0] : from[0] - box.x) / Math.abs(dx);
  const upright =
    dy === 0 ? 1 : (dy > 0 ? box.y + box.h - from[1] : from[1] - box.y) / Math.abs(dy);
  const part = Math.min(sideways, upright, 1);
  return [from[0] + dx * part, from[1] + dy * part];
}

/** Both ends of an arrow. `nth` moves it aside, so that no two lie on each other. */
function ends(a: Rect, b: Rect, nth: number): readonly [Point, Point] {
  const [right, down] = [(((nth * 5) % 11) - 5) / 12, (((nth * 3) % 7) - 3) / 8];
  const aside = (box: Rect): Point => {
    const [x, y] = middle(box);
    return [x + (Math.min(box.w, 200) / 2) * right, y + (Math.min(box.h, 200) / 2) * down];
  };
  const [start, end] = [aside(a), aside(b)];
  if (holds(b, a)) {
    return [
      [start[0], a.y],
      [start[0], b.y],
    ];
  }
  if (holds(a, b)) {
    return [
      [end[0], a.y],
      [end[0], b.y],
    ];
  }
  return [edge(a, start, end), edge(b, end, start)];
}

function drawBox(box: Box, { x, y, w, h }: Rect): string {
  const full = (box.kids?.length ?? 0) > 0;
  const words = box.words === undefined || box.words === box.name ? "" : ` "${box.words}"`;
  const bare = ["title", "text", "link"].includes(box.kind ?? "");
  const round = box.kind === "button" ? 14 : 3;
  const text = `x="${x + 8}" y="${full ? y + 13 : y + h / 2 + 5}" font-size="${full ? 12 : 14}"`;
  const bold = box.kind === "title" ? ' font-weight="700"' : "";
  return [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}"`,
    ` fill="#fff" stroke="${bare ? "#ced4da" : "#343a40"}"/>`,
    `<text ${text}${bold}>${escape(box.name + words)}</text>`,
  ].join("");
}

function drawArrow(line: readonly [Point, Point], does: string, nth: number): string {
  const [[x1, y1], [x2, y2]] = line;
  const part = 0.3 + (nth % 5) * 0.06;
  const [x, y] = [x1 + (x2 - x1) * part, y1 + (y2 - y1) * part];
  return [
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`,
    ` stroke="#e8590c" stroke-width="1.5" marker-end="url(#a)"/>`,
    `<text x="${x}" y="${y}" font-size="11" fill="#c92a2a" text-anchor="middle"`,
    ` stroke="#fff" stroke-width="3" paint-order="stroke">${escape(does)}</text>`,
  ].join("");
}

/** The picture as SVG. */
export function write(drawing: Drawing): string {
  const { frames: list, paths } = frames(drawing);
  const layout = new Layout(spots(drawing), true);
  const size = arrange(layout, list);
  const rects = new Map([...layout.rects].map(([box, rect]) => [paths.get(box), rect]));
  // A box is drawn before what is inside it.
  const boxes = [...layout.rects].map(([box, rect]) => drawBox(box, rect));
  const arrows = drawing.arrows.flatMap(({ from, to, does }, nth) => {
    const [a, b] = [rects.get(from), rects.get(to)];
    return a && b ? [drawArrow(ends(a, b, nth), does, nth)] : [];
  });
  const [w, h] = [size.w + MARGIN * 2, size.h + MARGIN * 2];
  const scale = Math.min(1, LONGEST / Math.max(w, h));
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-MARGIN} ${-MARGIN} ${w} ${h}"`,
    ` width="${Math.floor(w * scale)}" height="${Math.floor(h * scale)}" font-family="sans-serif">`,
    `<defs><marker id="a" markerWidth="9" markerHeight="9" refX="8" refY="4" orient="auto">`,
    `<path d="M0,0 L9,4 L0,8 z" fill="#e8590c"/></marker></defs>`,
    `<rect x="${-MARGIN}" y="${-MARGIN}" width="100%" height="100%" fill="#f8f9fa"/>`,
    ...boxes,
    ...arrows,
    "</svg>\n",
  ].join("");
}

/** The picture as PNG. It needs the program `rsvg-convert`. */
export function png(drawing: Drawing): Buffer {
  const made = spawnSync("rsvg-convert", { input: write(drawing), maxBuffer: 1 << 26 });
  if (made.status !== 0) {
    throw new Error(`rsvg-convert didn't make the picture. ${made.error?.message ?? made.stderr}`);
  }
  return made.stdout;
}

const KINDS: readonly Ask[] = ["inside", "twins", "next", "count", ...ARROWS, "words"];

/** Whether somebody can see the answer in the picture. */
export const asks = (question: Question, drawing: Drawing): boolean =>
  KINDS.includes(question.ask) && showsAll(question, drawing);

/** Nobody can give a picture back. */
export const makes = (): boolean => false;
