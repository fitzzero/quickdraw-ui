// The ink that the lab is drawn in. One chooses it at the edge of the window, and this browser keeps it.
import { type Color, type Ink, ink, INKS } from "@fitzzero/quickdraw-ui/skin";

/** With two people on one page, each of them has one of their own. */
const keyOf = (whose: string): string => `quickdraw-ink${whose && ` of ${whose}`}`;
export function keptInk(whose = ""): Ink {
  try {
    const kept = localStorage.getItem(keyOf(whose));
    return INKS.find(({ name }) => name === kept) ?? ink("bone");
  } catch {
    return ink("bone");
  }
}
export function keepInk({ name }: Ink, whose = ""): void {
  try {
    localStorage.setItem(keyOf(whose), name);
  } catch {
    // Then it's the usual one again the next time.
  }
}
const css = (color: Color): string => `#${color.toString(16).padStart(8, "0")}`;
/** A color as CSS writes it, once for the day and once for the night. */
export const bothOf = ({ day, night }: Ink, pick: (side: Ink["day"]) => Color): string =>
  `light-dark(${css(pick(day))}, ${css(pick(night))})`;

/** A dot for each ink. The page says where they stand. */
export function inkDots(element: HTMLElement, first: Ink, choose: (ink: Ink) => void): void {
  const show = (now: Ink): void => {
    for (const [k, dot] of [...element.children].entries()) {
      dot.setAttribute("aria-pressed", String(INKS[k] === now));
    }
  };
  element.replaceChildren(
    ...INKS.map((one) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.title = `In ${one.name}`;
      dot.setAttribute("aria-label", dot.title);
      dot.style.setProperty(
        "--own",
        bothOf(one, ({ board }) => board.hand),
      );
      dot.addEventListener("click", () => {
        show(one);
        choose(one);
      });
      return dot;
    }),
  );
  show(first);
}
