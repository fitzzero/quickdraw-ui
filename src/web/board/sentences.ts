// The sentences that stand on the board itself, beside the pages. Nobody draws how wide one is, so a long one
// goes on in the next line by itself.
import { arrange, type Sized } from "#board/arrange";
import type { ActiveNote } from "#board/beside";
import { type Heading, Headings, WORDS } from "#board/heading";
import type { Means } from "#board/lay";
import { linesOf, type Widths } from "#board/letters";
import type { Point, Rect } from "#board/rect";
import type { Letters } from "#skin/skin";

/** What it takes to lay out all that is on a board: the pages, and the words beside them. */
export interface Looks extends Means {
  readonly wideOf: Widths;
}
/** After about sixty letters, a line ends. */
export const WIDEST = 680;

interface Line {
  readonly words: string;
  readonly wide: number;
}
export interface Sentence {
  readonly id: string;
  readonly says: string;
  readonly lines: readonly Line[];
  /** What one reads of it from afar: its first line. Where that goes on in the next one, it ends with dots. */
  readonly first: Line;
  /** Where it stands on the board. */
  readonly rect: Rect;
}
/** A sentence as one sees it from here. */
export interface SeenSentence extends Omit<Heading, "lines"> {
  readonly id: string;
  readonly lines: readonly Line[];
}
/** Beside the names of pages, which can't hold such a mark. */
const nameOf = (id: string): string => `"${id}`;

export class Sentences {
  all: readonly Sentence[] = [];
  letters: Letters;
  private known = new Map<ActiveNote, Sentence>();
  private looks: Looks;
  private headings = new Headings([], []);
  /** How one saw them the last time that somebody asked, and from how far away that was. */
  private seen: { readonly zoom: number; readonly all: readonly SeenSentence[] } | undefined;

  constructor(looks: Looks) {
    [this.looks, this.letters] = [looks, lettersOf(looks)];
  }
  /** Those that are the same as before needn't be measured again, unless the letters are others now. */
  follow(notes: Iterable<ActiveNote>, looks: Looks): void {
    const isSame = looks.wideOf === this.looks.wideOf && looks.skin === this.looks.skin;
    const before = isSame ? this.known : new Map<ActiveNote, Sentence>();
    [this.looks, this.letters] = [looks, isSame ? this.letters : lettersOf(looks)];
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
  /** Where these and the pages go. Nobody has put some of them anywhere, and those find a place beside the others. */
  arrangeWith(
    pages: readonly Sized[],
    places: ReadonlyMap<string, Point>,
  ): ReadonlyMap<string, Point> {
    return arrange([...pages, ...this.sizes], new Map([...places, ...this.places]));
  }
  /** A page that has grown can push a sentence down. And from afar, a sentence stays clear of all `pages`. */
  put(found: ReadonlyMap<string, Point>, pages: readonly Rect[]): void {
    this.all = this.all.map((one) => {
      const [x, y] = found.get(nameOf(one.id)) ?? [one.rect.x, one.rect.y];
      return { ...one, rect: { ...one.rect, x, y } };
    });
    [this.headings, this.seen] = [new Headings(this.all, pages), undefined];
  }
  named(id: string | undefined): Sentence | undefined {
    return this.all.find((one) => one.id === id);
  }
  /** How one sees them from so far away. */
  from(zoom: number): readonly SeenSentence[] {
    if (this.seen?.zoom !== zoom) {
      const all = this.headings.at(zoom).map((heading, k): SeenSentence => {
        const { id, lines, first } = this.all[k] as Sentence;
        return { ...heading, id, lines: heading.lines < lines.length ? [first] : lines };
      });
      this.seen = { zoom, all };
    }
    return this.seen.all;
  }
  /** How these words would stand here, as while somebody types or carries them. */
  of(id: string, says: string, [x, y]: Point): Sentence {
    const { letters, looks } = this;
    const wideOf = (text: string): number => looks.wideOf(text, letters);
    const found = linesOf(says, wideOf, WIDEST);
    const lines = found.map(({ from, to, wide }) => ({ words: says.slice(from, to), wide }));
    const [first = { words: "", wide: 1 }] = lines;
    // Nobody has ended this line there. It goes on.
    const isCut = !says.slice(found[0]?.to, found[1]?.from).includes("\n") && lines.length > 1;
    const words = `${first.words}…`;
    return {
      ...{ id, says, lines, first: isCut ? { words, wide: wideOf(words) } : first },
      rect: {
        ...{ x, y, wide: Math.max(1, ...lines.map((line) => line.wide)) },
        high: Math.max(1, lines.length) * letters.line,
      },
    };
  }
}
const lettersOf = ({ skin }: Looks): Letters => ({ ...skin.words, ...WORDS, weight: 600 });
