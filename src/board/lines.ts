// Reads the lines in which an agent says where pages and sentences stand on a board, passes all
// drawing lines on to `change` with their line numbers untouched, and keeps everything apart.
import { type Point, type Rect, size } from "#board/rect";
import { laySpots, type Lies, rowsFromSpots, type Spot, wordsSize } from "#board/rows";
import {
  type Axis,
  BELOW,
  BELOW_AXIS,
  BESIDE,
  DIRS,
  hitGap,
  moveBy,
  settle,
  WORD_X,
} from "#board/settle";
import type { Beside, Note } from "#board/wire";
import { change } from "#bones/change";
import { type Ask, asksIn } from "#bones/lines";
import { readArrow, rowsIn, type WrongLine } from "#bones/text";
import { type Box, entries, isSame, type Tree } from "#bones/tree";
import { bare, head, nearestOf, readFact, split } from "#bones/words";

export type Wrong = WrongLine;

export interface ToldBoard {
  readonly beside: Beside;
  readonly did: readonly string[];
  readonly wrong: readonly Wrong[];
  readonly others: string;
}

const SIDE_LEAD = /^(?:to the\s+(?=right of\b|left of\b)|\d+(?:\.\d+)?(?: ?px)?\s+)/i;
const BOARD_SIDE = new RegExp(
  `^(?:${SIDE_LEAD.source.slice(1)})?(?:right of|left of|above|below)(?:\\s+.*)?$`,
  "i",
);
const TOP_LEVEL = /^(?:(?:into|in|to|at|on) )?(?:the )?top level$/i;

type MovedMap = ReadonlyMap<string, string> | undefined;
type Ctx = readonly [spots: Spot[], fresh: Set<Spot>, moved: MovedMap, newId: () => string];

/** Takes the lines about the board. The others go on to `change`, and keep their numbers. */
export function tellBoard(lies: Lies, lines: string, newId: () => string): ToldBoard {
  const [tasks, others] = splitBoardLines(lies.tree, lines);
  if (tasks.length === 0 && (lies.places.size === 0 || others === "")) {
    return { beside: {}, did: [], wrong: [], others };
  }
  const [spots, fresh, wasP, hadW, moved, grew] = seedSpots(lies, others);
  if (tasks.length === 0 && fresh.size === 0 && !grew) {
    return { beside: {}, did: [], wrong: [], others };
  }
  const ctx: Ctx = [spots, fresh, moved, newId];
  const [did, wrong]: [string[], Wrong[]] = [[], []];
  for (const [line, said] of tasks) {
    const res = runLine(ctx, said);
    if (typeof res === "string") {
      wrong.push({ line, what: res });
    } else {
      did.push(res[0]);
    }
  }
  placeRemainingFresh(ctx);
  return { beside: finishBeside(spots, wasP, hadW), did, wrong, others };
}

type Task = readonly [number, string];
type SplitState = readonly [out: string[], tasks: Task[], top: Set<string>, inner: Set<string>];

function splitBoardLines(tree: Tree, lines: string): readonly [readonly Task[], string] {
  const out = lines.split("\n");
  const tasks: Task[] = [];
  const top = new Set(tree.boxes.map((b) => b.name));
  const inner = new Set(entries(tree).flatMap((e) => (e.parent === undefined ? [] : [e.box.name])));
  const state: SplitState = [out, tasks, top, inner];
  for (const ask of asksIn(lines)) {
    const { line, said, below } = ask;
    if (readArrow(said)) {
      continue;
    }
    if (
      below.length === 0 &&
      (/^(?:line\s+up|put|write)(?:\s|:|$)/i.test(said) || /^remove\s+"/i.test(said))
    ) {
      tasks.push([line, said]);
      out[line - 1] = "";
      continue;
    }
    takeSideFromChange(ask, state);
  }
  const joined = out.join("\n");
  return [tasks, rowsIn(joined).length > 0 ? joined : ""];
}

const hasInnerPath = (rawAddr: string): boolean =>
  rawAddr.includes(".") || (!rawAddr.includes('"') && rawAddr.includes(" > "));

const isIntoPart = (part: string, top: ReadonlySet<string>): boolean => {
  if (
    !BOARD_SIDE.test(part) &&
    !TOP_LEVEL.test(part) &&
    /^(?:into|in|to) (?!front of\b)/i.test(part)
  ) {
    return true;
  }
  const nb = /^(?:after|before)\s+(.+)$/i.exec(part)?.[1];
  return nb !== undefined && !top.has(bare(nb));
};

function takeSideFromChange(ask: Ask, state: SplitState): void {
  const [, , top] = state;
  const m = /^(add|set|move|rename|remove)\s+/i.exec(ask.said);
  if (!m) {
    return;
  }
  const verb = (m[1] ?? "").toLowerCase();
  const [rawAddr, about] = head(ask.said.slice(m[0].length).trim());
  const parts = split(about);
  const name = bare(rawAddr);
  const inPath = hasInnerPath(rawAddr);
  if (verb === "rename" && !inPath && top.delete(name) && parts[0]) {
    top.add(bare(parts[0]));
  } else if (verb === "remove" && !inPath) {
    top.delete(name);
  } else if (verb === "add") {
    takeAddSide(ask, rawAddr, name, inPath, parts, state);
  } else if (verb === "set" || verb === "move") {
    takeEditSide(ask.line, verb, rawAddr, name, inPath, parts, state);
  }
}

function takeAddSide(
  ask: Ask,
  rawAddr: string,
  name: string,
  inPath: boolean,
  parts: readonly string[],
  state: SplitState,
): void {
  const [, , top, inner] = state;
  if (inPath || parts.some((p) => isIntoPart(p, top)) || name === "") {
    if (name !== "") {
      inner.add(leafOf(name));
    }
    return;
  }
  top.add(name);
  for (const r of ask.below) {
    const child = bare(head(r.text)[0]);
    if (child !== "") {
      inner.add(child);
    }
  }
  stripSides(ask.line, "add", rawAddr, name, parts, state);
}

function takeEditSide(
  line: number,
  verb: string,
  rawAddr: string,
  name: string,
  inPath: boolean,
  parts: readonly string[],
  state: SplitState,
): void {
  const [, , top, inner] = state;
  const leaf = leafOf(name);
  if (verb === "move" && parts.some((p) => isIntoPart(p, top))) {
    top.delete(leaf);
    if (leaf !== "") {
      inner.add(leaf);
    }
    return;
  }
  const toTop = parts.some((p) => TOP_LEVEL.test(p));
  if (toTop && leaf !== "") {
    top.add(leaf);
  }
  if ((toTop || !inPath) && (top.has(leaf) || !inner.has(leaf))) {
    stripSides(line, verb, rawAddr, leaf, parts, state);
  }
}

const leafOf = (name: string): string => {
  const clean = name.replaceAll(" > ", ".");
  return clean.slice(clean.lastIndexOf(".") + 1);
};

function stripSides(
  line: number,
  verb: string,
  rawAddr: string,
  targetName: string,
  parts: readonly string[],
  [out, tasks]: SplitState,
): void {
  const sides = parts.filter((p) => BOARD_SIDE.test(p));
  if (sides.length === 0) {
    return;
  }
  const kept = parts.filter((p) => !BOARD_SIDE.test(p));
  const raw = out[line - 1] ?? "";
  const indent = raw.slice(0, raw.length - raw.trimStart().length);
  out[line - 1] =
    kept.length > 0
      ? `${indent}${verb} ${rawAddr}: ${kept.join(", ")}`
      : verb === "add"
        ? `${indent}add ${rawAddr}`
        : "";
  for (const s of sides) {
    tasks.push([line, `put ${targetName}: ${s}`]);
  }
}

type Seeded = readonly [
  Spot[],
  Set<Spot>,
  ReadonlyMap<string, Point>,
  readonly Spot[],
  MovedMap,
  boolean,
];

function seedSpots(lies: Lies, others: string): Seeded {
  const before = laySpots(lies);
  const beforePages = new Map(before.filter((s) => !s.note).map((s) => [s.key, s]));
  const hadW = before.filter((s) => s.note !== undefined);
  const pre = others === "" ? undefined : change(lies.tree, others);
  const [tree, mv] = [pre ? pre.tree : lies.tree, pre?.moved];
  const oldBoxes = new Map(lies.tree.boxes.map((b) => [b.name, b]));
  const back = new Map(
    [...(mv ?? [])].flatMap(([a, b]) => (a.includes(".") || b.includes(".") ? [] : [[b, a]])),
  );
  const wasP = new Map(
    [...lies.places].map(([k, [x, y]]) => [
      mv?.get(k) ?? k,
      [Math.round(x), Math.round(y)] as const,
    ]),
  );
  const [spots, fresh, grown]: [Spot[], Set<Spot>, (readonly [Spot, Rect])[]] = [[], new Set(), []];
  for (const b of tree.boxes) {
    const oldName = back.get(b.name) ?? b.name;
    addSeedBox(b, beforePages.get(oldName), oldBoxes.get(oldName), spots, fresh, grown);
  }
  for (const w of hadW) {
    spots.push({ ...w, x: Math.round(w.x), y: Math.round(w.y) });
  }
  for (const [spot, prev] of grown) {
    settle(
      spots.filter((s) => !fresh.has(s)),
      [0, 1, "right of"],
      [spot],
      prev,
    );
  }
  return [spots, fresh, wasP, hadW, mv, grown.length > 0];
}

function addSeedBox(
  b: Box,
  prev: Spot | undefined,
  oldBox: Box | undefined,
  spots: Spot[],
  fresh: Set<Spot>,
  grown: (readonly [Spot, Rect])[],
): void {
  if (!prev || !oldBox) {
    const spot: Spot = { key: b.name, x: 0, y: 0, wide: b.wide ?? 1280, high: b.high ?? 800 };
    spots.push(spot);
    if (!b.near && b.over === undefined) {
      fresh.add(spot);
    }
    return;
  }
  const wide = b.wide === oldBox.wide ? prev.wide : (b.wide ?? 1280);
  const high = b.high === oldBox.high ? prev.high : (b.high ?? 800);
  const spot: Spot = { key: b.name, x: Math.round(prev.x), y: Math.round(prev.y), wide, high };
  spots.push(spot);
  if (wide > prev.wide || high > prev.high) {
    grown.push([spot, prev]);
  }
}

const activeOf = ([spots, fresh]: Ctx): Spot[] => spots.filter((s) => !fresh.has(s));

function materializeFresh(ctx: Ctx, spot: Spot): void {
  if (ctx[1].delete(spot)) {
    [spot.x, spot.y] = originFor(activeOf(ctx), []);
  }
}

function placeRemainingFresh(ctx: Ctx): void {
  if (ctx[1].size === 0) {
    return;
  }
  let [x, y] = originFor(activeOf(ctx), []);
  for (const s of ctx[0]) {
    if (ctx[1].delete(s)) {
      [s.x, s.y] = [x, y];
      x += s.wide + BESIDE;
    }
  }
}

function finishBeside(
  spots: readonly Spot[],
  wasP: ReadonlyMap<string, Point>,
  hadW: readonly Spot[],
): Beside {
  const outP: Record<string, Point> = {};
  let hasP = false;
  const outN: Note[] = [];
  for (const s of spots) {
    const pt: Point = [s.x, s.y];
    if (s.note) {
      const old = hadW.find((o) => o.key === s.key)?.note?.at;
      if (!old || Math.round(old[0]) !== pt[0] || Math.round(old[1]) !== pt[1]) {
        outN.push({ ...s.note, at: pt });
      }
    } else if (!isSame(wasP.get(s.key), pt)) {
      outP[s.key] = pt;
      hasP = true;
    }
  }
  for (const o of hadW) {
    if (o.note && !spots.some((s) => s.key === o.key)) {
      outN.push({ id: o.note.id, says: null });
    }
  }
  return { ...(hasP && { places: outP }), ...(outN.length > 0 && { notes: outN }) };
}

function runLine(ctx: Ctx, text: string): readonly [string] | string {
  const [spots] = ctx;
  if (/^line\s+up(?:\s|:|$)/i.test(text)) {
    return runLineUp(ctx, text.replace(/^line\s+up/i, "").trim());
  }
  if (/^remove\s+"/i.test(text)) {
    const q = unquote(text.replace(/^remove\s+/i, "").trim());
    if (q === undefined) {
      return 'write `remove "Words"`';
    }
    const idx = spots.findIndex((s) => s.note?.says === q);
    return idx >= 0 ? (spots.splice(idx, 1), [`${JSON.stringify(q)} is gone`]) : missWord(spots, q);
  }
  const isPut = /^put(?:\s|:|$)/i.test(text);
  const rest = text.replace(/^(?:put|write)\b/i, "").trim();
  if (!rest.includes(":") || (!isPut && !rest.startsWith('"'))) {
    return isPut
      ? "write `set Help: below Sign in`"
      : 'write `write "Everyone starts here": above Sign in`';
  }
  const [subj, clause] = head(rest);
  if (isPut) {
    const name = bare(subj);
    const p = resolvePage(ctx, name);
    if (!p) {
      return name === "" ? "write `set Help: below Sign in`" : missPage(spots, name);
    }
    return placeSpot(ctx, clause, p, p.key);
  }
  const says = unquote(subj);
  return !says || says.trim() === ""
    ? "missing quoted sentence before `:`"
    : placeSpot(ctx, clause, undefined, JSON.stringify(says), says);
}

function runLineUp(ctx: Ctx, rest: string): readonly [string] | string {
  const [spots, fresh] = ctx;
  let h: string | undefined;
  let after = rest;
  if (rest.startsWith(":")) {
    after = rest.slice(1).trim();
  } else {
    const [rawH, tail] = head(rest);
    const q = rest.startsWith('"') && rest.includes(":") ? unquote(rawH) : undefined;
    if (!q || q.trim() === "") {
      return 'write `line up "Heading": Page, Page` or `line up: Page, Page`';
    }
    [h, after] = [q, tail];
  }
  const rawNames = split(after).map(bare).filter(Boolean);
  if (rawNames.length === 0) {
    return "name at least one page after `:`";
  }
  const miss = rawNames.find((n) => !resolvePage(ctx, n));
  if (miss !== undefined) {
    return missPage(spots, miss);
  }
  const pages = [...new Set(rawNames.map((n) => resolvePage(ctx, n) as Spot))];
  const list = pages.map((p) => p.key);
  const old = h === undefined ? undefined : spots.find((s) => s.note?.says === h);
  const [rx, ry] = originFor(activeOf(ctx), list, old);
  let x = rx;
  const own: Spot[] = [];
  for (const s of pages) {
    fresh.delete(s);
    [s.x, s.y] = [x, ry];
    x += s.wide + BESIDE;
    own.push(s);
  }
  if (h !== undefined) {
    own.push(putWord(ctx, h, [rx - wordsSize(h).wide - WORD_X, ry]));
  }
  const rowHigh = Math.max(...pages.map((p) => p.high));
  settle(
    activeOf(ctx),
    old ? [0, 1, "right of"] : BELOW_AXIS,
    own,
    old ? { x: rx - 1, y: ry, wide: 1, high: rowHigh } : undefined,
  );
  return [`lined up ${h === undefined ? "" : `${JSON.stringify(h)}: `}${list.join(", ")}`];
}

function placeSpot(
  ctx: Ctx,
  clause: string,
  page: Spot | undefined,
  label: string,
  says?: string,
): readonly [string] | string {
  const found = readTarget(ctx, clause);
  if (typeof found === "string") {
    return found;
  }
  const [axis, target, tLabel] = found;
  materializeFresh(ctx, target);
  const anchor = { x: target.x, y: target.y, wide: target.wide, high: target.high };
  const s = says === undefined ? (page as Spot) : putWord(ctx, says, [0, 0]);
  if (s === target) {
    return `"${says ?? s.key}" cannot stand ${axis[2]} itself`;
  }
  ctx[1].delete(s);
  const [way, sign] = axis;
  const g = hitGap(s, target)[way];
  [s.x, s.y] = [anchor.x, anchor.y];
  moveBy(s, way, sign > 0 ? size(anchor, way) + g : -size(s, way) - g);
  settle(activeOf(ctx), axis, [s], anchor, target);
  return [`${says === undefined ? `${label} is now` : `wrote ${label}`} ${axis[2]} ${tLabel}`];
}

function readTarget(ctx: Ctx, clause: string): readonly [Axis, Spot, string] | string {
  const [spots] = ctx;
  const norm = clause.replace(SIDE_LEAD, "");
  const low = norm.toLowerCase();
  const axis = DIRS.find((d) => low === d[2] || low.startsWith(`${d[2]} `));
  if (!axis) {
    return `expected \`above\`, \`below\`, \`right of\` or \`left of\`, not \`${clause}\``;
  }
  const raw = norm.slice(axis[2].length).trim();
  if (raw === "") {
    return `missing what it stands ${axis[2]}`;
  }
  if (raw.startsWith('"')) {
    const q = unquote(raw);
    if (q === undefined) {
      return "missing closing quote";
    }
    const w = spots.find((s) => s.note?.says === q);
    return w ? [axis, w, JSON.stringify(q)] : missWord(spots, q);
  }
  const name = bare(raw);
  const p = resolvePage(ctx, name);
  return p ? [axis, p, p.key] : missPage(spots, name);
}

function resolvePage([spots, , moved]: Ctx, name: string): Spot | undefined {
  const direct = spots.find((s) => !s.note && s.key === name);
  if (direct) {
    return direct;
  }
  const mapped = moved?.get(name);
  return mapped !== undefined && !mapped.includes(".")
    ? spots.find((s) => !s.note && s.key === mapped)
    : undefined;
}

function originFor(spots: readonly Spot[], moving: readonly string[], old?: Spot): Point {
  if (old?.note) {
    const first = rowsFromSpots(spots).find((r) => r.says === old.note?.says)?.pages[0];
    const at = first === undefined ? undefined : spots.find((s) => !s.note && s.key === first);
    return at && old.x + old.wide > at.x
      ? [at.x, at.y]
      : [old.x + old.wide + WORD_X, at?.y ?? old.y];
  }
  const skip = new Set(moving);
  let [low, left] = [-Infinity, Infinity];
  for (const s of spots) {
    if (!s.note) {
      left = Math.min(left, s.x);
    }
    if (s.note || !skip.has(s.key)) {
      low = Math.max(low, s.y + s.high);
    }
  }
  return [Number.isFinite(left) ? left : 0, Number.isFinite(low) ? low + BELOW : 0];
}

function putWord([spots, , , newId]: Ctx, says: string, [x, y]: Point): Spot {
  const old = spots.find((s) => s.note?.says === says);
  if (old?.note) {
    [old.x, old.y] = [x, y];
    return old;
  }
  const id = newId();
  const s: Spot = { key: `"${id}`, x, y, ...wordsSize(says), note: { id, says, at: [x, y] } };
  spots.push(s);
  return s;
}

const missPage = (spots: readonly Spot[], n: string): string =>
  sayMiss(
    "page is called",
    n,
    spots.flatMap((s) => (s.note ? [] : [s.key])),
  );
const missWord = (spots: readonly Spot[], q: string): string =>
  sayMiss(
    "sentence says",
    q,
    spots.flatMap((s) => (s.note ? [s.note.says] : [])),
  );
function sayMiss(what: string, val: string, all: readonly string[]): string {
  const near = nearestOf(val, all);
  return `no ${what} "${val}"${near === undefined ? "" : `. Did you mean "${near}"?`}`;
}

const unquote = (s: string): string | undefined =>
  s.startsWith('"') && s.endsWith('"') && s.length >= 2 ? readFact(s)?.words : undefined;
