// What lies behind a page and can be used there. Nobody can press an element that lies below all others, so a hand gets to it through
// the page: wherever no box lies in between. For the keys and for a screen reader, it has an element of its own.
import { isInTheWay } from "#engine/part";
import type { Point } from "#engine/shape";
import type { OwnSketch } from "#engine/sketch";
import { groupOf } from "#twin/html";
import { listenTo, listenToKeys } from "#web/fingers";
import { focusFirst } from "#web/focus";
import { setAll } from "#web/rows";
import { goTo, type Hear, listenToWords, tellIn } from "#web/telling";
import type { Twin } from "#web/twin";

export interface Page {
  readonly twin: () => Twin;
  readonly hear: Hear;
  /** At which of the things that it tells somebody is with the keys. */
  readonly told: () => string | undefined;
  /** The page is over. */
  readonly signal: AbortSignal;
}
/** What somebody can use, and what lies over a whole page. */
const USED = "button,a,input,textarea,dialog,[data-press],[data-picture]";
export class Behind {
  private readonly page: Page;
  sketch: OwnSketch | undefined;
  /** Its element, for the keys and for a screen reader. */
  group: HTMLElement | undefined;
  private isHeard = false;
  /** What the app itself says in the style of its element, as long as something else stands there. */
  private before: string | undefined;
  constructor(page: Page) {
    this.page = page;
    page.signal.addEventListener("abort", () => this.keepSideways(false), { once: true });
  }
  /** What lies there from here on. When the page itself is another one, somebody calls `stand` after that. */
  lie(sketch: OwnSketch | undefined): void {
    this.sketch = sketch;
  }
  /** Brings its element in line, on the page that there is now. */
  stand(): void {
    const { sketch } = this;
    const { root, part, ...twin } = this.twin;
    const home = twin.elementAt(part, 0);
    const known = home.querySelector<HTMLElement>(":scope>.qd-behind") ?? undefined;
    this.keepSideways(sketch?.isUsed === true || sketch?.isPointed === true);
    if (!sketch?.isUsed) {
      known?.remove();
      this.group = undefined;
      return;
    }
    const group = known ?? document.createElement("div");
    setAll(group, groupOf(sketch.says));
    if (!known) {
      home.append(group);
    }
    const { told, hear, signal } = this.page;
    tellIn(group, sketch.table?.(), told);
    if (this.group !== group) {
      this.group = group;
      listenToKeys(group, hear, signal);
      listenToWords(group, hear, signal);
    }
    if (!this.isHeard) {
      this.isHeard = true;
      this.listen(root);
    }
  }
  /** A finger that goes to the side is for the scene, unless something else lies there. The page's element belongs to the app. */
  private keepSideways(isOn: boolean): void {
    const { style } = this.page.twin().root;
    if (isOn && this.before === undefined) {
      this.before = style.touchAction;
      style.touchAction = "pan-y pinch-zoom";
    } else if (!isOn && this.before !== undefined) {
      style.touchAction = this.before;
      this.before = undefined;
    }
  }
  private get twin(): Pick<Twin, "root" | "part" | "elementAt" | "zoom"> {
    const { page } = this;
    const { root, part, zoom } = page.twin();
    return { root, part, zoom, elementAt: (...at) => page.twin().elementAt(...at) };
  }
  private listen(root: HTMLElement): void {
    const isUsed = (): boolean => this.sketch?.isUsed === true;
    listenTo(root, (heard) => isUsed() && this.page.hear(heard), this.page.signal, {
      isCovered: (target) => !isUsed() || !(target instanceof Element) || this.isCovered(target),
      placeOf: (event) => this.placeOf(event),
      begin: () => {
        if (this.group) {
          // From here on, the keys are for it as well. Nobody needs a ring for what they have just pressed.
          focusFirst([this.group], false);
        }
      },
    });
  }
  /** Whether something lies here between a hand and what is behind the page: a box that one sees, or that somebody can use. */
  isCovered(target: Element): boolean {
    const twin = this.page.twin();
    const page = twin.elementAt(twin.part, 0);
    for (let box: Element | null = target; box && box !== page; box = box.parentElement) {
      const { part, at = 0 } = twin.boxAt(box) ?? {};
      const cell = part?.list.cells[at];
      if (box.matches(USED) || (part && cell && isInTheWay(part, cell))) {
        return true;
      }
    }
    return false;
  }
  /** Where a hand is, from the corner of the page. */
  placeOf({ clientX, clientY }: Pick<MouseEvent, "clientX" | "clientY">): Point {
    const { root, zoom } = this.twin;
    const { left, top } = root.getBoundingClientRect();
    return [(clientX - left) / zoom, (clientY - top) / zoom];
  }
  /** Whoever goes on with the keys has the focus on the thing that they are at. */
  go(name: string | undefined): void {
    if (this.group) {
      goTo(this.group, name);
    }
  }
}
