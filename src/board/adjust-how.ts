// The changes for how a box is: which way its own boxes go, what is so or not, and in which state of the box around it it's
// there.
import type { Change } from "#bones/act";
import type { Way } from "#bones/place";
import { whyNoRest } from "#bones/resolve";
import { type Box, isSame, type Lines, mostOf, normalizedLines } from "#bones/tree";
import {
  aboutBox,
  choiceOrderOf,
  columnOf,
  type Flag,
  isFlagged,
  type Order,
  orderOf,
  type There,
  thereIn,
} from "#board/about";
import { saidIn, sized, SIZES, tellWidth } from "#board/adjust-size";
import { Draft } from "#board/draft";
import { hasNoEnd, type Home, homeAt } from "#board/home";
import { hasContent, type Kid, type Laid, rectOf } from "#board/lay";
import { size } from "#board/rect";

/** What is in it goes from left to right from now on, or from top to bottom, also when those are the rows of a table. */
function choiceInOrder(path: string, box: Box, to: Order): readonly Change[] {
  if (to === "table" || choiceOrderOf(box) === to) {
    return [];
  }
  const draft = new Draft();
  if (to === "list") {
    draft.set(path, {}, [
      "row",
      "wraps",
      "column",
      ...(box.takes === "search" ? [] : (["several"] as const)),
    ]);
  } else {
    draft.set(path, { [to]: true }, [
      ...(to === "row" ? (["column"] as const) : (["row", "wraps"] as const)),
      ...(box.takes === undefined ? [] : (["takes"] as const)),
    ]);
  }
  return draft.changes;
}
/** What is in it goes from left to right from now on, or from top to bottom, also when those are the rows of a table. */
export function inOrder(laid: Laid, path: string, to: Order): readonly Change[] {
  const there = thereIn(laid, path);
  const { cell, box } = there ?? {};
  if (!there || !cell || !box) {
    return [];
  }
  if (box.kind === "choice" && !cell.holds) {
    return choiceInOrder(path, box, to);
  }
  const was = orderOf(box);
  if (to === "list" || was === to) {
    return [];
  }
  const draft = new Draft();
  const [way, isOther] = [to === "row" ? 0 : 1, (was === "row") !== (to === "row")] as const;
  if (isOther) {
    if (box.scrolls === undefined) {
      letGo(draft, path, box, SIZES[way]);
    } else {
      draft.changes.push(...noRestIn(laid, path, there));
    }
  }
  draft.set(path, to === "column" ? {} : { [to]: true }, droppedOrder(was, box));
  if (isOther) {
    const isEndless = box.scrolls !== undefined || hasNoEnd(laid, cell, way);
    homeAt(laid, cell.at).kids.forEach((kid) => keepThere(draft, kid, way, isEndless));
  }
  return draft.changes;
}
function droppedOrder(was: Order | undefined, box: Box): readonly ("row" | "wraps" | "table")[] {
  if (was === "column" || was === "list") {
    return [];
  }
  if (was === "table") {
    return ["table"];
  }
  return box.wraps ? ["row", "wraps"] : ["row"];
}
/**
 * One without a size of its own would be as good as gone. So those share the room, or stay as large as they are where that
 * has no end.
 */
function keepThere(
  draft: Draft,
  { box, cell, path, rect }: Kid,
  way: Way,
  isEndless: boolean,
): void {
  const isSaid = box[SIZES[way]] !== undefined || (way === 1 && box.lines !== undefined);
  const isOpen = !isSaid && (box.rest === true || !hasContent(cell));
  if (isOpen && isEndless) {
    const now = hasContent(cell) ? {} : { [SIZES[way]]: pixels(size(rect, way)) };
    draft.set(path, now, saidIn(box, ["rest"]));
  } else if (isOpen && !box.rest) {
    draft.set(path, { rest: true });
  }
}
/**
 * Whoever takes the rest does so the other way then. Nothing else may say how large it is there. But a field keeps its lines,
 * and is as wide as the column anyway.
 */
function letGo(draft: Draft, path: string, { inside = [] }: Box, long: "wide" | "high"): void {
  const next: Box = { name: "", ...(long === "wide" && { row: true }) };
  for (const kid of inside) {
    if (kid.rest && whyNoRest(kid, next) !== undefined) {
      const isLined = long === "high" && kid.lines !== undefined;
      draft.set(`${path}.${kid.name}`, {}, isLined ? ["rest"] : saidIn(kid, [long, "at"]));
    }
  }
}
const pixels = (exact: number): number => Math.max(1, Math.round(exact));

function linedMost(box: Box, path: string, lines: Lines | undefined): readonly Change[] {
  const next = lines === undefined ? undefined : normalizedLines(box.kind, lines);
  if (isSame(box.lines, next)) return [];
  const draft = new Draft();
  if (next === undefined) draft.set(path, {}, saidIn(box, ["lines"]));
  else draft.set(path, { lines: next });
  return draft.changes;
}
/** A field, title, text, button, or link has so many lines from now on. */
export function lined(laid: Laid, path: string, lines: Lines | undefined): readonly Change[] {
  const { box, home } = thereIn(laid, path) ?? {};
  const now = aboutBox(laid, path)?.lines;
  if (!box || !now) return [];
  if (now.isMost) return linedMost(box, path, lines);
  if (lines === undefined || isSame(box.lines, lines)) return [];
  const draft = new Draft();
  if (mostOf(lines) > 1) {
    draft.set(path, { lines });
  } else if ((now.count ?? 1) > 1) {
    // Whatever makes it higher goes. Across the others, the rest is no height.
    draft.set(path, {}, saidIn(box, ["lines", "high", ...(home?.along === 1 ? REST : [])]));
  }
  return draft.changes;
}
const REST = ["rest"] as const;

/** The other way round than it is now. */
export function flagged(laid: Laid, path: string, flag: Flag): readonly Change[] {
  const there = thereIn(laid, path);
  if (!there) {
    return [];
  }
  const { box } = there;
  const isOn = isFlagged(box, flag);
  const draft = new Draft();
  switch (flag) {
    case "rest":
      return there.cell.column
        ? columnRest(laid, path, there)
        : isOn
          ? noRest(there.home, there.kid)
          : takeRest(laid, path, there);
    case "over":
      return isOn ? backDown(path, box) : onTop(laid, path, box);
    case "from the end":
      // Without that, it still scrolls.
      draft.set(path, { scrolls: isOn || "from the end" });
      return draft.changes;
    case "wraps":
      return toggleWraps(laid, path, there, isOn);
    default:
      return togglePlainFlag(laid, path, there, flag, isOn);
  }
}
function toggleWraps(laid: Laid, path: string, there: There, isOn: boolean): readonly Change[] {
  const draft = new Draft();
  const { box } = there;
  if (!isOn) {
    draft.set(path, { wraps: true });
    return draft.changes;
  }
  if (box.scrolls === undefined) {
    for (const kid of box.inside ?? []) {
      if (kid.rest && kid.wide !== undefined) {
        draft.set(`${path}.${kid.name}`, {}, ["wide"]);
      }
    }
  } else {
    draft.changes.push(...noRestIn(laid, path, there));
  }
  draft.set(path, {}, ["wraps"]);
  return draft.changes;
}
function togglePlainFlag(
  laid: Laid,
  path: string,
  there: There,
  flag: Exclude<Flag, "rest" | "over" | "from the end" | "wraps">,
  isOn: boolean,
): readonly Change[] {
  const draft = new Draft();
  const { box } = there;
  if (flag === "scrolls" && !isOn && !(box.row && box.wraps)) {
    draft.changes.push(...noRestIn(laid, path, there));
  }
  draft.set(path, isOn ? {} : { [flag]: true }, isOn ? [flag] : []);
  return draft.changes;
}
/** In a table, the column of a box takes the rest. Where it can't follow from what is in it, it stays as wide as it is. */
function columnRest(laid: Laid, path: string, { cell, box }: There): readonly Change[] {
  const column = columnOf(laid, cell);
  if (!column?.isTeller) {
    // Only the head can say that. So wherever else it stands, it says nothing.
    return box.rest ? [{ do: "set", box: path, facts: {}, not: ["rest"] }] : [];
  }
  const { says, canFollow, rect } = column;
  const draft = new Draft();
  const back = canFollow ? undefined : pixels(rect.wide);
  tellWidth(draft, column, says === "rest" ? back : "rest");
  return draft.changes;
}
const takeRest = (laid: Laid, path: string, { home }: There): readonly Change[] =>
  home ? sized(laid, path, home.along, "rest") : [];
/** As large as its content, or as large as it is right now when it has none. */
function noRest(home: Home | undefined, kid: Kid | undefined): readonly Change[] {
  if (!home || !kid) {
    return [];
  }
  const { box, cell, path, rect } = kid;
  const hasSize = box[SIZES[home.along]] !== undefined;
  const now = { [SIZES[home.along]]: pixels(size(rect, home.along)) };
  return [{ do: "set", box: path, facts: hasSize || hasContent(cell) ? {} : now, not: ["rest"] }];
}
/** In a box that scrolls, the room has no end. So nothing can take the rest of it. */
function noRestIn(laid: Laid, path: string, { cell, box }: There): readonly Change[] {
  const home = homeAt(laid, cell.at);
  return (box.inside ?? [])
    .filter(({ rest }) => rest)
    .flatMap(({ name }) => {
      const kid = home.kids.find((one) => one.box.name === name);
      // One that isn't there right now has no size to keep.
      return kid
        ? noRest(home, kid)
        : [{ do: "set", box: `${path}.${name}`, facts: {}, not: ["rest"] } as const];
    });
}
/** So much of its page a dialog takes, and never more pixels than that. */
const [PART, MOST] = [0.84, 480];
/** Lays it on top of its page, as a dialog lies there. */
export function onTop({ part }: Laid, path: string, box: Box): readonly Change[] {
  const [page = ""] = path.split(".", 1);
  const wide = box.wide ?? Math.round(Math.min(MOST, rectOf(part, 0).wide * PART));
  const draft = new Draft();
  if (path !== page) {
    draft.set(path, { over: page, at: "middle", wide }, saidIn(box, ["rest"]));
  }
  return draft.changes;
}
/** Back to where it's written, and no longer at another box. */
export function backDown(path: string, box: Box): readonly Change[] {
  const draft = new Draft();
  draft.set(path, {}, saidIn(box, ["over", "at", "near"]));
  return draft.changes;
}
