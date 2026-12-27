// What lies on top of a page. While a dialog is open, nobody can reach what is below it. It takes the
// focus, and gives it back to whatever opened it. Escape, the back button of a phone, and a press beside
// it ask code to close it: the page only shows what the state says.
//
// The browser could open a dialog itself, above everything else. But then it lies outside of its page,
// and has to be put into its place again whenever the page moves or gets another size.
import { handsOf } from "#engine/given";
import { focusedIn, focusFirst, outwards } from "#web/focus";
import type { Stage } from "#web/hands";
import type { Spot } from "#web/twin";

/** From the CloseWatcher API: some browsers tell a page about the back button. */
interface Watcher {
  onclose: (() => void) | null;
  readonly destroy: () => void;
}
const watcher = (): Watcher | undefined =>
  "CloseWatcher" in window ? new (window.CloseWatcher as new () => Watcher)() : undefined;

export class Tops {
  /** What somebody pressed last, until the focus goes elsewhere. Safari gives no focus to a button. */
  pressed: Element | undefined;
  private readonly root: HTMLElement;
  private readonly stage: Stage;
  /** The dialogs that are open, each with what opened it and everything around that. */
  private readonly open = new Map<HTMLDialogElement, readonly Element[]>();
  private back: Watcher | undefined;
  constructor(root: HTMLElement, stage: Stage) {
    this.root = root;
    this.stage = stage;
  }

  /** The foremost thing that somebody can close, unless a dialog lies in front of it. */
  front(): Spot | undefined {
    const { twin } = this.stage;
    for (const spot of [...twin.tops()].reverse()) {
      if (typeof handsOf(spot.part.given[spot.at]).onClose === "function") {
        return spot;
      }
      if (twin.elementAt(spot.part, spot.at).closest(".o") instanceof HTMLDialogElement) {
        return undefined;
      }
    }
    return undefined;
  }
  /** Asks code to close it. */
  close(spot: Spot | undefined): boolean {
    if (!spot) {
      return false;
    }
    handsOf(this.stage.twin.givenTo(spot)).onClose?.();
    this.stage.update();
    return true;
  }
  /** Whether a press on one of these elements is one beside the box. A toast that lies over it isn't beside it. */
  isBeside({ part, at }: Spot, elements: readonly (Element | null)[]): boolean {
    // That press can have led to another page, and then the box is on none any more.
    const box: Element | undefined = this.stage.twin.elementAt(part, at);
    const isBeside = (element: Element | null): boolean =>
      !box.contains(element) && !isAfter(element?.closest(".o"), box);
    return box !== undefined && part.isThere[at] === true && elements.every(isBeside);
  }

  /** After the page has changed. When it has just begun, the focus stays where it is. */
  settle(isStart = false): void {
    const { open, root, stage } = this;
    const { dialogs } = stage.twin;
    const gone = [...open].filter(([dialog]) => !dialog.open || !dialog.isConnected).reverse();
    const fresh = dialogs.filter((dialog) => dialog.open && !open.has(dialog));
    // Also when none of them comes or goes: a box that is new on the page lies below them, too.
    shield(dialogs);
    if (gone.length + fresh.length > 0) {
      const focused = focusedIn(root);
      // The last one that closes gives the focus back first, if what opened it can still take it.
      const paths = gone.flatMap(([, path]) => path);
      for (const [dialog] of gone) {
        open.delete(dialog);
      }
      for (const dialog of fresh) {
        open.set(dialog, isStart ? [] : [...outwards(this.pressed ?? focused, root), ...paths]);
      }
      const top = fresh.at(-1);
      const isIn = (dialog: Element): boolean => dialog.contains(focused);
      if (top && !isStart) {
        focusFirst([...top.querySelectorAll("input,button,a,[tabindex]"), top]);
      } else if (!focused || focused === document.body || gone.some(([dialog]) => isIn(dialog))) {
        focusFirst(paths);
      }
    }
    this.watchBack();
  }
  /** Listens to the back button for as long as there is something to close. */
  private watchBack(): void {
    if (!this.front()) {
      this.back?.destroy();
      this.back = undefined;
      return;
    }
    const back = (this.back ??= watcher());
    if (back) {
      // It's over after one press.
      back.onclose = () => {
        this.back = undefined;
        this.close(this.front());
        this.watchBack();
      };
    }
  }
  end(): void {
    this.back?.destroy();
  }
}
/** Only the foremost dialog can be reached and what lies over it, such as a toast. */
function shield(dialogs: readonly HTMLDialogElement[]): void {
  for (const page of new Set(dialogs.map(({ parentElement }) => parentElement))) {
    const top = dialogs.filter((one) => one.open && one.parentElement === page).at(-1);
    for (const kid of (page?.children ?? []) as Iterable<HTMLElement>) {
      const isBelow = isAfter(top, kid);
      if (kid.inert !== isBelow) {
        kid.inert = isBelow;
      }
    }
  }
}
/** Whether an element comes after another one, and so lies over it. */
const isAfter = (element: Element | null | undefined, other: Element): boolean =>
  element
    ? (other.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    : false;
