// What a hand does with a chart, or with whatever else code draws and somebody can use. A browser tells it to the element, and
// here it's only counted from the corner of that. What it means, the sketch says: the same press is the same one on iOS.
import type { Point } from "#engine/shape";
import type { Heard, Pressed } from "#engine/sketch";

/** How many pixels of the page a line of the wheel is, and a whole page. */
const [LINE, PAGE] = [16, 800];
const MOVES = {
  pointerdown: "down",
  pointermove: "move",
  pointerup: "up",
  pointercancel: "gone",
} as const satisfies Record<string, Pressed["does"]>;

/** Hands on everything that somebody does with this element. `hear` says whether that was for it. */
export function listenTo(box: HTMLElement, hear: (heard: Heard) => boolean): void {
  const placeOf = ({ target, offsetX, offsetY }: MouseEvent): Point => {
    // It counts from what is below the hand, and that can be something in the box.
    const inside = target instanceof HTMLElement && target !== box ? target : undefined;
    return [offsetX + (inside?.offsetLeft ?? 0), offsetY + (inside?.offsetTop ?? 0)];
  };
  const fingers = new Set<number>();
  for (const [name, does] of Object.entries(MOVES) as [keyof typeof MOVES, Pressed["does"]][]) {
    box.addEventListener(name, (event) => {
      const { pointerId: id, button } = event;
      const isMouse = event.pointerType !== "touch";
      if (does === "down") {
        if (button !== 0) {
          return;
        }
        fingers.add(id);
        // From here on, it hears of this finger wherever that goes.
        box.setPointerCapture(id);
      }
      if (fingers.has(id)) {
        if (does === "up" || does === "gone") {
          fingers.delete(id);
        }
        hear({ does, at: placeOf(event), id, isMouse });
      }
    });
  }
  const turn = (event: WheelEvent): void => {
    const { deltaY, deltaMode, ctrlKey } = event;
    // On a touchpad, two fingers that come together are a wheel with this key.
    const isFor = ctrlKey || box.matches(":focus") || !canScroll(box);
    const by = deltaY * (deltaMode === 0 ? 1 : deltaMode === 1 ? LINE : PAGE) * (ctrlKey ? 6 : 1);
    if (isFor && by !== 0 && hear({ does: "wheel", at: placeOf(event), by })) {
      event.preventDefault();
    }
  };
  box.addEventListener("wheel", turn, { passive: false });
  box.addEventListener("keydown", (event) => {
    const { key, target, shiftKey, altKey, ctrlKey, metaKey, isComposing } = event;
    const isFor = target === box && !ctrlKey && !metaKey && !isComposing;
    if (isFor && hear({ does: "key", key, isShift: shiftKey, isAlt: altKey })) {
      event.preventDefault();
      event.stopPropagation();
    }
  });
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
