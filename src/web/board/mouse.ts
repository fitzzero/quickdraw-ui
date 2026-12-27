// Whether the mouse itself has moved. Some browsers also say so when something else has gone from below it, such as a list, and
// nobody has looked for what is there now. Others don't say how far it has moved when it has just come into the window.

/** There is one mouse, however many boards there are. */
let [x, y, isMoved] = [Number.NaN, Number.NaN, false];
/** Listens before everything else in there hears about the mouse. */
export function watchMouse(board: HTMLElement): void {
  board.addEventListener(
    "pointermove",
    ({ pointerType, clientX, clientY }) => {
      isMoved = pointerType !== "touch" && (clientX !== x || clientY !== y);
      [x, y] = [clientX, clientY];
    },
    { capture: true, passive: true },
  );
}
/** For whoever hears that the mouse has moved. A finger never does. */
export const hasMoved = (): boolean => isMoved;
