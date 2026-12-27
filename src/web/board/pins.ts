// The pins of the open thread: a round sign at the corner of each box that it points at. Nothing on the board says that
// there are other threads.
import { nameIn } from "#bones/address";
import { put } from "#web/board/put";
import type { Surface } from "#web/board/surface";
import { cornerSeen } from "#web/board/where-seen";

export interface Pinned {
  /** Its number in the thread, once the server has counted it. */
  readonly n?: number;
  /** The address of its box or page. */
  readonly on: string;
  /** The word that somebody writes right now points at it. */
  readonly isNext: boolean;
}
/** So far a second pin at the same or nearly the same corner stands beside the first one. */
const STEP = 22;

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
  /** Brings them to their boxes, stepping aside whenever two would cover each other. */
  place(): void {
    const placed: (readonly [number, number])[] = [];
    for (const { pinned, sign } of this.all) {
      const corner = cornerSeen(this.surface, pinned.on);
      const at = corner && freePin(placed, Math.round(corner[0]), Math.round(corner[1]));
      const transform = at ? `translate(${at[0]}px, ${at[1]}px)` : "scale(0)";
      if (sign.style.transform !== transform) {
        sign.style.transform = transform;
      }
    }
  }
}

function freePin(
  placed: (readonly [number, number])[],
  startX: number,
  y: number,
): readonly [number, number] {
  let x = startX;
  for (;;) {
    const hit = firstNear(placed, x, y);
    if (!hit) {
      placed.push([x, y]);
      return [x, y];
    }
    x = hit[0] - STEP;
  }
}
function firstNear(
  placed: readonly (readonly [number, number])[],
  x: number,
  y: number,
): readonly [number, number] | undefined {
  for (const one of placed) {
    if (Math.abs(one[1] - y) < STEP && Math.abs(one[0] - x) < STEP) {
      return one;
    }
  }
  return undefined;
}
