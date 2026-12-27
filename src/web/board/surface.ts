// The board as this window has it: what is drawn, what is selected, and what one sees of it. Whatever hands,
// keys and the bar do goes through here.
import { arrange } from "#board/arrange";
import type { Last } from "#board/land";
import type { Point, Rect } from "#board/rect";
import {
  firstView,
  freePlace,
  onBoard,
  PAGE_GAP,
  type Pane,
  reveal,
  type View,
  WORDS_GAP,
} from "#board/view";
import { around, arrowAt, arrowName, entryAt } from "#bones/address";
import type { Act } from "#web/board/act";
import type { Choice } from "#web/board/choice";
import { type Looks, Sentences } from "#web/board/sentences";
import { rectOn, type Sheet, Sheets } from "#web/board/sheets";
import { type Ears, type Moved, Strokes } from "#web/board/strokes";

export class Surface {
  readonly strokes: Strokes;
  readonly sheets = new Sheets();
  readonly sentences: Sentences;
  readonly ears: Ears;
  view: View = { x: 0, y: 0, zoom: 1 };
  /** Where the view is on its way to. */
  goal: View | undefined;
  pane: Pane = { wide: 1, high: 1, top: 0, bottom: 0, side: 0 };
  /** What is selected: the address of a box, the number of a sentence, or the name of an arrow. Never two of them. */
  picked: string | undefined;
  noted: string | undefined;
  led: string | undefined;
  /** What is below the mouse, by the same names. */
  hovered: string | undefined;
  /** The page below the mouse, or the last one that was. */
  below: string | undefined;
  /** How large the dot has to be that an arrow comes out of, for the hand that was here last. */
  dot = 0;
  act: Act | undefined;
  /** Where a box was drawn right before, where it landed, and when that was. */
  last: (Last & { readonly page: string; readonly when: number }) | undefined;
  /** The other places for a box that somebody has just drawn. */
  choice: Choice | undefined;
  private looks: Looks;

  constructor(wire: ConstructorParameters<typeof Strokes>[0], looks: Looks, ears: Ears) {
    this.looks = looks;
    this.ears = ears;
    this.sentences = new Sentences(looks);
    this.strokes = new Strokes(wire, ears, (moved) => this.settle(moved));
  }
  get copy(): Strokes["copy"] {
    return this.strokes.copy;
  }
  /** The light, the screen or a font is another one now. */
  renew(looks: Looks): void {
    this.looks = { ...looks, over: this.looks.over };
    this.show();
  }

  // --- strokes

  /** Does something that can be taken back. Says whether all of it could be done. */
  make(...stroke: Parameters<Strokes["make"]>): boolean {
    [this.last, this.choice] = [undefined, undefined];
    return this.strokes.make(...stroke);
  }
  undo(isRedo = false): void {
    [this.last, this.choice] = [undefined, undefined];
    this.strokes.undo(isRedo);
  }
  /** Brings what one sees in line with the drawing. */
  private settle(moved: Moved = new Map()): void {
    const { shown, notes } = this.copy;
    const { picked, choice, noted, led } = this;
    const now = picked && (moved.get(picked) ?? picked);
    this.picked = now && entryAt(shown, now) ? now : undefined;
    this.noted = noted && notes.has(noted) ? noted : undefined;
    const [from = "", to = ""] = led?.split(" -> ").map((path) => moved.get(path) ?? path) ?? [];
    const name = arrowName({ from, to });
    this.led = arrowAt(shown, name) && name;
    this.choice = choice && { ...choice, box: moved.get(choice.box) ?? choice.box };
    this.show(moved);
  }
  /** What lies on top of a page shows only while it, or something in it, is selected. */
  private show(moved?: Moved): void {
    const { shown, places, notes } = this.copy;
    const { sheets, sentences } = this;
    let over = this.picked;
    while (over && entryAt(shown, over)?.box.over === undefined) {
      over = around(over);
    }
    if ((over || undefined) !== this.looks.over) {
      this.looks = { ...this.looks, over: over || undefined };
    }
    sheets.follow(shown, this.looks, moved);
    sentences.follow(notes.values(), this.looks);
    const found = arrange(
      [...sheets.sizes, ...sentences.sizes],
      new Map([...places, ...sentences.places]),
    );
    sheets.put(found);
    sentences.put(found);
    this.ears.refresh();
    this.ears.wake();
  }

  // --- what is selected

  /** Selects a box, or nothing. */
  pick(path: string | undefined): void {
    [this.picked, this.noted, this.led] = [path, undefined, undefined];
    this.show();
  }
  /** Selects a sentence, or an arrow by its name. */
  note(id: string): void {
    const isLed = arrowAt(this.copy.shown, id) !== undefined;
    [this.picked, this.noted, this.led] = isLed
      ? [undefined, undefined, id]
      : [undefined, id, undefined];
    this.show();
  }
  /** What the mouse is over now, and the page there. */
  hover(hovered: string | undefined, below = this.below): void {
    if (hovered !== this.hovered || below !== this.below) {
      [this.hovered, this.below] = [hovered, below];
      this.ears.wake();
    }
  }

  // --- finding things

  sheetNamed(name: string | undefined): Sheet | undefined {
    return this.sheets.all.find((sheet) => sheet.name === name);
  }
  /** The page at this point of the board, or the nearest one that is so near. */
  sheetAt([x, y]: Point, near = 0): Sheet | undefined {
    let [least, nearest]: [number, Sheet | undefined] = [near, undefined];
    for (const sheet of this.sheets.all) {
      const { wide, high } = rectOn(sheet);
      const [left, top] = sheet.at;
      const [across, down] = [
        Math.max(left - x, 0, x - left - wide),
        Math.max(top - y, 0, y - top - high),
      ];
      const far = Math.hypot(across, down);
      if (far <= least) {
        [least, nearest] = [far, sheet];
      }
    }
    return nearest;
  }
  /** Which point of the board is below this one of the window. */
  pointAt(at: Point): Point {
    return onBoard(this.view, this.pane, at);
  }

  // --- the view

  goTo(view: View): void {
    this.goal = view;
    this.ears.wake();
  }
  /** Brings a page into sight. Mostly it is, and then nothing moves. */
  reveal(rect: Rect): void {
    this.goTo(reveal(this.view, this.pane, rect));
  }
  /** How an empty board begins. */
  begin(): void {
    this.view = firstView(this.pane);
  }
  /**
   * The nearest place for a page where it lies on nothing else: on no other page, and on no sentence. `but` is
   * that page itself.
   */
  freePlace(rect: Rect, but?: string): Rect {
    const pages = this.sheets.all.filter(({ name }) => name !== but);
    const taken = [
      ...pages.map((sheet) => ({ ...rectOn(sheet), gap: PAGE_GAP })),
      ...this.sentences.all.map((one) => ({ ...one.rect, gap: WORDS_GAP })),
    ];
    return freePlace(rect, taken, this.view, this.pane);
  }
  /** The same for a sentence. Another one may be as near as somebody likes. */
  freeSpot(rect: Rect): Point {
    const taken = this.sheets.all.map((sheet) => ({ ...rectOn(sheet), gap: WORDS_GAP }));
    const { x, y } = freePlace(rect, taken, this.view, this.pane);
    return [Math.round(x), Math.round(y)];
  }
}
