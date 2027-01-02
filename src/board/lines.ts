// Reads the lines in which an agent says where pages, rows and remarks stand on a board, passes
// all drawing lines on to `change` with their line numbers untouched, and keeps everything apart.
import {
  findOnNoteIndex,
  findWord,
  findWordIndex,
  finishBeside,
  goneNotesBeside,
  missPage,
  missQuotedSubject,
  missWord,
  type NoteBook,
  putOnNote,
  putWord,
  resolveBox,
  seedOnNotes,
} from "#board/line-notes";
import { placesFor, rowOfParts } from "#board/parts-row";
import { end, type Point, type Rect, size, spanOf } from "#board/rect";
import { clusterRows, laySpots, type Lies, rowsFromSpots, type Spot, wordsSize } from "#board/rows";
import {
  type ArrowGaps,
  arrowGapsOf,
  type Axis,
  BELOW,
  BELOW_AXIS,
  layRow,
  moveBy,
  pageGapX,
  readSideAxis,
  settle,
  settleRow,
  spotGap,
  widenRowArrows,
  WORD_X,
} from "#board/settle";
import {
  noteList,
  splitBoardLines,
  splitColonFree,
  splitQuotedClause,
  type Task,
  tellSteps,
  unquote,
  withNames,
} from "#board/split-lines";
import type { Beside } from "#board/wire";
import { change, type WrongLine } from "#bones/lines";
import { type Box, isForPages, type Tree } from "#bones/tree";
import { bare, head, split } from "#bones/words";

export { withNames };

export interface ToldBoard {
  readonly beside: Beside;
  readonly did: readonly string[];
  readonly wrong: readonly WrongLine[];
  readonly others: string;
}

type MovedMap = ReadonlyMap<string, string> | undefined;

interface Ctx extends NoteBook {
  readonly fresh: Set<Spot>;
  readonly moved: MovedMap;
  readonly tree: Tree;
  readonly arrows: ArrowGaps;
}

/** Takes the lines about the board. The others go on to `change`, and keep their numbers. */
export function tellBoard(lies: Lies, lines: string, newId: () => string): ToldBoard {
  const [tasks, others, steps] = splitBoardLines(lies, withNames(lies, lines));
  const pre = others === "" ? undefined : change(lies.tree, others);
  const told = tellPlaces(lies, tasks, others, pre, newId);
  if (steps.length === 0) {
    return told;
  }
  const { tree, moved } = pre ?? { tree: lies.tree, moved: new Map<string, string>() };
  const walk = tellSteps({ tree, moved, notes: noteList(lies.notes), newId }, steps);
  const notes = [...(told.beside.notes ?? []), ...walk.notes];
  return {
    beside: { ...told.beside, ...(notes.length > 0 && { notes }) },
    did: [...told.did, ...walk.did],
    wrong: [...told.wrong, ...walk.wrong].sort((a, b) => a.line - b.line),
    others,
  };
}
/** Where pages, rows and sentences stand after these lines. */
function tellPlaces(
  lies: Lies,
  tasks: readonly Task[],
  others: string,
  pre: ReturnType<typeof change> | undefined,
  newId: () => string,
): ToldBoard {
  const [hadOn, liveOn, goneIds] = seedOnNotes(
    lies.notes,
    lies.tree,
    pre ? pre.tree : lies.tree,
    pre?.moved,
  );
  if (tasks.length === 0 && (lies.places.size === 0 || others === "")) {
    return { beside: goneNotesBeside(goneIds), did: [], wrong: [], others };
  }
  const [ctx, wasP, hadW, touched] = seedSpots(lies, pre, liveOn, newId);
  if (tasks.length === 0 && ctx.fresh.size === 0 && !touched) {
    return { beside: goneNotesBeside(goneIds), did: [], wrong: [], others };
  }
  const failedLines = new Set(pre?.wrong.flatMap((w) => (w.isHint ? [] : [w.line])));
  const [did, wrong]: [string[], WrongLine[]] = [[], []];
  for (const [line, said] of tasks) {
    const res = runLine(ctx, said);
    if (typeof res === "string") {
      if (!failedLines.has(line) || !/^put\s/i.test(said)) {
        wrong.push({ line, what: res });
      }
    } else {
      did.push(res[0]);
    }
  }
  placeRemainingFresh(ctx);
  return { beside: finishBeside(ctx, wasP, hadW, hadOn), did, wrong, others };
}

type Seeded = readonly [Ctx, ReadonlyMap<string, Point>, readonly Spot[], boolean];

function seedSpots(
  lies: Lies,
  pre: ReturnType<typeof change> | undefined,
  liveOn: Ctx["onNotes"],
  newId: () => string,
): Seeded {
  const before = laySpots(lies);
  const hadW = before.filter((s) => s.note !== undefined);
  const [tree, mv] = [pre ? pre.tree : lies.tree, pre?.moved];
  const arrows = arrowGapsOf(tree);
  const beforePages = new Map(
    before.flatMap((s) => (s.note ? [] : [[mv?.get(s.key) ?? s.key, s]])),
  );
  const wasP = new Map(
    [...lies.places].map(([k, [x, y]]) => [
      mv?.get(k) ?? k,
      [Math.round(x), Math.round(y)] as const,
    ]),
  );
  const [spots, fresh, grown]: [Spot[], Set<Spot>, (readonly [Spot, Rect])[]] = [[], new Set(), []];
  for (const b of tree.boxes) {
    addSeedBox(b, lies.sizeOf(b.name, tree), beforePages.get(b.name), spots, fresh, grown);
  }
  for (const w of hadW) {
    spots.push({ ...w, x: Math.round(w.x), y: Math.round(w.y) });
  }
  const active = (): Spot[] => spots.filter((s) => !fresh.has(s));
  for (const [spot, prev] of grown) {
    settle(active(), [0, 1, "right of"], [spot], prev, undefined, arrows);
  }
  const widened = tree.arrows !== lies.tree.arrows && widenRowArrows(active(), arrows);
  const ctx: Ctx = { spots, fresh, onNotes: liveOn, moved: mv, tree, arrows, newId };
  return [ctx, wasP, hadW, grown.length > 0 || widened];
}

function addSeedBox(
  b: Box,
  { wide, high }: { readonly wide: number; readonly high: number },
  prev: Spot | undefined,
  spots: Spot[],
  fresh: Set<Spot>,
  grown: (readonly [Spot, Rect])[],
): void {
  if (!prev) {
    const spot: Spot = { key: b.name, x: 0, y: 0, wide, high };
    spots.push(spot);
    if (!b.near && b.over === undefined) {
      fresh.add(spot);
    }
    return;
  }
  const spot: Spot = { key: b.name, x: Math.round(prev.x), y: Math.round(prev.y), wide, high };
  spots.push(spot);
  if (wide > prev.wide || high > prev.high) {
    grown.push([spot, prev]);
  }
}

const activeOf = ({ spots, fresh }: Ctx): Spot[] => spots.filter((s) => !fresh.has(s));

function materializeFresh(ctx: Ctx, spot: Spot): void {
  if (ctx.fresh.delete(spot)) {
    [spot.x, spot.y] = originFor(activeOf(ctx), []);
  }
}

/** A new part lies below the others, when there are some. */
function placeFreshParts(ctx: Ctx): void {
  const { tree, fresh, newId } = ctx;
  const active = activeOf(ctx);
  const boxes = new Set(tree.boxes.filter(isForPages).map(({ name }) => name));
  const parts = [...fresh].filter(({ key }) => boxes.has(key));
  if (parts.length === 0 || !rowOfParts(tree, active)) {
    return;
  }
  const all = parts.map(({ key, wide, high }) => ({ name: key, wide, high }));
  const { places = {} } = placesFor(tree, active, all, newId);
  for (const spot of parts) {
    [spot.x, spot.y] = places[spot.key] ?? [spot.x, spot.y];
    fresh.delete(spot);
  }
}
function placeRemainingFresh(ctx: Ctx): void {
  placeFreshParts(ctx);
  if (ctx.fresh.size === 0) {
    return;
  }
  let [x, y] = originFor(activeOf(ctx), []);
  let prev: string | undefined;
  for (const s of ctx.spots) {
    if (ctx.fresh.delete(s)) {
      if (prev !== undefined) {
        x += pageGapX(prev, s.key, ctx.arrows);
      }
      [s.x, s.y] = [x, y];
      x += s.wide;
      prev = s.key;
    }
  }
}

function runLine(ctx: Ctx, text: string): readonly [string] | string {
  if (/^line\s+up(?:\s|:|$)/i.test(text)) {
    return runLineUp(ctx, text.replace(/^line\s+up/i, "").trim());
  }
  if (/^(?:remove|delete)\s+"/i.test(text)) {
    return runRemove(ctx, text.replace(/^(?:remove|delete)\s+/i, "").trim());
  }
  if (/^rename\s+"/i.test(text)) {
    return runRename(ctx, text.replace(/^rename\s+/i, "").trim());
  }
  if (/^put(?:\s|:|$)/i.test(text)) {
    return runPut(ctx, text.replace(/^put\b/i, "").trim());
  }
  return runWrite(ctx, text.replace(/^write\b/i, "").trim());
}

function runRemove(ctx: Ctx, raw: string): readonly [string] | string {
  const q = unquote(raw);
  if (q === undefined) {
    return 'write `remove "Words"`';
  }
  const wIdx = findWordIndex(ctx.spots, q);
  if (wIdx >= 0) {
    const [gone] = ctx.spots.splice(wIdx, 1);
    return [`${JSON.stringify(gone?.note?.says ?? q)} is gone`];
  }
  const oIdx = findOnNoteIndex(ctx.onNotes, q);
  if (oIdx >= 0) {
    const [gone] = ctx.onNotes.splice(oIdx, 1);
    return [`${JSON.stringify(gone?.says ?? q)} is gone`];
  }
  return missWord(ctx, q);
}

function runRename(ctx: Ctx, rest: string): readonly [string] | string {
  if (!rest.includes(":")) {
    return 'write `rename "Old": "New"`';
  }
  const [rawOld, rawNew] = head(rest);
  const oldQ = unquote(rawOld);
  const nextSays = unquote(rawNew);
  if (!oldQ || !nextSays || nextSays.trim() === "") {
    return 'write `rename "Old": "New"`';
  }
  const wIdx = findWordIndex(ctx.spots, oldQ);
  if (wIdx >= 0) {
    const spot = ctx.spots[wIdx] as Spot;
    updateSpotWords(ctx, spot, nextSays);
    return [`${JSON.stringify(oldQ)} now says ${JSON.stringify(nextSays)}`];
  }
  const oIdx = findOnNoteIndex(ctx.onNotes, oldQ);
  const prev = oIdx >= 0 ? ctx.onNotes[oIdx] : undefined;
  if (prev) {
    ctx.onNotes[oIdx] = { ...prev, says: nextSays };
    return [`${JSON.stringify(oldQ)} now says ${JSON.stringify(nextSays)}`];
  }
  return missWord(ctx, oldQ);
}

function updateSpotWords(ctx: Ctx, spot: Spot, nextSays: string): void {
  if (!spot.note) {
    return;
  }
  const clusters = clusterRows(activeOf(ctx));
  const row = clusters.find((c) => c.head === spot);
  const isLeftHead = row !== undefined && end(spot, 0) <= spanOf(row.pages).x + 8;
  const prev: Rect = { x: spot.x, y: spot.y, wide: spot.wide, high: spot.high };
  const nextSize = wordsSize(nextSays);
  const nextX = isLeftHead ? end(spot, 0) - nextSize.wide : spot.x;
  [spot.x, spot.wide, spot.high] = [nextX, nextSize.wide, nextSize.high];
  spot.note = { ...spot.note, says: nextSays, at: [nextX, spot.y] };
  if (!isLeftHead && (nextSize.wide > prev.wide || nextSize.high > prev.high)) {
    settle(activeOf(ctx), [0, 1, "right of"], [spot], prev, undefined, ctx.arrows);
  }
}

/** A name can have some of its signs in quotes, such as `"→" Paid`. So only a quote without another one is open. */
const isOpen = (said: string): boolean => said.split('"').length % 2 === 0;

function runPut(ctx: Ctx, rest: string): readonly [string] | string {
  const pair = rest.includes(":") ? parseHeadPair(rest) : splitColonFree(rest);
  if (!pair || pair[0] === "") {
    return "write `set Help: below Sign in`";
  }
  const [subj, clause] = pair;
  const q = unquote(subj);
  if (q === undefined && isOpen(subj)) {
    return "missing closing quote";
  }
  if (q !== undefined) {
    const w = findWord(ctx.spots, q);
    if (w) {
      return placeHeadingOrSpot(ctx, clause, w);
    }
    const p = resolvePage(ctx, q);
    return p ? placeSpot(ctx, clause, p, p.key) : missQuotedSubject(ctx, q);
  }
  const name = bare(subj);
  const p = resolvePage(ctx, name);
  return p ? placeSpot(ctx, clause, p, p.key) : missPage(ctx.spots, name);
}

const parseHeadPair = (rest: string): readonly [string, string] | undefined => {
  const [subj, clause] = head(rest);
  return subj === "" && clause === "" ? undefined : [subj, clause];
};

function placeHeadingOrSpot(ctx: Ctx, clause: string, w: Spot): readonly [string] | string {
  const found = readTarget(ctx, clause);
  if (typeof found === "string") {
    return found;
  }
  const [axis, target, tLabel] = found;
  materializeFresh(ctx, target);
  const src = clusterRows(activeOf(ctx)).find((c) => c.head === w);
  const label = JSON.stringify(w.note?.says ?? w.key);
  if (!src) {
    return placeSpot(ctx, clause, w, label);
  }
  if (target === w || src.pages.includes(target)) {
    return `${label} cannot stand ${axis[2]} itself`;
  }
  const moving = src.notes.includes(target)
    ? { ...src, notes: src.notes.filter((n) => n !== target) }
    : src;
  settleRow(activeOf(ctx), axis, moving, target, ctx.arrows);
  return [`${label} is now ${axis[2]} ${tLabel}`];
}

function runWrite(ctx: Ctx, rest: string): readonly [string] | string {
  if (!rest.startsWith('"')) {
    return 'write `write "Everyone starts here": above Sign in`';
  }
  const headed = head(rest);
  const [subj, clause] = headed[1] === "" ? (splitQuotedClause(rest) ?? ["", ""]) : headed;
  if (clause === "") {
    return 'write `write "Everyone starts here": above Sign in`';
  }
  const says = unquote(subj);
  if (!says || says.trim() === "") {
    return "missing quoted sentence before `:`";
  }
  const atBox = /^(?:at|on)(?:\s+(.*))?$/i.exec(clause);
  if (atBox) {
    return writeAtBox(ctx, says, (atBox[1] ?? "").trim());
  }
  return placeSpot(ctx, clause, undefined, JSON.stringify(says), says);
}

function writeAtBox(ctx: Ctx, says: string, rawBox: string): readonly [string] | string {
  if (rawBox === "") {
    return "missing which box it stands at";
  }
  const found = resolveBox(ctx.tree, rawBox);
  if (typeof found === "string") {
    return found;
  }
  const [entry, label] = found;
  const finalSays = putOnNote(ctx, says, entry.path);
  return [`wrote ${JSON.stringify(finalSays)} at ${label}`];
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
  const rawNames = split(after).map(bare).filter(Boolean);
  if (rawNames.length === 0) {
    return "name at least one page after `:`";
  }
  const miss = rawNames.find((n) => !resolvePage(ctx, n));
  if (miss !== undefined) {
    return missPage(ctx.spots, miss);
  }
  const pages = [...new Set(rawNames.map((n) => resolvePage(ctx, n) as Spot))];
  const list = pages.map((p) => p.key);
  const old = h === undefined ? undefined : findWord(ctx.spots, h);
  const [rx, ry] = originFor(activeOf(ctx), list, old);
  pages.forEach((page) => ctx.fresh.delete(page));
  layRow(pages, [rx, ry], ctx.arrows);
  const own = [...pages];
  let headSays = h;
  if (h !== undefined) {
    const wordSpot = putWord(ctx, h, [rx, ry]);
    headSays = wordSpot.note?.says ?? h;
    wordSpot.x = rx - wordSpot.wide - WORD_X;
    own.push(wordSpot);
  }
  const rowHigh = Math.max(...pages.map((p) => p.high));
  settle(
    activeOf(ctx),
    old ? [0, 1, "right of"] : BELOW_AXIS,
    own,
    old ? { x: rx - 1, y: ry, wide: 1, high: rowHigh } : undefined,
    undefined,
    ctx.arrows,
  );
  return [
    `lined up ${headSays === undefined ? "" : `${JSON.stringify(headSays)}: `}${list.join(", ")}`,
  ];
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
  const oldSpot = says === undefined ? undefined : findWord(ctx.spots, says);
  if ((says === undefined ? page?.key : oldSpot?.key) === target.key) {
    return `"${target.note?.says ?? target.key}" cannot stand ${axis[2]} itself`;
  }
  const s = says === undefined ? (page as Spot) : putWord(ctx, says, [0, 0]);
  ctx.fresh.delete(s);
  const [way, sign] = axis;
  const g = spotGap(s, target, way, sign, ctx.arrows);
  [s.x, s.y] = [anchor.x, anchor.y];
  moveBy(s, way, sign > 0 ? size(anchor, way) + g : -size(s, way) - g);
  settle(activeOf(ctx), axis, [s], anchor, target, ctx.arrows);
  const shown = says === undefined ? label : JSON.stringify(s.note?.says ?? says);
  return [`${says === undefined ? `${shown} is now` : `wrote ${shown}`} ${axis[2]} ${tLabel}`];
}

function readTarget(ctx: Ctx, clause: string): readonly [Axis, Spot, string] | string {
  const parsed = readSideAxis(clause);
  if (!parsed) {
    return `expected \`above\`, \`below\`, \`right of\` or \`left of\`, not \`${clause}\``;
  }
  const [axis, raw] = parsed;
  if (raw === "") {
    return `missing what it stands ${axis[2]}`;
  }
  const q = unquote(raw);
  if (q === undefined && isOpen(raw)) {
    return "missing closing quote";
  }
  if (q !== undefined) {
    const w = findWord(ctx.spots, q);
    return w ? [axis, w, JSON.stringify(w.note?.says ?? q)] : missWord(ctx, q);
  }
  const name = bare(raw);
  const p = resolvePage(ctx, name);
  return p ? [axis, p, p.key] : missPage(ctx.spots, name);
}

function resolvePage({ spots, moved }: Ctx, name: string): Spot | undefined {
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
