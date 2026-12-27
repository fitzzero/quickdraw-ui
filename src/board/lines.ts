// Reads the lines in which an agent says where pages and sentences stand on a board, passes all
// drawing lines on to `change` with their line numbers untouched, and keeps everything apart.
import { center, end, other, type Point, type Rect, size, start, type Way } from "#board/rect";
import { laySpots, type Lies, rowsFromSpots, type Spot, wordsSize } from "#board/rows";
import { PAGE_GAP, WORDS_GAP } from "#board/view";
import type { Beside, Note } from "#board/wire";
import { change } from "#bones/change";
import { type Ask, asksIn } from "#bones/lines";
import { readArrow, rowsIn, type WrongLine } from "#bones/text";
import { isSame } from "#bones/tree";
import { bare, head, nearestOf, readFact, split } from "#bones/words";

export type Wrong = WrongLine;

export interface ToldBoard {
  readonly beside: Beside;
  readonly did: readonly string[];
  readonly wrong: readonly Wrong[];
  readonly others: string;
}

const [BESIDE, BELOW, WORD_X, WORD_Y] = [90, 130, 64, 48];
const NOTE_GAP: Point = [16, 12];
const NOTE_STEP: Point = [24, 16];
type Axis = readonly [way: Way, sign: 1 | -1, name: string];
const BELOW_AXIS: Axis = [1, 1, "below"];
const DIRS: readonly Axis[] = [
  [0, 1, "right of"],
  [0, -1, "left of"],
  BELOW_AXIS,
  [1, -1, "above"],
];
type Ctx = readonly [spots: Spot[], newId: () => string];

/** Takes the lines about the board. The others go on to `change`, and keep their numbers. */
export function tellBoard(lies: Lies, lines: string, newId: () => string): ToldBoard {
  const asks = asksIn(lines).filter(
    ({ said, below }: Ask) =>
      below.length === 0 &&
      !readArrow(said) &&
      (/^(?:line\s+up|put|write)(?:\s|:|$)/i.test(said) || /^remove\s+"/i.test(said)),
  );
  const taken = new Set(asks.map((a) => a.line));
  const left = lines
    .split("\n")
    .map((l, i) => (taken.has(i + 1) ? "" : l))
    .join("\n");
  const others = rowsIn(left).length > 0 ? left : "";
  if (asks.length === 0) {
    return { beside: {}, did: [], wrong: [], others };
  }
  const [spots, wasP, hadW] = seedSpots(lies, others);
  const ctx: Ctx = [spots, newId];
  const [did, wrong]: [string[], Wrong[]] = [[], []];
  for (const { line, said } of asks) {
    const res = runLine(ctx, said);
    if (typeof res === "string") {
      wrong.push({ line, what: res });
    } else {
      did.push(res[0]);
    }
  }
  return { beside: finishBeside(spots, wasP, hadW), did, wrong, others };
}

function seedSpots(
  lies: Lies,
  others: string,
): readonly [Spot[], ReadonlyMap<string, Point>, readonly Spot[]] {
  const pre = others === "" ? undefined : change(lies.tree, others);
  const tree = pre ? pre.tree : lies.tree;
  const mv = pre?.moved;
  const known = new Set(lies.tree.boxes.map((b) => b.name));
  const back = new Map(
    [...(mv ?? [])]
      .filter(([a, b]) => !a.includes(".") && !b.includes("."))
      .map(([a, b]) => [b, a]),
  );
  const wasP = new Map(
    [...lies.places].map(([k, [x, y]]) => [
      mv?.get(k) ?? k,
      [Math.round(x), Math.round(y)] as const,
    ]),
  );
  const laid = laySpots({
    tree,
    places: wasP,
    notes: lies.notes,
    sizeOf: (name) => {
      const old = back.get(name) ?? name;
      if (known.has(old)) {
        return lies.sizeOf(old);
      }
      const b = tree.boxes.find((one) => one.name === name);
      return { wide: b?.wide ?? 1280, high: b?.high ?? 800 };
    },
  });
  const spots = laid.map((s): Spot => ({ ...s, x: Math.round(s.x), y: Math.round(s.y) }));
  return [spots, wasP, laid.filter((s) => s.note !== undefined)];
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
  if (/^line\s+up(?:\s|:|$)/i.test(text)) {
    return runLineUp(ctx, text.replace(/^line\s+up/i, "").trim());
  }
  if (/^remove\s+"/i.test(text)) {
    const q = unquote(text.replace(/^remove\s+/i, "").trim());
    if (q === undefined) {
      return 'write `remove "Words"`';
    }
    const idx = ctx[0].findIndex((s) => s.note?.says === q);
    return idx >= 0
      ? (ctx[0].splice(idx, 1), [`${JSON.stringify(q)} is gone`])
      : missWord(ctx[0], q);
  }
  const isPut = /^put(?:\s|:|$)/i.test(text);
  const rest = text.replace(/^(?:put|write)\b/i, "").trim();
  if (!rest.includes(":") || (!isPut && !rest.startsWith('"'))) {
    return isPut
      ? "write `put Help: below Sign in`"
      : 'write `write "Everyone starts here": above Sign in`';
  }
  const [subj, clause] = head(rest);
  if (isPut) {
    const name = bare(subj);
    const p = pageOf(ctx[0], name);
    if (!p) {
      return name === "" ? "write `put Help: below Sign in`" : missPage(ctx[0], name);
    }
    return placeSpot(ctx, clause, p, name);
  }
  const says = unquote(subj);
  if (!says || says.trim() === "") {
    return "missing quoted sentence before `:`";
  }
  return placeSpot(ctx, clause, undefined, JSON.stringify(says), says);
}

function runLineUp(ctx: Ctx, rest: string): readonly [string] | string {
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
  const list = [...new Set(split(after).map(bare).filter(Boolean))];
  if (list.length === 0) {
    return "name at least one page after `:`";
  }
  const miss = list.find((n) => !pageOf(ctx[0], n));
  if (miss !== undefined) {
    return missPage(ctx[0], miss);
  }
  const old = h === undefined ? undefined : ctx[0].find((s) => s.note?.says === h);
  const [rx, ry] = originFor(ctx[0], list, old);
  let x = rx;
  const own: Spot[] = [];
  for (const name of list) {
    const s = pageOf(ctx[0], name) as Spot;
    [s.x, s.y] = [x, ry];
    x += s.wide + BESIDE;
    own.push(s);
  }
  if (h !== undefined) {
    own.push(putWord(ctx, h, [rx - wordsSize(h).wide - WORD_X, ry]));
  }
  settle(ctx[0], BELOW_AXIS, own, old ? { x: rx, y: ry - 2, wide: 0, high: 0 } : undefined);
  return [`lined up ${h === undefined ? "" : `${JSON.stringify(h)}: `}${list.join(", ")}`];
}

function placeSpot(
  ctx: Ctx,
  clause: string,
  page: Spot | undefined,
  label: string,
  says?: string,
): readonly [string] | string {
  const found = readTarget(ctx[0], clause);
  if (typeof found === "string") {
    return found;
  }
  const [axis, target, tLabel] = found;
  const anchor = { x: target.x, y: target.y, wide: target.wide, high: target.high };
  const s = says === undefined ? (page as Spot) : putWord(ctx, says, [0, 0]);
  if (s === target) {
    return `"${says ?? s.key}" cannot stand ${axis[2]} itself`;
  }
  const [way, sign] = axis;
  const g = stepGap(s, target)[way];
  [s.x, s.y] = [anchor.x, anchor.y];
  moveBy(s, way, sign > 0 ? size(anchor, way) + g : -size(s, way) - g);
  settle(ctx[0], axis, [s], anchor);
  return [`${says === undefined ? `${label} is now` : `wrote ${label}`} ${axis[2]} ${tLabel}`];
}

function readTarget(
  spots: readonly Spot[],
  clause: string,
): readonly [Axis, Spot, string] | string {
  const norm = clause.replace(/^to the (right|left) of\b/i, "$1 of");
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
  const p = pageOf(spots, name);
  return p ? [axis, p, name] : missPage(spots, name);
}

const pageOf = (spots: readonly Spot[], n: string): Spot | undefined =>
  spots.find((s) => !s.note && s.key === n);

function originFor(spots: readonly Spot[], moving: readonly string[], old?: Spot): Point {
  if (old?.note) {
    const first = rowsFromSpots(spots).find((r) => r.says === old.note?.says)?.pages[0];
    const at = first === undefined ? undefined : pageOf(spots, first);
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

function putWord([spots, newId]: Ctx, says: string, [x, y]: Point): Spot {
  const old = spots.find((s) => s.note?.says === says);
  if (old?.note) {
    [old.x, old.y] = [x, y];
    return old;
  }
  const id = newId();
  const s: Spot = {
    key: `"${id}`,
    x,
    y,
    ...wordsSize(says),
    note: { id, says, at: [x, y] },
  };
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

const stepGap = (a: Spot, b: Spot): Point =>
  a.note && b.note ? NOTE_STEP : a.note || b.note ? [WORD_X, WORD_Y] : [BESIDE, BELOW];

const clearGap = (a: Spot, b: Spot): Point =>
  a.note && b.note ? NOTE_GAP : a.note || b.note ? WORDS_GAP : PAGE_GAP;

/** Sorts what lies ahead and gives each one the nearest free place in one pass. */
function settle(
  spots: readonly Spot[],
  [way, sign]: Axis,
  own: readonly Spot[],
  anchor?: Rect,
): void {
  if (way === 0 && anchor) {
    const band = spots.filter((s) => own.includes(s) || s.y < end(anchor, 1));
    const moved = settleAxis(band, 0, sign, own, anchor);
    settleAxis(spots, 1, 1, band, undefined, moved);
    return;
  }
  settleAxis(spots, way, sign, own, anchor);
}

function settleAxis(
  spots: readonly Spot[],
  way: Way,
  sign: 1 | -1,
  own: readonly Spot[],
  anchor?: Rect,
  seed: readonly Spot[] = own,
): readonly Spot[] {
  const pin = new Set(own);
  const order = (a: Rect, b: Rect): number =>
    sign > 0 ? start(a, way) - start(b, way) : end(b, way) - end(a, way);
  const rest = spots.filter((s) => !pin.has(s));
  const ahead = anchor ? rest.filter((b) => isAhead(b, anchor, way, sign)) : rest;
  const fixed = anchor ? rest.filter((b) => !isAhead(b, anchor, way, sign)) : [];
  shiftGroup(own, fixed.sort(order), way, sign);
  const placed = [...fixed, ...own];
  const active = new Set(seed);
  for (const b of ahead.sort(order)) {
    if ([...active].some((a) => hitsAt(b, start(b, way), a, way))) {
      const pos = nearestAfter(b, placed, way, sign);
      moveBy(b, way, pos - start(b, way));
      active.add(b);
    }
    placed.push(b);
  }
  return [...active];
}

const isAhead = (b: Rect, anchor: Rect, way: Way, sign: 1 | -1): boolean =>
  sign > 0
    ? start(b, way) > center(anchor, way) && end(b, way) > end(anchor, way)
    : end(b, way) < center(anchor, way) && start(b, way) < start(anchor, way);

function shiftGroup(own: readonly Spot[], fixed: readonly Spot[], way: Way, sign: 1 | -1): void {
  for (const b of fixed) {
    let delta = 0;
    for (const a of own) {
      if (hitsAt(a, start(a, way), b, way)) {
        const g = stepGap(a, b)[way];
        const to = sign > 0 ? end(b, way) + g : start(b, way) - size(a, way) - g;
        delta =
          sign > 0 ? Math.max(delta, to - start(a, way)) : Math.min(delta, to - start(a, way));
      }
    }
    if (delta !== 0) {
      for (const a of own) {
        moveBy(a, way, delta);
      }
    }
  }
}

function nearestAfter(b: Spot, placed: readonly Spot[], way: Way, sign: 1 | -1): number {
  let pos = start(b, way);
  for (let pass = 0; pass < placed.length; pass++) {
    let next = pos;
    for (const p of placed) {
      if (hitsAt(b, next, p, way)) {
        const g = stepGap(b, p)[way];
        const to = sign > 0 ? end(p, way) + g : start(p, way) - size(b, way) - g;
        next = sign > 0 ? Math.max(next, to) : Math.min(next, to);
      }
    }
    if (next === pos) {
      return pos;
    }
    pos = next;
  }
  return pos;
}

function hitsAt(m: Spot, pos: number, b: Spot, way: Way): boolean {
  const cross = other(way);
  const pg = clearGap(m, b)[cross];
  if (start(m, cross) >= end(b, cross) + pg || end(m, cross) + pg <= start(b, cross)) {
    return false;
  }
  const ag = stepGap(m, b)[way];
  return pos < end(b, way) + ag && pos + size(m, way) + ag > start(b, way);
}

const moveBy = (s: Spot, way: Way, d: number): void => {
  if (way === 0) {
    s.x += d;
  } else {
    s.y += d;
  }
};
