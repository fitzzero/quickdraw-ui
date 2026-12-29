// What a hand does with a chart, or with whatever else code draws and somebody can use. A browser tells it to an element, and here
// it's only counted from the corner of the sketch. What it means, the sketch says: the same press is the same one on iOS.
import type { Point } from "#engine/shape";
import type { Pressed } from "#engine/sketch";
import type { Hear } from "#web/telling";

/** How many pixels of the page a line of the wheel is, and a whole page. */
const [LINE, PAGE] = [16, 800];
const MOVES = {
  pointerdown: "down",
  pointermove: "move",
  pointerup: "up",
  pointercancel: "gone",
} as const satisfies Record<string, Pressed["does"]>;

/** For what lies behind a page. It hears a hand through the element of that. */
export interface Through {
  /** Whether something lies between that hand and the sketch. */
  readonly isCovered: (target: EventTarget | null) => boolean;
  /** Where a hand is, from the corner of the sketch. */
  readonly placeOf: (event: MouseEvent) => Point;
  /** Somebody has put a finger on it, or the mouse. */
  readonly begin: () => void;
}
/** It counts from what is below the hand, and that can be something in the box. */
function placeIn(box: HTMLElement, { target, offsetX, offsetY }: MouseEvent): Point {
  const inside = target instanceof HTMLElement && target !== box ? target : undefined;
  return [offsetX + (inside?.offsetLeft ?? 0), offsetY + (inside?.offsetTop ?? 0)];
}
/** Hands on everything that somebody does here with the mouse or with fingers, until `signal` says that the page is over. */
export function listenTo(
  box: HTMLElement,
  hear: Hear,
  signal: AbortSignal,
  through?: Through,
): void {
  const how = { signal };
  const placeOf = through?.placeOf ?? ((event: MouseEvent) => placeIn(box, event));
  const isFree = (target: EventTarget | null): boolean => !through?.isCovered(target);
  const fingers = new Set<number>();
  for (const [name, does] of Object.entries(MOVES) as [keyof typeof MOVES, Pressed["does"]][]) {
    const then = (event: PointerEvent): void => {
      const { pointerId: id, button, target } = event;
      const isMouse = event.pointerType !== "touch";
      if (does === "down") {
        if (button !== 0 || !isFree(target)) {
          return;
        }
        fingers.add(id);
        // From here on, it hears of this finger wherever that goes.
        box.setPointerCapture(id);
        through?.begin();
      }
      if (fingers.has(id)) {
        if (does === "up" || does === "gone") {
          fingers.delete(id);
        }
        hear({ does, at: placeOf(event), id, isMouse });
      }
    };
    box.addEventListener(name, then, how);
  }
  if (through) {
    // A browser would begin to mark the words of the page, and take the focus away again.
    const keep = (event: MouseEvent): void => {
      if (event.button === 0 && isFree(event.target)) {
        event.preventDefault();
      }
    };
    box.addEventListener("mousedown", keep, how);
  }
  const turn = (event: WheelEvent): void => {
    const { deltaY, deltaMode, ctrlKey, target } = event;
    // On a touchpad, two fingers that come together are a wheel with this key.
    const isFor = ctrlKey || box.matches(":focus") || !canScroll(box);
    const by = deltaY * (deltaMode === 0 ? 1 : deltaMode === 1 ? LINE : PAGE) * (ctrlKey ? 6 : 1);
    if (isFor && by !== 0 && isFree(target) && hear({ does: "wheel", at: placeOf(event), by })) {
      event.preventDefault();
    }
  };
  box.addEventListener("wheel", turn, { passive: false, ...how });
}
/** Hands on the keys, for as long as the focus is on this or on one of its words. */
export function listenToKeys(box: HTMLElement, hear: Hear, signal: AbortSignal): void {
  const press = (event: KeyboardEvent): void => {
    const { key, target, shiftKey, altKey, ctrlKey, metaKey, isComposing } = event;
    const isWord = target instanceof Element && target.matches("[data-told]");
    // A browser makes a press of these by itself.
    const isPress = isWord && (key === "Enter" || key === " ");
    const isFor = (target === box || isWord) && !isPress && !ctrlKey && !metaKey && !isComposing;
    if (isFor && hear({ does: "key", key, isShift: shiftKey, isAlt: altKey })) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  box.addEventListener("keydown", press, { signal });
}
/** Whether the page can scroll here, or anything that the box stands in. */
function canScroll(box: Element): boolean {
  for (let one = box.parentElement; one; one = one.parentElement) {
    if (
      one.scrollHeight > one.clientHeight + 1 &&
      /auto|scroll/.test(getComputedStyle(one).overflowY)
    ) {
      return true;
    }
  }
  const { scrollHeight, clientHeight } = document.documentElement;
  return scrollHeight > clientHeight + 1;
}
