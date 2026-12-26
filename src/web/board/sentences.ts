// The sentences that stand on the board itself, beside the pages. Nobody draws how wide one is, so a long one
// goes on in the next line by itself.
import type { ActiveNote } from "#board/beside";
import type { Means } from "#board/lay";
import { linesOf, type Widths } from "#board/letters";
import type { Point, Rect } from "#board/rect";
import type { Letters } from "#skin/skin";

/** What it takes to lay out all that is on a board: the pages, and the words beside them. */
export interface Looks extends Means {
  readonly wideOf: Widths;
}
/** Larger than all names. */
const SIZE = { size: 22, weight: 600, line: 30 } as const;
/** After about sixty letters, a line ends. */
export const WIDEST = 680;

export interface Sentence {
  readonly id: string;
  readonly says: string;
  readonly lines: readonly { readonly words: string; readonly wide: number }[];
  /** Where it stands on the board. */
  readonly rect: Rect;
}
export class Sentences {
  all: readonly Sentence[] = [];
  private known = new Map<ActiveNote, Sentence>();
  private looks: Looks;

  constructor(looks: Looks) {
    this.looks = looks;
  }
  get letters(): Letters {
    return { ...this.looks.skin.words, ...SIZE };
  }
  /** With other letters, or when a font has arrived, they are measured again. */
  renew(looks: Looks): void {
    this.looks = looks;
    const notes = [...this.known.keys()];
    this.known.clear();
    this.follow(notes);
  }
  /** Remarks about a box have no place of their own, and aren't shown here. */
  follow(notes: Iterable<ActiveNote>): void {
    const before = this.known;
    this.known = new Map();
    for (const note of notes) {
      if (note.at) {
        this.known.set(note, before.get(note) ?? this.of(note.id, note.says, note.at));
      }
    }
    this.all = [...this.known.values()];
  }
  named(id: string | undefined): Sentence | undefined {
    return this.all.find((one) => one.id === id);
  }
  /** How these words would stand here, as while somebody types or carries them. */
  of(id: string, says: string, [x, y]: Point): Sentence {
    const { letters, looks } = this;
    const lines = linesOf(says, (text) => looks.wideOf(text, letters), WIDEST);
    const wide = Math.max(1, ...lines.map((line) => line.wide));
    return {
      ...{ id, says },
      lines: lines.map((line) => ({ words: says.slice(line.from, line.to), wide: line.wide })),
      rect: { x, y, wide, high: Math.max(1, lines.length) * letters.line },
    };
  }
}
