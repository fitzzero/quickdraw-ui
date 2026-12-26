// The sentences that stand on the board itself, beside the pages. Nobody draws how wide one is, so a long one
// goes on in the next line by itself.
import type { Sized } from "#board/arrange";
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
/** Beside the names of pages, which can't hold such a mark. */
const nameOf = (id: string): string => `"${id}`;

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
  /** Those that are the same as before needn't be measured again, unless the letters are others now. */
  follow(notes: Iterable<ActiveNote>, looks: Looks): void {
    const isSame = looks.wideOf === this.looks.wideOf && looks.skin === this.looks.skin;
    const before = isSame ? this.known : new Map<ActiveNote, Sentence>();
    this.looks = looks;
    this.known = new Map();
    for (const note of notes) {
      // Remarks about a box have no place of their own, and aren't shown here.
      if (note.at) {
        this.known.set(note, before.get(note) ?? this.of(note.id, note.says, note.at));
      }
    }
    this.all = [...this.known.values()];
  }
  get sizes(): readonly Sized[] {
    return this.all.map(({ id, rect: { wide, high } }) => ({
      ...{ name: nameOf(id), wide, high, isWords: true },
    }));
  }
  /** Where somebody has put them. */
  get places(): readonly (readonly [name: string, at: Point])[] {
    return [...this.known.keys()].flatMap(({ id, at }) => (at ? [[nameOf(id), at] as const] : []));
  }
  /** A page that has grown can push a sentence down. */
  put(found: ReadonlyMap<string, Point>): void {
    this.all = this.all.map((one) => {
      const [x, y] = found.get(nameOf(one.id)) ?? [one.rect.x, one.rect.y];
      return { ...one, rect: { ...one.rect, x, y } };
    });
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
