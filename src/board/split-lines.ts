// Splits mixed board and drawing lines so board commands (`line up`, `put`, `write`, sentence
// `rename`/`remove`, and top-level board sides on `add`/`set`/`move`) run in `tellBoard` while all
// drawing lines go to `change` with their original line numbers intact. Lines about a walk are apart from both.
import type { ActiveNote } from "#board/beside";
import type { Lies, Notes } from "#board/rows";
import { SIDE_LEAD, SIDE_WORDS } from "#board/settle";
import { isAboutSteps } from "#board/walk-lines";
import {
  arrowLine,
  type Ask,
  asksIn,
  canonicalVerb,
  splitMove,
  withKnownNames,
} from "#bones/lines";
import { nameSaid } from "#bones/names";
import { readArrow, rowsIn } from "#bones/text";
import { entries } from "#bones/tree";
import { seek } from "#bones/address";
import { bare, head, readFact, split } from "#bones/words";

export { tellSteps } from "#board/walk-lines";

export type Task = readonly [number, string];

const BOARD_SIDE = new RegExp(
  `^(?:${SIDE_LEAD.source.slice(1)})?(?:${SIDE_WORDS})(?:\\s+.*)?$`,
  "i",
);
const COLON_FREE_QUOTED = /^("(?:[^"\\]|\\.)*")\s+(.+)$/;
const COLON_FREE_PLAIN = new RegExp(
  `^(.+?)(?<=\\S)\\s+((?:to the\\s+(?:right|left)\\s+of|\\d+(?:\\.\\d+)? ?px\\s+(?:${SIDE_WORDS})|${SIDE_WORDS})(?:\\s+.*)?)$`,
  "i",
);
const TOP_LEVEL = /^(?:(?:into|in|to|at|on) )?(?:the )?top level$/i;

export const firstLine = (says: string): string => says.split("\n", 1)[0] ?? says;

export const unquote = (s: string): string | undefined =>
  s.startsWith('"') && s.endsWith('"') && s.length >= 2 ? readFact(s)?.words : undefined;

/** Whether a line is about a page whose name begins with quotes, but only has its signs in them: `remove "→" Paid`. */
function isAboutSigned(said: string): boolean {
  const [subject] = head(/^(?:remove|delete|rename)\s+(".*)$/i.exec(said)?.[1] ?? "");
  return unquote(subject) === undefined && nameSaid(subject) !== subject;
}

export function noteList(notes: Notes): readonly ActiveNote[] {
  return Array.isArray(notes) ? notes : [...(notes as ReadonlyMap<string, ActiveNote>).values()];
}

/** The same lines, with quotes in the names that they begin with. What somebody has said on the board is no name. */
export const withNames = ({ tree, notes }: Lies, lines: string): string =>
  withKnownNames(
    tree,
    lines,
    noteList(notes).map(({ says }) => firstLine(says)),
  );

export function splitQuotedClause(body: string): readonly [string, string] | undefined {
  const qm = COLON_FREE_QUOTED.exec(body);
  return qm?.[1] !== undefined && qm[2] !== undefined ? [qm[1], qm[2].trim()] : undefined;
}

export function splitColonFree(body: string): readonly [string, string] | undefined {
  const quoted = splitQuotedClause(body);
  if (quoted && BOARD_SIDE.test(quoted[1])) {
    return quoted;
  }
  const pm = COLON_FREE_PLAIN.exec(body);
  if (pm?.[1] !== undefined && pm[2] !== undefined && BOARD_SIDE.test(pm[2].trim())) {
    return [pm[1].trim(), pm[2].trim()];
  }
  return undefined;
}

type SplitState = readonly [
  out: string[],
  tasks: Task[],
  top: Set<string>,
  inner: Set<string>,
  notes: Set<string>,
];

const rememberNote = (notes: Set<string>, says: string | undefined): void => {
  if (says !== undefined && says !== "") {
    notes.add(says);
    notes.add(firstLine(says));
  }
};

const isNoteName = (q: string, [, , top, inner, notes]: SplitState): boolean =>
  notes.has(q) || notes.has(firstLine(q)) || (!top.has(q) && !inner.has(q));

/** The lines about the board, then all that are for `change`, and those about the steps of its walk. */
export function splitBoardLines(
  lies: Lies,
  lines: string,
): readonly [tasks: readonly Task[], others: string, steps: readonly Task[]] {
  const out = lines.split("\n");
  const [tasks, steps]: [Task[], Task[]] = [[], []];
  const top = new Set(lies.tree.boxes.map((b) => b.name));
  const inner = new Set(
    entries(lies.tree).flatMap((e) => (e.parent === undefined ? [] : [e.box.name])),
  );
  const notes = new Set<string>();
  for (const n of noteList(lies.notes)) {
    // What a step says stands nowhere on the board, so nobody can put it anywhere.
    rememberNote(notes, n.step ? undefined : n.says);
  }
  const state: SplitState = [out, tasks, top, inner, notes];
  const isKnown = (name: string): boolean => typeof seek(lies.tree, bare(name)) === "object";
  // Also one that a line before this one has added.
  const isBox = (name: string): boolean => top.has(name) || inner.has(name) || isKnown(name);
  for (const ask of asksIn(lines)) {
    if (ask.below.length === 0 && isAboutSteps(ask.said, isBox)) {
      steps.push([ask.line, ask.said]);
      out[ask.line - 1] = "";
      continue;
    }
    const arrow = arrowLine(ask.said, isKnown);
    if (arrow !== undefined) {
      out[ask.line - 1] = arrow;
    } else if (readArrow(ask.said)) {
      continue;
    } else if (isAboutSigned(ask.said) || !takeDirectBoardLine(ask, state)) {
      takeSideFromChange(ask, state);
    }
  }
  const joined = out.join("\n");
  return [tasks, rowsIn(joined).length > 0 ? joined : "", steps];
}

function takeDirectBoardLine(ask: Ask, state: SplitState): boolean {
  const [out, tasks, top, inner, notes] = state;
  const { line, said, below } = ask;
  if (below.length > 0) {
    return false;
  }
  if (/^(?:line\s+up|put|write)(?:\s|:|$)/i.test(said) || /^(?:remove|delete)\s+"/i.test(said)) {
    const body = said.replace(/^(?:line\s+up|put|write)\b/i, "").trim();
    const headed = head(body);
    const [rawSubj] = headed[1] === "" ? (splitQuotedClause(body) ?? [body]) : headed;
    rememberNote(notes, unquote(rawSubj));
    tasks.push([line, said]);
    out[line - 1] = "";
    return true;
  }
  if (/^rename\s+"/i.test(said)) {
    const [rawOld, rawNew] = head(said.replace(/^rename\s+/i, "").trim());
    const q = unquote(rawOld);
    if (!hasInnerPath(rawOld) && (q === undefined || isNoteName(q, state))) {
      rememberNote(notes, unquote(rawNew));
      tasks.push([line, said]);
      out[line - 1] = "";
      return true;
    }
  }
  if (/^move\s+/i.test(said)) {
    const body = said.replace(/^move\s+/i, "").trim();
    const free = head(body)[1] === "" ? splitColonFree(body) : undefined;
    if (free && canTakeFreeMove(free[0], state, top, inner)) {
      const subj = free[0].startsWith('"') ? free[0] : bare(free[0]);
      tasks.push([line, `put ${subj}: ${free[1]}`]);
      out[line - 1] = "";
      return true;
    }
  }
  return false;
}

function canTakeFreeMove(
  subj: string,
  state: SplitState,
  top: ReadonlySet<string>,
  inner: ReadonlySet<string>,
): boolean {
  if (hasInnerPath(subj)) {
    return false;
  }
  if (subj.startsWith('"')) {
    const q = unquote(subj);
    return q === undefined || isNoteName(q, state);
  }
  const leaf = leafOf(bare(subj));
  return top.has(leaf) || !inner.has(leaf);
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
  const [, , top, inner] = state;
  const m = /^(add|create|set|change|move|rename|remove|delete)\s+/i.exec(ask.said);
  if (!m) {
    return;
  }
  const verb = canonicalVerb((m[1] ?? "").toLowerCase());
  const tail = ask.said.slice(m[0].length).trim();
  const isKnown = (name: string): boolean => top.has(bare(name)) || inner.has(leafOf(bare(name)));
  const [rawAddr, about] = verb === "move" ? splitMove(tail, isKnown) : head(tail);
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
  const target = rawAddr.startsWith('"') && /[:.,]/.test(name) ? rawAddr : name;
  top.add(name);
  for (const r of ask.below) {
    const child = bare(head(r.text)[0]);
    if (child !== "") {
      inner.add(child);
    }
  }
  stripSides(ask.line, "add", rawAddr, target, parts, state);
}

function isQuotedSideEdit(
  rawAddr: string,
  inPath: boolean,
  parts: readonly string[],
  state: SplitState,
): boolean {
  if (inPath || !rawAddr.startsWith('"') || parts.length === 0) {
    return false;
  }
  const q = unquote(rawAddr);
  return (q === undefined || isNoteName(q, state)) && parts.every((p) => BOARD_SIDE.test(p));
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
  if (isQuotedSideEdit(rawAddr, inPath, parts, state)) {
    stripSides(line, verb, rawAddr, rawAddr, parts, state);
    return;
  }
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
