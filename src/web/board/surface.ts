// The board as this window has it: what is drawn, what is selected, and what one sees of it. Whatever hands,
// keys and the bar do goes through here.
import type { Last } from "#board/land";
import type { Means } from "#board/lay";
import type { Point, Rect } from "#board/rect";
import { firstView, freePlace, onBoard, PAGE_GAP, type Pane, reveal, type View } from "#board/view";
import { write } from "#board/write";
import { around, entryAt } from "#bones/address";
import type { Act } from "#web/board/act";
import { type Choice, nextOf } from "#web/board/choice";
import { rectOn, type Sheet, Sheets } from "#web/board/sheets";
import { type Ears, type Moved, Strokes } from "#web/board/strokes";

export class Surface {
  readonly strokes: Strokes;
  readonly sheets: Sheets;
  readonly ears: Ears;
  view: View = { x: 0, y: 0, zoom: 1 };
  /** Where the view is on its way to. */
  goal: View | undefined;
  pane: Pane = { wide: 1, high: 1, top: 0, bottom: 0, side: 0 };
  /** The address of what is selected, and of what is below the mouse. */
  picked: string | undefined;
  hovered: string | undefined;
  act: Act | undefined;
  /** Where a box was drawn right before, and where it landed. */
  last: (Last & { readonly page: string }) | undefined;
  choice: Choice | undefined;
  private means: Means;

  constructor(wire: ConstructorParameters<typeof Strokes>[0], means: Means, ears: Ears) {
    this.means = means;
    this.ears = ears;
    this.sheets = new Sheets(means);
    this.strokes = new Strokes(wire, ears, (moved) => this.settle(moved));
  }
  get copy(): Strokes["copy"] {
    return this.strokes.copy;
  }
  /** The light, the screen or a font is another one now. */
  renew(means: Means): void {
    this.means = { ...means, over: this.means.over };
    this.sheets.renew(this.means);
    this.ears.wake();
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
  /** Types into a box: its name, or its words. */
  write(path: string, words: string): void {
    const { choice } = this;
    const changes = write(this.copy.shown, path, words);
    const [first] = changes;
    if (first && this.make(changes) && choice && first.do === "rename" && !choice.name) {
      // Whoever names a box right away can still want it somewhere else.
      this.choice = { ...choice, name: first.name };
      this.ears.refresh();
    }
  }
  /** Takes the next best place for the box that somebody has just drawn. */
  elsewhere(): void {
    const { choice, copy } = this;
    const next = choice && nextOf(choice);
    if (!next) {
      return;
    }
    copy.undo();
    if (choice.name !== undefined) {
      copy.undo();
    }
    this.make(next.changes);
    this.pick(copy.whereIs(next.box));
    this.choice = next.choice;
    this.ears.refresh();
  }
  /** Brings what one sees in line with the drawing. */
  private settle(moved: Moved = new Map()): void {
    const { shown, places } = this.copy;
    if (this.picked !== undefined) {
      const now = moved.get(this.picked) ?? this.picked;
      this.picked = entryAt(shown, now) && now;
    }
    this.sheets.follow(shown, places, moved);
    this.ears.refresh();
    this.ears.wake();
  }

  // --- what is selected, and what lies on top

  /** Selects a box. What lies on top of a page shows only while it, or something in it, is selected. */
  pick(path: string | undefined): void {
    this.picked = path;
    let over = path;
    while (over && entryAt(this.copy.shown, over)?.box.over === undefined) {
      over = around(over);
    }
    if ((over || undefined) !== this.means.over) {
      this.means = { ...this.means, over: over || undefined };
      this.sheets.renew(this.means);
    }
    this.ears.refresh();
    this.ears.wake();
  }
  /** Lays what is selected on top of its page, as a dialog lies there, or puts it back where it's written. */
  onTop(): void {
    const { picked, copy } = this;
    const box = picked === undefined ? undefined : entryAt(copy.shown, picked)?.box;
    if (!picked || !box || !picked.includes(".")) {
      return;
    }
    const page = picked.split(".")[0] ?? "";
    const wide = Math.round(Math.min(480, (entryAt(copy.shown, page)?.box.wide ?? 390) * 0.84));
    const facts = { over: page, at: "middle", wide: box.wide ?? wide } as const;
    this.make([
      box.over === undefined
        ? { do: "set", box: picked, facts, ...(box.rest && { not: ["rest"] }) }
        : { do: "set", box: picked, facts: {}, not: ["over", "at"] },
    ]);
    this.pick(picked);
  }

  // --- finding things

  sheetNamed(name: string | undefined): Sheet | undefined {
    return this.sheets.all.find((sheet) => sheet.name === name);
  }
  /** The page at this point of the board, or one that is so near. */
  sheetAt([x, y]: Point, near = 0): Sheet | undefined {
    return [...this.sheets.all].reverse().find((sheet) => {
      const { wide, high } = rectOn(sheet);
      const [left, top] = sheet.at;
      const isAcross = x >= left - near && x <= left + wide + near;
      return isAcross && y >= top - near && y <= top + high + near;
    });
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
  /** The nearest place for a page where it lies on nothing else. `but` is that page itself. */
  freePlace(rect: Rect, but?: string): Rect {
    const others = this.sheets.all.filter(({ name }) => name !== but);
    const taken = others.map((sheet) => ({ ...rectOn(sheet), gap: PAGE_GAP }));
    return freePlace(rect, taken, this.view, this.pane);
  }
}
