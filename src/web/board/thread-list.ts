// All threads of a board: what each of them is about, and what was said there last. Those that are done are folded.
import { put } from "#web/board/put";

export interface Row {
  readonly id: string;
  readonly title: string;
  /** Who has said the last word, and what. Or what an agent does about it right now. */
  readonly last: string;
  readonly when: string;
  /** How many words are new. */
  readonly news: number;
  readonly isDone: boolean;
}
const ROW = "<b></b><time></time><span></span><i></i>";
const NOTHING = "Say something to whoever is here. While you write, a press on a box points at it.";

export class ThreadList {
  readonly element = document.createElement("div");
  private readonly rows = new Map<string, { readonly row: HTMLButtonElement; shown: string }>();
  private readonly fold = document.createElement("button");
  private readonly hint = document.createElement("p");
  private all: readonly Row[] = [];
  private isUnfolded = false;

  /** `isByHand` is false for a key. */
  constructor(onPress: (thread: string, isByHand: boolean) => void) {
    const { element, fold, hint } = this;
    [element.className, fold.className, hint.className] = ["rows", "fold", "none"];
    fold.type = "button";
    hint.textContent = NOTHING;
    element.addEventListener("click", ({ target, detail }) => {
      const pressed = target instanceof Element ? target.closest("button") : null;
      const found = [...this.rows].find(([, { row }]) => row === pressed);
      if (pressed === fold) {
        this.isUnfolded = !this.isUnfolded;
        this.show(this.all);
      } else if (found) {
        onPress(found[0], detail > 0);
      }
    });
  }
  show(all: readonly Row[]): void {
    const { rows, fold, isUnfolded, hint, element } = this;
    this.all = all;
    for (const id of [...rows.keys()].filter((one) => !all.some((row) => row.id === one))) {
      rows.delete(id);
    }
    const open = all.filter(({ isDone }) => !isDone);
    const done = all.filter(({ isDone }) => isDone);
    fold.textContent = `${done.length} done`;
    fold.setAttribute("aria-expanded", String(isUnfolded));
    put(element, [
      ...(open.length === 0 ? [hint] : open.map((one) => this.rowFor(one))),
      ...(done.length > 0 ? [fold] : []),
      ...(isUnfolded ? done.map((one) => this.rowFor(one)) : []),
    ]);
  }
  private rowFor(one: Row): HTMLButtonElement {
    const known = this.rows.get(one.id) ?? { row: newRow(), shown: "" };
    this.rows.set(one.id, known);
    const { row, shown } = known;
    const { title, last, when, news, isDone } = one;
    known.shown = JSON.stringify(one);
    if (known.shown !== shown) {
      const says = [title, when, last, news > 0 ? `${news}` : ""];
      says.forEach((words, k) => {
        const part = row.children[k];
        if (part) {
          part.textContent = words;
        }
      });
      row.classList.toggle("done", isDone);
      row.classList.toggle("fresh", news > 0);
      const isNew = news > 0 ? `, ${news} new` : "";
      row.setAttribute("aria-label", `${title}${isNew}. ${last}`);
    }
    return row;
  }
}
function newRow(): HTMLButtonElement {
  const row = document.createElement("button");
  [row.type, row.className, row.innerHTML] = ["button", "row", ROW];
  return row;
}
