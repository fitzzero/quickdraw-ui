// How big words are where there is no HTML to ask: on a board, and in a test. Lines end where a
// browser ends them. Only how wide a few letters are has to come from outside.
import { isOpenChoice } from "#bones/tree";
import { isWrong, newPart, type Part } from "#engine/given";
import type { Ruler } from "#engine/layout";
import { boardOptionsOf } from "#engine/options";
import type { Cell, Cells } from "#engine/page";
import type { Letters } from "#skin/skin";

/** How wide a piece of a line is, in pixels of the page. A canvas knows, and in a test a table does. */
export type Widths = (text: string, letters: Letters) => number;

/** One line: from which letter to which, and how wide they are. */
export interface Line {
  readonly from: number;
  readonly to: number;
  readonly wide: number;
  /** Clamped words ran out of room here and end with "…". */
  readonly hasEllipsis?: boolean | undefined;
}
export interface BoardRuler extends Ruler {
  /** The lines in which the words of a box stand, once it's laid out. */
  readonly linesOf: (part: Part, at: number) => readonly Line[];
  readonly wideOf: Widths;
}

/**
 * A ruler for pages that have no HTML. It remembers all words that it has seen. So once a font has
 * arrived and letters have another width, a board needs a new one.
 */
export function newRuler(widths: Widths): BoardRuler {
  const known = new WeakMap<Letters, Map<string, Words>>();
  const wordsAt = ({ list, words }: Part, at: number): Words => {
    const { words: letters } = (list.cells[at] as Cell).look;
    const says = words[at] ?? "";
    const others = known.get(letters) ?? new Map<string, Words>();
    known.set(letters, others);
    let own = others.get(says);
    if (!own) {
      own = new Words(says, (text) => widths(text, letters));
      if (others.size > MOST) {
        others.clear();
      }
      others.set(says, own);
    }
    return own;
  };
  return {
    linesOf: (part, at) => {
      const cell = part.list.cells[at] as Cell;
      const { padX, lead, tail } = cell.look;
      return wordsAt(part, at).linesIn((part.w[at] ?? 0) - padX * 2 - lead - tail, cell.clamp);
    },
    wide: (part, at) => wordsAt(part, at).wide,
    word: (part, at) => wordsAt(part, at).word,
    wideOf: widths,
    lines: (part, at, room) =>
      wordsAt(part, at).linesIn(room, (part.list.cells[at] as Cell).clamp).length,
    // On a board nobody gives a list its rows, except the example options of an open choice, and nothing has a scroll bar.
    rows: (part, at) => rowsOf(part, at),
    bar: () => 0,
    // Whoever looks at a menu sees it, also when its button belongs to another state. Then it lies at an edge of its page.
    stays: () => true,
  };
}
const openRows = new WeakMap<Part, Map<string, readonly Part[]>>();
function rowsOf(part: Part, at: number): readonly Part[] {
  const cell = part.list.cells[at];
  if (!cell?.rows || !isOpenChoice(cell.box)) {
    return [];
  }
  const { disabled } = cell.box;
  const wrong = isWrong(part.given[at]);
  const key = `${at}:${disabled === true}:${wrong}`;
  let onPart = openRows.get(part);
  if (!onPart) {
    onPart = new Map();
    openRows.set(part, onPart);
  }
  let rows = onPart.get(key);
  if (!rows) {
    rows = boardOptionsOf(cell.box).map(({ says }, k) => {
      const row = newPart(cell.rows as Cells);
      row.isThere[0] = true;
      row.words[0] = says;
      row.given[0] = {
        on: k === 0,
        ...(disabled && { onToggle: null }),
        ...(wrong && { wrong: true }),
      };
      return row;
    });
    onPart.set(key, rows);
  }
  return rows;
}
/** The lines of a few words that stand in no box. */
export const linesOf = (
  says: string,
  wideOf: (text: string) => number,
  room: number,
  clamp?: number,
): readonly Line[] => new Words(says, wideOf).linesIn(room, clamp);
/** Whoever types makes a new text with every letter. */
const MOST = 5000;

/** What stays together in a line. */
interface Piece extends Line {
  /** With the spaces behind it. At the end of a line those may stick out. */
  readonly whole: number;
}
const EAST = String.raw`\u3040-\u30ff\u3400-\u9fff\uff00-\uffef`;
/** No line ends with one of these, */
const OPEN = "「『（［｛〔〈《【";
/** and none begins with one of those. */
const SHUT = "、。，．・：；？！々ゝゞヽヾ」』）］｝〕〉》】";
/** A line can end behind every other sign of Chinese and Japanese, */
const SIGN = `(?![${OPEN}${SHUT}])[${EAST}]`;
/** and behind a word, behind a hyphen in it, and behind the question mark of a web address. */
const LETTER = String.raw`[^\s${EAST}${OPEN}${SHUT}]`;
const WORD = String.raw`${LETTER}+?(?:-+|\?(?=\w)|(?!${LETTER}))`;
const PIECE = new RegExp(
  String.raw`(?:[${OPEN}]*(?:${SIGN}|${WORD})[${SHUT}]*|[${OPEN}${SHUT}]+)\s*|\s+`,
  "g",
);
/** What takes the rest gets it in 64ths of a pixel. So it can be that much narrower than its own words. */
const NOTHING = 0.02;

class Words {
  /** How wide they are in one piece. */
  readonly wide: number;
  private readonly says: string;
  private readonly wideOf: (text: string) => number;
  /** The words themselves can ask for a new line. For each of those, its pieces. */
  private readonly rows: readonly (readonly Piece[])[];
  /** While somebody moves a box around, most of the others keep their room. */
  private last:
    | { readonly room: number; readonly clamp: number | undefined; readonly lines: readonly Line[] }
    | undefined;

  constructor(says: string, wideOf: (text: string) => number) {
    this.says = says;
    this.wideOf = wideOf;
    let from = 0;
    this.rows = says.split("\n").map((row) => {
      let before = "";
      const pieces = (row.match(PIECE) ?? [""]).map((text): Piece => {
        const letters = text.trimEnd();
        // Behind another word, one can stand a bit closer to it, as in Arabic.
        const left = wideOf(before);
        const [wide, whole] = [wideOf(before + letters) - left, wideOf(before + text) - left];
        const piece = { from, to: from + letters.length, wide, whole };
        from += text.length;
        before = text;
        return piece;
      });
      from += 1;
      return pieces;
    });
    this.wide = Math.max(
      ...this.rows.map((pieces) => pieces.reduce((sum, { whole }) => sum + whole, 0)),
    );
  }

  /** How wide the longest piece is. Only a table asks for that, because no column of it gets narrower. */
  get word(): number {
    return Math.max(...this.rows.flatMap((pieces) => pieces.map(({ wide }) => wide)));
  }
  linesIn(room: number, clamp?: number): readonly Line[] {
    if (this.last?.room !== room || this.last.clamp !== clamp) {
      this.last = { room, clamp, lines: this.measure(room, clamp) };
    }
    return this.last?.lines ?? [];
  }
  private measure(room: number, clamp?: number): readonly Line[] {
    if (clamp === undefined) {
      return this.rows.flatMap((pieces) => this.fill(pieces, room));
    }
    if (clamp === 1) {
      const newline = this.says.indexOf("\n");
      const end = newline < 0 ? this.says.length : newline;
      const wide = this.wideOf(this.says.slice(0, end));
      if (newline < 0 && wide <= room + NOTHING) {
        return [{ from: 0, to: end, wide }];
      }
      return [this.ellipsize(0, end, room)];
    }
    const all = this.rows.flatMap((pieces) => this.fill(pieces, room));
    if (all.length <= clamp) {
      return all;
    }
    const kept = all.slice(0, clamp);
    const last = kept[clamp - 1] as Line;
    kept[clamp - 1] = this.ellipsize(last.from, last.to, room);
    return kept;
  }
  /** Trims `[from, to)` by grapheme so `prefix + "…"` fits within `room + NOTHING`. */
  private ellipsize(from: number, to: number, room: number): Line {
    const ellW = this.wideOf("…");
    const full = this.wideOf(this.says.slice(from, to));
    if (full + ellW <= room + NOTHING) {
      return { from, to, wide: full + ellW, hasEllipsis: true };
    }
    const stops = graphemeStops(this.says, from, to);
    let low = 0;
    let high = stops.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      const cut = stops[mid] ?? from;
      if (this.wideOf(this.says.slice(from, cut)) + ellW <= room + NOTHING) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    if (low === 0 && stops.length > 1) {
      const firstEnd = stops[1] ?? to;
      return { from, to: firstEnd, wide: this.wideOf(this.says.slice(from, firstEnd)) };
    }
    const cut = stops[low] ?? from;
    return {
      from,
      to: cut,
      wide: this.wideOf(this.says.slice(from, cut)) + ellW,
      hasEllipsis: true,
    };
  }
  /** Puts as many pieces into each line as fit. */
  private fill(pieces: readonly Piece[], room: number): readonly Line[] {
    const lines: Line[] = [];
    let line: Line | undefined;
    let next = 0;
    for (const piece of pieces) {
      if (line && next + piece.wide > room + NOTHING) {
        lines.push(line);
        line = undefined;
      }
      if (piece.wide > room + NOTHING) {
        lines.push(...this.cut(piece, room));
        line = lines.pop();
        next = (line?.wide ?? 0) + piece.whole - piece.wide;
      } else {
        const before = line ? next : 0;
        line = { from: line?.from ?? piece.from, to: piece.to, wide: before + piece.wide };
        next = before + piece.whole;
      }
    }
    return line ? [...lines, line] : lines;
  }
  /** One that is too long for a whole line ends anywhere, with at least one letter in each. */
  private cut({ from, to }: Piece, room: number): readonly Line[] {
    const lines: Line[] = [];
    let line: Line = { from, to: from, wide: 0 };
    for (const letter of this.says.slice(from, to)) {
      const next = line.to + letter.length;
      const wide = this.wideOf(this.says.slice(line.from, next));
      if (line.to > line.from && wide > room + NOTHING) {
        lines.push(line);
        line = { from: line.to, to: next, wide: this.wideOf(letter) };
      } else {
        line = { from: line.from, to: next, wide };
      }
    }
    return [...lines, line];
  }
}

let segmenter: Intl.Segmenter | undefined;
function graphemeStops(says: string, from: number, to: number): readonly number[] {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const stops = [from];
  for (const { index, segment } of segmenter.segment(says.slice(from, to))) {
    stops.push(from + index + segment.length);
  }
  return stops;
}
