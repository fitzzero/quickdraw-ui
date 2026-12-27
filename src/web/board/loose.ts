// The key that lets go of everything that a pull could click into. Somebody can press it at any time, also in the middle of
// a pull while the hand holds still, and before the board has the focus.
import type { Surface } from "#web/board/surface";

export function followAlt(surface: Surface, signal: AbortSignal): void {
  const turn = (isLoose: boolean): void => {
    if (isLoose !== surface.isLoose) {
      surface.isLoose = isLoose;
      if (surface.showing) {
        surface.ears.wake();
      }
    }
  };
  const options = { signal, capture: true };
  for (const name of ["pointerdown", "pointermove"] as const) {
    // It can have gone down or up while another window had the keys.
    window.addEventListener(name, ({ altKey }) => turn(altKey), options);
  }
  for (const name of ["keydown", "keyup"] as const) {
    window.addEventListener(
      name,
      (event) => {
        turn(event.altKey);
        if (event.key === "Alt" && surface.showing) {
          // Some browsers would go to their menu.
          event.preventDefault();
        }
      },
      options,
    );
  }
  window.addEventListener("blur", () => turn(false), options);
}
