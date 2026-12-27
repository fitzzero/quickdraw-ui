// The ink that the lab is drawn in. One chooses it at the edge of the window, and this browser keeps it.
import { type Color, type Ink, ink, INKS } from "@fitzzero/quickdraw-ui/skin";

/** Where the dots stand is up to the page. Its own style comes after this one. */
const STYLE = `
#inks { display: flex; }
#inks button {
  all: unset; display: grid; place-items: center; width: 24px; height: 44px; cursor: pointer;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
#inks button::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: var(--own); }
#inks [aria-pressed="true"]::before { outline: 1.5px solid var(--own); outline-offset: 2px; }
#inks :focus-visible { outline: 2px solid var(--own); outline-offset: -2px; border-radius: 8px; }
`;
/** A color for the day and one for the night, as CSS writes that. */
function bothOf({ day, night }: Ink, pick: (side: Ink["day"], isNight: boolean) => Color): string {
  const [light, dark] = [pick(day, false), pick(night, true)].map(
    (color) => `#${color.toString(16).padStart(8, "0")}`,
  );
  return `light-dark(${light}, ${dark})`;
}
/** What the lab itself is drawn with, so that a page doesn't lie in another ink. */
export function dress(chosen: Ink): void {
  const { style } = document.documentElement;
  const say = (name: string, pick: Parameters<typeof bothOf>[1]): void =>
    style.setProperty(name, bothOf(chosen, pick));
  say("--ground", ({ board }) => board.fill);
  say("--raised", ({ depths }, isNight) => depths[isNight ? 1 : 0] ?? 0);
  say("--ink", (side) => side.ink);
  say("--soft", ({ names }) => names);
  say("--line", ({ line }) => line);
  say("--hand", ({ board }) => board.hand);
}

const KEPT = "quickdraw-ink";
/** With two people on one page, each of them has one of their own. */
const keyOf = (whose: string): string => [KEPT, whose].filter(Boolean).join(" of ");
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
    // The next time, it's the usual one again.
  }
}
/** A dot for each ink, in `#inks`. */
export function inkDots(first: Ink, choose: (chosen: Ink) => void): void {
  const dots = INKS.map((one) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.title = one.name;
    dot.setAttribute("aria-label", one.name);
    dot.style.setProperty(
      "--own",
      bothOf(one, ({ board }) => board.hand),
    );
    dot.addEventListener("click", () => {
      show(one);
      choose(one);
    });
    return dot;
  });
  const show = (now: Ink): void => {
    for (const [k, dot] of dots.entries()) {
      dot.setAttribute("aria-pressed", String(INKS[k] === now));
    }
  };
  show(first);
  const style = document.createElement("style");
  style.textContent = STYLE;
  document.head.prepend(style);
  const element = document.getElementById("inks");
  element?.replaceChildren(...dots);
  // Whoever draws goes on with that, and their keys stay with the board.
  element?.addEventListener("mousedown", (event) => event.preventDefault());
}
