// What lies on top of a page. While a dialog is open, nobody can reach what is below it. It takes the
// focus, and gives it back to whatever opened it. A menu at its button only takes it from somebody who opened it with the
// keyboard. Escape, the back button of a phone, and a press beside it ask code to close it: the page only shows what the
// state says.
//
// The browser could open a dialog itself, above everything else. But then it lies outside of its page,
// and has to be put into its place again whenever the page moves or gets another size.
import { handsOf } from "#engine/given";
import { focusedIn, focusFirst, isNowhere, outwards, takesWords } from "#web/focus";
import type { Stage } from "#web/hands";
import { isAtEnd, stepIn, thingsIn } from "#web/menus";
import { isButtonOf, standing, Stands } from "#web/stands";
import { TipHost } from "#web/tip-host";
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
  /** The last thing that they did was with a key, or with something else that has no place on the screen. */
  isByKey = false;
  readonly tip: TipHost;
  private readonly root: HTMLElement;
  private readonly stage: Stage;
  /**
   * The dialogs and menus that are open, each with what opened it and everything around that. Behind it comes the field that
   * a finger has left the focus in.
   */
  private readonly open = new Map<HTMLElement, readonly Element[]>();
  private readonly stands = new Stands();
  private back: Watcher | undefined;
  private covered = "";
  constructor(root: HTMLElement, stage: Stage, signal?: AbortSignal) {
    this.root = root;
    this.stage = stage;
    this.tip = new TipHost(root, stage, signal);
    if (signal && typeof window !== "undefined") {
      const onView = (): void => {
        if (this.hasChanged()) {
          stage.measure?.();
        }
      };
      window.visualViewport?.addEventListener("resize", onView, { signal });
      window.visualViewport?.addEventListener("scroll", onView, { signal });
    }
  }

  /** The foremost thing that somebody can close, unless a dialog lies in front of it. */
  front(): Spot | undefined {
    for (const spot of [...this.stage.twin.tops()].reverse()) {
      if (canClose(spot)) {
        return spot;
      }
      if (isDialog(this.elementOf(spot).closest(".o"))) {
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
  /** What has opened it. This is another list as soon as it's opened anew, for instance by its button in another row. */
  openedBy(spot: Spot): readonly Element[] | undefined {
    return this.open.get(this.elementOf(spot));
  }
  /** The same by the element that lies over the page for it: what has opened it, and then everything around that. */
  wayTo(cover: Element): readonly Element[] | undefined {
    const [way] = [...this.open].flatMap(([top, from]) => (cover.contains(top) ? [from] : []));
    // When it came along with a new page, all of that was on another one.
    return way?.some((one) => one.isConnected) ? way : undefined;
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
    const { open, root, stage, pressed } = this;
    const { twin } = stage;
    // A menu that has its button in a row has to know which one that is, before the focus goes elsewhere. When it goes to
    // another row, that's as if it had closed and opened again.
    const moved = this.stands.choose(twin, pressed);
    const menus = new Map(
      [...standing(twin)]
        .filter(({ part, at }) => !part.list.cells[at]?.isOptions)
        .map((spot) => [this.elementOf(spot), spot]),
    );
    const now = [...twin.dialogs.filter((dialog) => dialog.open), ...menus.keys()];
    const isGone = (top: HTMLElement): boolean =>
      !now.includes(top) || !top.isConnected || moved.has(top);
    const gone = [...open].filter(([top]) => isGone(top)).reverse();
    const fresh = now.filter((top) => !open.has(top) || moved.has(top));
    // Also when none of them comes or goes: a box that is new on the page lies below them, too.
    shield(twin.dialogs);
    twin.fields.choices?.closeShielded(stage);
    if (gone.length + fresh.length > 0) {
      const focused = focusedIn(root);
      // The last one that closes gives the focus back first, if what opened it can still take it.
      const paths = gone.flatMap(([, path]) => path);
      for (const [top] of gone) {
        open.delete(top);
      }
      for (const top of fresh) {
        open.set(top, isStart ? [] : [...this.wayFrom(focused, paths)]);
        if (!isStart) {
          rewind(top);
        }
      }
      const taker = fresh.filter((top) => isDialog(top) || this.goesInto(menus.get(top))).at(-1);
      if (taker && !isStart) {
        focusFirst([...(isDialog(taker) ? stopsIn(taker) : thingsIn(taker)), taker]);
      } else if (
        gone.some(([top]) => top.contains(focused)) ||
        // Whoever closes a menu with the mouse doesn't need a ring around its button.
        (isNowhere(focused) && (this.isByKey || gone.some(([top]) => isDialog(top))))
      ) {
        // Whoever was typing goes on there.
        focusFirst([...paths.filter(takesWords), ...paths]);
      }
    }
    this.watchBack();
  }
  /**
   * The way out from whatever has just opened something, when all of this has closed with it. A screen reader takes the focus
   * from no field either. But whoever uses one is at the button, and goes on from there.
   */
  private *wayFrom(focused: Element | null, paths: readonly Element[]): Iterable<Element> {
    const { pressed, root } = this;
    yield* outwards(pressed ?? focused, root);
    yield* paths;
    if (pressed && !this.isByKey && takesWords(focused)) {
      yield* outwards(focused, root);
    }
  }
  /** Whether somebody has opened this menu with the keyboard. One that opens by itself leaves the focus alone. */
  private goesInto(menu: Spot | undefined): boolean {
    const { isByKey, pressed, stage } = this;
    return isByKey && menu !== undefined && isButtonOf(stage.twin, menu, pressed);
  }
  /** How high the window is above a phone's keyboard, in pixels of the page, when one covers it. */
  seen(): number | undefined {
    const view = typeof window === "undefined" ? null : window.visualViewport;
    if (!view || (view.scale ?? 1) * view.height >= window.innerHeight - 1) {
      this.cover(0);
      return undefined;
    }
    const { top, height } = this.root.getBoundingClientRect();
    const zoom = this.stage.twin.zoom || 1;
    const left = Math.min(height, Math.max(0, view.offsetTop + view.height - top));
    this.cover((height - left) / zoom);
    return left / zoom;
  }
  /** Whether a phone's keyboard has come, gone, or changed its height since the last look. */
  hasChanged(): boolean {
    const before = this.covered;
    this.seen();
    return this.covered !== before;
  }
  private cover(by: number): void {
    const value = by > 0.5 ? `${by}px` : "";
    if (this.covered !== value) {
      this.covered = value;
      if (value === "") {
        this.root.style.removeProperty("--qd-cover");
      } else {
        this.root.style.setProperty("--qd-cover", value);
      }
    }
  }
  /**
   * Brings everything to its place that stands at a box, such as an open menu. It goes along with its button when that
   * glides, but not when it only leans toward the mouse. On paper, the browser does that.
   */
  stand(isPrinting = false): void {
    const { stage, stands } = this;
    if (isPrinting) {
      this.cover(0);
      stands.rest(stage.twin);
      return;
    }
    // Dialogs have to hear of the keyboard as well, so this is asked in any case.
    const seen = this.seen();
    if (stage.twin.part.list.hasStanding || stands.isAny) {
      stage.flat(() => stands.settle(stage.twin, seen));
    }
  }
  /** Whether something has to go along when a box moves. */
  get isStanding(): boolean {
    return this.stands.isAny;
  }
  /** What the keyboard does with an open menu. Says whether the key is one for that. */
  key(target: Element, { key, shiftKey }: Pick<KeyboardEvent, "key" | "shiftKey">): boolean {
    // Below a dialog, nobody reaches anything, and neither does a key.
    const isShielded = (top: Element): boolean => top.closest("[inert]") !== null;
    const menus = [...this.open].reverse().filter(([top]) => !isDialog(top) && !isShielded(top));
    const own = menus.find(([top]) => top.contains(target));
    if (own && key === "Tab" && isAtEnd(own[0], target, shiftKey)) {
      return this.leave(...own, shiftKey);
    }
    // With the mouse, the focus is still at its button, or nowhere. Something that nobody has pressed for leaves the keys
    // alone.
    const isFrom = ([, [button]]: (typeof menus)[number]): boolean =>
      this.root.contains(button ?? null) && (button === target || isNowhere(target));
    const { twin } = this.stage;
    const step = ([top]: (typeof menus)[number]): boolean => stepIn(twin, top, target, key);
    if (this.stage.atRest(() => (own ? [own] : menus.filter(isFrom)).some(step))) return true;
    if (key === "Escape" && this.tip.isOpen) {
      this.tip.hide(false);
      return true;
    }
    return false;
  }
  /**
   * Tab goes on from the button of a menu, because the menu itself is written somewhere else on the page. One that code can't
   * close stays open, so there it's as anywhere else. Otherwise Tab would come round to it again and again, and never leave
   * the page.
   */
  private leave(menu: Element, path: readonly Element[], isBack: boolean): boolean {
    const spot = [...standing(this.stage.twin)].find((one) => this.elementOf(one) === menu);
    if (!spot || !canClose(spot)) {
      return false;
    }
    this.close(spot);
    focusFirst(path);
    // Backwards, its button is where one ends. Forwards, the browser goes on from there, and so it does where there is none.
    const focused = focusedIn(this.root);
    return isBack && path.some((one) => one === focused);
  }
  private elementOf({ part, at }: Spot): HTMLElement {
    return this.stage.twin.elementAt(part, at);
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
    this.tip.close();
    this.cover(0);
    this.back?.destroy();
    this.stands.rest(this.stage.twin);
  }
}
/** Whether code can take away something on top. */
const canClose = ({ part, at }: Spot): boolean =>
  typeof handsOf(part.given[at]).onClose === "function";
const isDialog = (top: Element | null): top is HTMLDialogElement =>
  top instanceof HTMLDialogElement;
/** Whatever can take the focus in a dialog, before any box that only scrolls. */
const stopsIn = (dialog: Element): readonly Element[] => [
  ...dialog.querySelectorAll(
    'input,textarea,select,button:not([tabindex="-1"]),a,[tabindex]:not([tabindex="-1"],.v,.w)',
  ),
  ...dialog.querySelectorAll('[tabindex="0"]:is(.v,.w)'),
];
function rewind(top: HTMLElement): void {
  for (const view of top.querySelectorAll(".v,.w")) {
    view.scrollTop = 0;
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
