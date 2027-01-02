// What is too small, cut off, broken or sticks out on the page right now, as sentences that say where. It asks the
// HTML, which lies exactly where the engine draws. `bun run look` prints them.
import type { Tree } from "@fitzzero/quickdraw-ui/bones";
import type { Skin } from "@fitzzero/quickdraw-ui/skin";
import { type Cell, prepare } from "#engine/page";
import type { FieldElement } from "#web/focus";

/** So many pixels each way, a finger hits. */
const FINGER = 44;
/** Browsers count in parts of a pixel. */
const [LEAST, SLACK] = [FINGER - 0.1, 1];
const px = (size: number): string => `${Math.round(size * 10) / 10}`;

/** Knows the name of each box, by the class of its element. */
export type Names = Readonly<Record<string, string>>;
type Entry = FieldElement | HTMLSelectElement;
const boxesIn = (cells: readonly Cell[]): readonly Cell[] =>
  cells.flatMap((cell) => (cell.rows ? boxesIn(cell.rows.cells) : [cell]));
/** All of them on a page of this drawing, also those in the rows of a list. */
export function namesOn(tree: Tree, page: string, skin: Skin): Names {
  const { cells } = prepare(tree, page, skin);
  return Object.fromEntries(boxesIn(cells).map(({ id, box }) => [`b${id}`, box.name]));
}
class Room {
  private readonly root: HTMLElement;
  private readonly names: Names;
  constructor(root: HTMLElement, names: Names) {
    [this.root, this.names] = [root, names];
  }
  private all(what: string): readonly HTMLElement[] {
    const found = [...this.root.querySelectorAll<HTMLElement>(what)];
    return found.filter((element) => element.checkVisibility());
  }
  /** A whole list isn't one: it's higher than its rows, by the room between them. */
  private isBox(element: Element): boolean {
    return element.className in this.names;
  }
  private nameOf(element: Element | null): string {
    const own = element?.closest("[class^=b]");
    return own && this.isBox(own) ? `"${this.names[own.className]}"` : "the page";
  }

  *fingers(): Generator<string> {
    for (const element of this.all("button,a,input,textarea,select,[data-press]")) {
      const { width, height } = element.getBoundingClientRect();
      if (width < LEAST || height < LEAST) {
        const size = `${px(width)} x ${px(height)}`;
        yield `${this.nameOf(element)} is ${size}, and a finger needs ${FINGER} x ${FINGER}`;
      }
    }
  }
  /** Words that are larger than their box, and those that go on in the next line because they're too long. */
  *words(): Generator<string> {
    const walker = document.createTreeWalker(this.root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const [text, own] = [node as Text, node.parentElement?.closest("[class^=b]")];
      if (own?.checkVisibility()) {
        const box = own.getBoundingClientRect();
        const isOut = ({ right, bottom }: DOMRect): boolean =>
          right > box.right + SLACK || bottom > box.bottom + SLACK;
        // The space at the end of a line hangs out of the box, and nobody sees that. So only the words count then.
        if (
          linesOf(text, 0, text.length).some(isOut) &&
          wordsOf(text).some(([from, to]) => linesOf(text, from, to).some(isOut))
        ) {
          yield `the words of ${this.nameOf(own)} are larger than their box, "${text.data}"`;
        }
        for (const word of brokenIn(text)) {
          yield `there's no room for the word "${word}" in ${this.nameOf(own)}, so it goes on in the next line`;
        }
      }
    }
  }
  /** What stands in an empty field, and what one reads in a choice. */
  *hints(): Generator<string> {
    const pen = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
    for (const field of this.all("input,textarea,select") as readonly Entry[]) {
      const isField = "placeholder" in field;
      const says = isField ? field.placeholder : (field.selectedOptions[0]?.text ?? "");
      const { paddingLeft, paddingRight } = getComputedStyle(field);
      const { fontFamily, fontSize, fontWeight, whiteSpace } = getComputedStyle(
        field,
        isField ? "::placeholder" : undefined,
      );
      if (whiteSpace.startsWith("pre-wrap")) {
        // There it goes on in the next line.
        continue;
      }
      pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
      const wide = pen.measureText(says).width;
      // For a field, `clientWidth` is without its padding in some browsers, and with it in others.
      const room =
        field.getBoundingClientRect().width -
        Number.parseFloat(paddingLeft) -
        Number.parseFloat(paddingRight);
      if (wide > room + SLACK) {
        yield `the hint of ${this.nameOf(field)} needs ${px(wide)}, and there are ${px(room)}`;
      }
    }
  }
  /**
   * Nothing sticks out of the box around it, unless that scrolls or it lies on top of something. Only the place of a box counts
   * for that: what nobody can use can lie lower, and then its side is as much shorter.
   */
  *edges(): Generator<string> {
    for (const element of this.all("[class^=b]")) {
      const around = this.aroundOf(element);
      const isFree = element.closest(".v,.w,.o") !== around.closest(".v,.w,.o");
      if (this.isBox(element) && !isFree) {
        const [one, other] = [element.getBoundingClientRect(), around.getBoundingClientRect()];
        const { f: low } = new DOMMatrixReadOnly(getComputedStyle(element).transform);
        const [wide, high] = [one.right - other.right, one.bottom - low - other.bottom];
        const says = `${this.nameOf(element)} sticks out of ${this.nameOf(around)}`;
        if (wide > SLACK) {
          yield `${says} by ${px(wide)} pixels on the right`;
        }
        if (high > SLACK) {
          yield `${says} by ${px(high)} pixels at the lower end${this.longIn(around)}`;
        }
      }
    }
  }
  /** What is too high mostly is because some words have no room beside each other. */
  private longIn(box: Element): string {
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node as Text;
      const lines = new Set(linesOf(text, 0, text.length).map(({ top }) => Math.round(top))).size;
      if (lines > 1) {
        return `, because "${text.data}" takes ${lines} lines there`;
      }
    }
    return "";
  }
  private aroundOf(element: Element): Element {
    let around = element.parentElement;
    while (around && around !== this.root && !this.isBox(around)) {
      around = around.parentElement;
    }
    return around ?? this.root;
  }
}
/** Where the lines of a text stand, or of a part of it. */
function linesOf(text: Text, from: number, to: number): readonly DOMRect[] {
  const range = document.createRange();
  range.setStart(text, from);
  range.setEnd(text, to);
  return [...range.getClientRects()].filter(({ width }) => width > 0);
}
/** An address can go on in the next line anywhere, and so can what is written without gaps. */
const isWord = (word: string): boolean => /^[\p{Script=Latin}\d]+$/u.test(word);
const brokenIn = (text: Text): readonly string[] =>
  wordsOf(text).flatMap(([from, to]) => {
    const word = text.data.slice(from, to);
    const lines = isWord(word) ? linesOf(text, from, to) : [];
    return new Set(lines.map(({ top }) => Math.round(top))).size > 1 ? [word] : [];
  });
/** Where each word of a text begins and ends. */
const wordsOf = ({ data }: Text): readonly (readonly [from: number, to: number])[] =>
  [...data.matchAll(/\S+/g)].map(({ 0: word, index }) => [index, index + word.length]);

export function findRoom(root: HTMLElement, names: Names): readonly string[] {
  const room = new Room(root, names);
  return [...new Set([...room.fingers(), ...room.words(), ...room.hints(), ...room.edges()])];
}
