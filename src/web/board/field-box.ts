// How a box looks while somebody types into it, and where the field lies over it. The page lays out with the new words at
// once, so neighbors make room and nothing jumps when typing ends.
import { canWrap, isGiven, topOf } from "#board/labels";
import { cellAt, rectOf } from "#board/lay";
import type { Rect } from "#board/rect";
import { rectOnPane } from "#board/view";
import { call, write } from "#board/write";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import {
  type Box,
  examplesOf,
  isOpenChoice,
  isPart,
  looksLikeField,
  speaks,
  type Tree,
} from "#bones/tree";
import { changed, Preview } from "#web/board/preview";
import type { Surface } from "#web/board/surface";

type Sheet = Surface["sheets"]["all"][number];
type Cell = ReturnType<typeof cellAt>;

/** With smaller letters, an iPhone comes closer by itself. */
export const LEAST = 16;
/** The room beside its words, and behind the last letter for the caret. */
export const PAD = 6;
const CARET = 8;

export interface BoxStyle {
  readonly rect: Rect;
  readonly size: number;
  readonly line: number;
  readonly align: "left" | "center";
  readonly pad?: string;
  readonly weight?: number;
  readonly font?: string;
  readonly round?: number;
  readonly wraps?: boolean;
  readonly canGrowDown?: boolean;
}

/** What the field begins with for a box, and what it asks for while empty. */
export function openingOf(box: Box, isName: boolean): readonly [says: string, hint: string] {
  const isSpoken = speaks(box.kind) && !isName;
  const words = box.kind === "choice" ? examplesOf(box).join("\n") : (box.words ?? "");
  const says = isSpoken ? words : isGiven(box) ? "" : box.name;
  return [says, isSpoken ? (isOpenChoice(box) ? "One per line" : "What it says") : box.name];
}

export class TypedPreview {
  private last:
    | {
        readonly laid: Sheet["laid"];
        readonly key: string;
        readonly preview: Preview | undefined;
      }
    | undefined;

  sync(
    surface: Surface,
    typed: { readonly path: string; readonly isName: boolean } | undefined,
    raw: string,
  ): void {
    const target = typed && targetOf(surface, typed.path);
    if (!typed || !target) {
      this.clear(surface);
      return;
    }
    const [sheet] = target;
    const key = `${typed.isName ? "n" : "w"}:${typed.path}:${raw}`;
    if (this.last?.laid === sheet.laid && this.last.key === key) {
      this.restore(surface);
      return;
    }
    const preview = previewFor(surface, target, typed, raw);
    this.apply(surface, preview);
    this.last = { laid: sheet.laid, key, preview };
  }
  private restore(surface: Surface): void {
    if (this.last?.preview && surface.plan === undefined) {
      surface.plan = this.last.preview;
    }
  }
  private apply(surface: Surface, preview: Preview | undefined): void {
    if (preview) {
      surface.plan = preview;
    } else if (surface.plan === this.last?.preview) {
      surface.plan = undefined;
    }
  }
  clear(surface: Surface): void {
    if (this.last?.preview && surface.plan === this.last.preview) {
      surface.plan = undefined;
    }
    this.last = undefined;
  }
}

function targetOf(surface: Surface, path: string): readonly [Sheet, Box] | undefined {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const box = sheet && entryAt(sheet.laid.tree, path)?.box;
  return sheet && box ? [sheet, box] : undefined;
}
function previewFor(
  surface: Surface,
  [sheet, box]: readonly [Sheet, Box],
  { path, isName }: { readonly path: string; readonly isName: boolean },
  raw: string,
): Preview | undefined {
  const changes = changesFor(sheet.laid.tree, box, path, raw, isName);
  const ghosts = changed([sheet], changes, path).map(
    (one) => ({ ...one, isAtOnce: true }) as const,
  );
  return changes.length > 0 ? new Preview(ghosts, surface, [sheet]) : undefined;
}
function changesFor(
  tree: Tree,
  box: Box,
  path: string,
  raw: string,
  isName: boolean,
): readonly Change[] {
  if (isName || !speaks(box.kind)) {
    return call(tree, path, raw);
  }
  if (raw !== "" && raw.trim() === "") {
    return [{ do: "set", box: path, facts: { words: raw } }];
  }
  const changes = write(tree, path, raw);
  if (raw === raw.trim() || box.kind === "choice") {
    return changes;
  }
  return changes.length === 0
    ? [{ do: "set", box: path, facts: { words: raw } }]
    : changes.map((one) =>
        one.do === "set" && one.box === path
          ? { ...one, facts: { ...one.facts, words: raw } }
          : one,
      );
}

/** Where the states of a box stand. For a page, that's above it. */
export function styleForCorner(
  surface: Surface,
  path: string,
  shown: string,
  { x, y, wide }: Rect,
): BoxStyle {
  const line = LEAST * 1.75;
  const letters = { ...surface.looks.skin.words, size: LEAST };
  const own = Math.max(130, surface.looks.wideOf(shown, letters) + PAD * 2 + CARET);
  const isPage = !path.includes(".");
  const top = isPage ? y - line - 4 : y - line / 2;
  return {
    rect: { x: x + wide - own - 4, y: top, wide: own, high: line },
    size: LEAST,
    line,
    align: "left",
  };
}

/**
 * The name of a page stands above it, that of an empty box in its middle, and any other one at its edge. What speaks
 * fills its box, and what an arrow does stands where the arrow has its words.
 */
export function styleForOver(
  surface: Surface,
  typed: { readonly path: string; readonly isName: boolean } | undefined,
  shown: string,
  seen: Rect,
): BoxStyle {
  if (!typed) {
    return arrowStyle(surface, shown, seen);
  }
  const { path, isName } = typed;
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const at = sheet ? sheet.glide.numberOf(path) : -1;
  const cell = sheet && at >= 0 ? cellAt(sheet.glide.goal.page, at) : undefined;
  if (sheet && cell && at > 0 && isBoxWords(cell, isName)) {
    return speakingStyle(surface, sheet, cell, shown, !speaks(cell.box.kind));
  }
  return labelStyle(surface, path, cell, shown, seen);
}
const isBoxWords = (cell: Cell, isName: boolean): boolean =>
  !cell.holds &&
  !isOpenChoice(cell.box) &&
  ((!isName && speaks(cell.box.kind)) || isPart(cell.box.kind));
function arrowStyle(surface: Surface, shown: string, seen: Rect): BoxStyle {
  const line = LEAST * 1.75;
  const letters = { ...surface.looks.skin.words, size: LEAST };
  const own = Math.max(150, surface.looks.wideOf(shown, letters) + PAD * 2 + CARET);
  const [x, y] = [seen.x + (seen.wide - own) / 2, seen.y + (seen.high - line) / 2];
  return { rect: { x, y, wide: own, high: line }, size: LEAST, line, align: "center" };
}
function labelStyle(
  surface: Surface,
  path: string,
  cell: Cell | undefined,
  shown: string,
  seen: Rect,
): BoxStyle {
  const line = LEAST * 1.75;
  const isTop = !path.includes(".");
  const weight = isTop ? 600 : 400;
  const letters = { ...surface.looks.skin.words, size: LEAST, weight };
  const own = Math.max(isTop ? 160 : 120, surface.looks.wideOf(shown, letters) + PAD * 2 + CARET);
  if (isTop) {
    return {
      rect: { x: seen.x - PAD, y: seen.y - line - 4, wide: own, high: line },
      ...{ size: LEAST, line, align: "left", weight },
    };
  }
  if (cell?.holds) {
    return {
      rect: { x: seen.x + 4, y: seen.y - line / 2, wide: own, high: line },
      ...{ size: LEAST, line, align: "left" },
    };
  }
  const [x, y] = [seen.x + (seen.wide - own) / 2, seen.y + (seen.high - line) / 2];
  return { rect: { x, y, wide: own, high: line }, size: LEAST, line, align: "center" };
}

function speakingStyle(
  surface: Surface,
  sheet: Sheet,
  cell: Cell,
  shown: string,
  isPartName: boolean,
): BoxStyle {
  const { view, pane, looks } = surface;
  const { padX, lead, tail, middle, words, round } = cell.look;
  // These stay as large as they are, whatever somebody types.
  const isStill = isPartName || looksLikeField(cell.box.kind);
  const wraps = !isPartName && canWrap(cell);
  const zoom = Math.max(LEAST / words.size, view.zoom);
  const [size, line] = [words.size * zoom, words.line * zoom];
  const letters = { ...words, size, line };
  const raw = rectOf(sheet.glide.part, cell.at);
  const rawWide = Math.max(0, raw.wide - lead - tail);
  const roomWide = Math.max(rawWide, roomFor(sheet, cell, raw.wide, isStill) - lead - tail);
  const extraPad = Math.max(0, PAD - padX * zoom);
  const padH = padX * zoom + extraPad;
  const rows = shown.split("\n");
  const textWide = Math.max(...rows.map((row) => looks.wideOf(row, letters)));
  const { means, part } = sheet.glide.goal;
  const rulerLines = wraps ? means.ruler.linesOf(part, cell.at) : [];
  const hasSoftWrap = wraps && (isStill || rulerLines.length > rows.length);
  const baseInner = Math.max(0, rawWide - padX * 2) * zoom;
  const maxInner = Math.max(baseInner, (roomWide - padX * 2) * zoom);
  const inner = hasSoftWrap
    ? baseInner + 2
    : isStill
      ? baseInner
      : Math.max(baseInner, Math.min(maxInner, textWide) + CARET);
  const wide = inner + padH * 2;
  const linesCount = wraps ? Math.max(1, rulerLines.length, rows.length) : 1;
  const topInBox = topOf(cell, raw.high, linesCount);
  const high = raw.high * zoom;
  const seen = rectOnPane(view, pane, {
    ...{ x: sheet.at[0] + raw.x + lead, y: sheet.at[1] + raw.y },
    ...{ wide: rawWide, high: raw.high },
  });
  const x =
    cell.sits[0] === "middle" || middle
      ? seen.x + (seen.wide - wide) / 2
      : cell.sits[0] === "end"
        ? seen.x + seen.wide + extraPad - wide
        : seen.x - extraPad;
  const y = seen.y + (seen.high - high) / 2;
  return {
    rect: { x, y, wide, high },
    ...{ size, line, align: middle ? "center" : "left" },
    pad: `${Math.round(topInBox * zoom)}px ${Math.round(padH)}px`,
    ...{ weight: words.weight, font: words.font, round: Math.max(6, round * zoom) },
    ...{ wraps, canGrowDown: !isStill && cell.size[1] < 0 },
  };
}

function roomFor(sheet: Sheet, cell: Cell, wide: number, isStill: boolean): number {
  if (isStill || cell.size[0] >= 0 || cell.up < 0) {
    return wide;
  }
  const parent = cellAt(sheet.glide.goal.page, cell.up);
  if (parent.along === 0 && !cell.box.rest) {
    return Number.POSITIVE_INFINITY;
  }
  const inner = (sheet.glide.part.w[cell.up] ?? wide) - parent.look.padX * 2 - parent.look.lead;
  return Math.max(wide, inner);
}
