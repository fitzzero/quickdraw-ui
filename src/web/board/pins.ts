// The pins of the open thread: a round sign at the corner of each box that it points at. Nothing on the board says that
// there are other threads.
import { nameIn } from "#bones/address";
import { faceOf } from "#web/board/aim-aside";
import { put } from "#web/board/put";
import { seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

export interface Pinned {
  /** Its number in the thread, once the server has counted it. */
  readonly n?: number;
  /** The address of its box or page. */
  readonly on: string;
  /** The word that somebody writes right now points at it. */
  readonly isNext: boolean;
}
/** So far a second pin at the same box stands beside the first one. */
const STEP = 20;

export class Pins {
  readonly element = document.createElement("div");
  private readonly surface: Surface;
  /** Each sign stays the same as long as it's there. */
  private readonly signs = new Map<string, HTMLButtonElement>();
  private all: readonly { readonly pinned: Pinned; readonly sign: HTMLButtonElement }[] = [];

  constructor(surface: Surface, canvas: HTMLElement, onPress: (pinned: Pinned) => void) {
    this.surface = surface;
    const { element } = this;
    element.className = "pins";
    // Whoever writes goes on with that after a press here.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", ({ target }) => {
      const pressed = this.all.find(({ sign }) => target instanceof Node && sign.contains(target));
      if (pressed) {
        onPress(pressed.pinned);
      }
    });
    // The board goes on moving, also with one of them below the mouse.
    element.addEventListener("wheel", (event) => {
      event.preventDefault();
      canvas.dispatchEvent(new WheelEvent("wheel", event));
    });
  }
  show(all: readonly Pinned[]): void {
    const { signs, element } = this;
    this.all = all.map((pinned) => ({ pinned, sign: this.signFor(pinned) }));
    const shown = this.all.map(({ sign }) => sign);
    for (const [key, sign] of signs) {
      if (!shown.includes(sign)) {
        signs.delete(key);
      }
    }
    put(element, shown);
    this.place();
  }
  private signFor({ n, on, isNext }: Pinned): HTMLButtonElement {
    const key = n === undefined ? on : `${n}`;
    const sign = this.signs.get(key) ?? document.createElement("button");
    this.signs.set(key, sign);
    sign.type = "button";
    sign.className = isNext ? "pin next" : "pin";
    sign.textContent = n === undefined ? "" : `${n}`;
    sign.setAttribute("aria-label", n === undefined ? nameIn(on) : `${n}: ${nameIn(on)}`);
    return sign;
  }
  /** Brings them to their boxes. It's called with each picture. */
  place(): void {
    const { surface } = this;
    const taken = new Map<string, number>();
    for (const { pinned, sign } of this.all) {
      const { on } = pinned;
      const box = seenRect(surface, on);
      const before = taken.get(on) ?? 0;
      taken.set(on, before + 1);
      const beside = (before * STEP) / surface.view.zoom;
      // From the side, a box stands above the board, and its pins with it.
      const at =
        box &&
        surface.seen([box.x + box.wide - beside, box.y], faceOf(surface, on)).map(Math.round);
      const transform = at ? `translate(${at.join("px, ")}px)` : "scale(0)";
      if (sign.style.transform !== transform) {
        sign.style.transform = transform;
      }
    }
  }
}
