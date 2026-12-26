// How big words are where there is no HTML to ask: on a board, and in a test. Lines end where a
// browser ends them. Only how wide a few letters are has to come from outside.
import type { Part } from "#engine/given";
import type { Ruler } from "#engine/layout";
import type { Cell } from "#engine/page";
import type { Letters } from "#skin/skin";

/** How wide a piece of a line is, in pixels of the page. A canvas knows, and in a test a table does. */
export type Widths = (text: string, letters: Letters) => number;

/** One line: from which letter to which, and how wide they are. */
export interface Line {
  readonly from: number;
  readonly to: number;
  readonly wide: number;
}
export interface BoardRuler extends Ruler {
  /** The lines in which the words of a box stand, once it's laid out. */
  readonly linesOf: (part: Part, at: number) => readonly Line[];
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
      const { padX, lead } = (part.list.cells[at] as Cell).look;
      return wordsAt(part, at).linesIn((part.w[at] ?? 0) - padX * 2 - lead);
    },
    wide: (part, at) => wordsAt(part, at).wide,
    lines: (part, at, room) => wordsAt(part, at).linesIn(room).length,
    // On a board nobody gives a list its rows, and nothing has a scroll bar.
    rows: () => [],
    bar: () => 0,
  };
}
/** Whoever types makes a new text with every letter. */
const MOST = 5000;

/** What stays together in a line. */
interface Piece extends Line {
  /** With the spaces behind it. At the end of a line those may stick out. */
  readonly whole: number;
}
const EAST = String.raw`\u3040-\u30ff\u3400-\u9fff\uff00-\uffef`;
/** A line can end behind a space, behind a hyphen, and behind every sign of Chinese and Japanese. */
const PIECE = new RegExp(String.raw`(?:[${EAST}]|[^\s${EAST}-]+-*|-+)[^\S\n]*|[^\S\n]+`, "g");
/** Sizes are sums, so they're never exact to the last digit. */
const NOTHING = 0.01;

class Words {
  /** How wide they are in one piece. */
  readonly wide: number;
  private readonly says: string;
  private readonly wideOf: (text: string) => number;
  /** The words themselves can ask for a new line. For each of those, its pieces. */
  private readonly rows: readonly (readonly Piece[])[];
  /** While somebody moves a box around, most of the others keep their room. */
  private last: { readonly room: number; readonly lines: readonly Line[] } | undefined;

  constructor(says: string, wideOf: (text: string) => number) {
    this.says = says;
    this.wideOf = wideOf;
    let from = 0;
    this.rows = says.split("\n").map((row) => {
      const pieces = (row.match(PIECE) ?? [""]).map((text): Piece => {
        const letters = text.trimEnd();
        const piece = {
          from,
          to: from + letters.length,
          wide: wideOf(letters),
          whole: wideOf(text),
        };
        from += text.length;
        return piece;
      });
      from += 1;
      return pieces;
    });
    this.wide = Math.max(
      ...this.rows.map((pieces) => pieces.reduce((sum, { whole }) => sum + whole, 0)),
    );
  }

  linesIn(room: number): readonly Line[] {
    if (this.last?.room !== room) {
      this.last = { room, lines: this.rows.flatMap((pieces) => this.fill(pieces, room)) };
    }
    return this.last?.lines ?? [];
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
      const wide = this.wideOf(letter);
      if (line.to > line.from && line.wide + wide > room + NOTHING) {
        lines.push(line);
        line = { from: line.to, to: line.to, wide: 0 };
      }
      line = { from: line.from, to: line.to + letter.length, wide: line.wide + wide };
    }
    return [...lines, line];
  }
}
