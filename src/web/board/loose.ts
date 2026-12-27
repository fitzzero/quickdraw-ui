// The key that lets go of everything that a pull could snap to. Somebody can press it at any time, also in the middle of a
// pull while the hand holds still, and before the board has the focus.
import type { Surface } from "#web/board/surface";

export function followAlt(surface: Surface, signal: AbortSignal): void {
  /** It has changed something since it went down. So it isn't for the menu of the browser. */
  let isUsed = false;
  const turn = (isDown: boolean): void => {
    isUsed ||= isDown && surface.showing !== undefined;
    if (isDown !== surface.isLoose) {
      surface.isLoose = isDown;
      if (surface.showing) {
        surface.ears.wake();
      }
    }
  };
  // It can have gone down or up while another window had the keys.
  const move = ({ altKey }: PointerEvent): void => turn(altKey);
  const press = (event: KeyboardEvent): void => {
    turn(event.altKey);
    if (event.key === "Alt" && isUsed) {
      event.preventDefault();
      // Mostly the hand has let go before the key does.
      isUsed = event.type === "keydown";
    }
  };
  const options = { signal, capture: true };
  window.addEventListener("pointerdown", move, options);
  window.addEventListener("pointermove", move, options);
  window.addEventListener("keydown", press, options);
  window.addEventListener("keyup", press, options);
  window.addEventListener("blur", () => turn(false), options);
}
