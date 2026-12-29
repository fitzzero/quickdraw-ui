// For tests only: somebody walks through a board without a browser, with a hand on it and a clock that a test moves on.
import { asNotes, MEANS, widths } from "#board/fixture";
import type { Pane } from "#board/view";
import type { Step } from "#board/walk";
import { alone, type Beside } from "#board/wire";
import { Hand } from "#web/board/hand";
import { measureOf } from "#web/board/paint";
import type { Desk } from "#web/board/press";
import { Surface } from "#web/board/surface";
import { Walk } from "#web/board/walk";

/** What the hand asks for, and only a browser has. */
export const newWindow = (): object =>
  Object.assign(new EventTarget(), { setTimeout: () => 0, clearTimeout: () => undefined });
export const WHEEL = { DOM_DELTA_LINE: 1 };
/** In milliseconds. It goes on with each picture. */
export const clock = { time: 0 };
export type Places = NonNullable<Beside["places"]>;

const nothing = (): void => {};
type At = readonly [x: number, y: number];
/** So much the bars take at the lower edge, and so much the words of a walk. */
const [BARS, WORDS] = [78, 150];

/** What a pointer does. */
interface Pointer {
  readonly step: () => void;
  readonly say: (name: string, x: number, y: number, more?: object) => void;
}
export interface Walked extends Pick<Pointer, "say"> {
  readonly surface: Surface;
  readonly walk: Walk;
  readonly wire: ReturnType<typeof alone>;
  /** What whoever shows the walk has heard. */
  readonly heard: readonly string[];
  /** So many pictures, or until everything rests. Says how many it took. */
  readonly pass: (most?: number) => number;
  readonly pull: (from: At, to: At, more?: object, pictures?: number) => void;
  readonly click: (more?: object) => void;
  /** Another size of the window. */
  readonly size: (wide: number, high: number) => void;
}

class Canvas extends EventTarget {
  readonly style = { cursor: "" };
  setPointerCapture(): void {
    // Nobody takes the hand away here.
  }
  getBoundingClientRect(): { readonly left: number; readonly top: number } {
    return { left: 0, top: 0 };
  }
}
function pointerOn(surface: Surface, onMenu: () => void): Pointer {
  const canvas = new Canvas();
  const desk: Desk = {
    measure: () => measureOf({ skin: MEANS.skin, wideOf: widths }, surface.view.zoom),
    menu: onMenu,
    ...{ write: nothing, change: nothing, writeOn: nothing, sayAt: nothing },
    ...{ finish: nothing, say: nothing, sayOnce: nothing, made: nothing },
  };
  const element = canvas as unknown as HTMLElement;
  const hand = new Hand(element, surface, desk, new AbortController().signal);
  return {
    step: () => hand.step(),
    say: (name, x, y, more = {}) => {
      const event = new Event(name, { cancelable: true });
      const is = { pointerId: 1, pointerType: "mouse", button: 0, shiftKey: false };
      canvas.dispatchEvent(Object.assign(event, { ...is, clientX: x, clientY: y, ...more }));
    },
  };
}
/** A board with these steps, and the walk through it. */
function openOn(wire: Walked["wire"], heard: string[]): Pick<Walked, "surface" | "walk"> {
  let walk: Walk | undefined = undefined;
  const now = (): Walk | undefined => walk;
  const ears = {
    ...{ wake: nothing, say: nothing },
    follow: (to: (path: string) => string) => now()?.follow(to),
    refresh: () => now()?.check(),
    turnStep: (by: -1 | 0 | 1) => now()?.turn(by),
  };
  const surface = new Surface(wire, { ...MEANS, wideOf: widths }, ears);
  surface.pane = { wide: 1400, high: 900, top: 46, bottom: BARS, side: 24 };
  const own = new Walk(surface, {
    onTurn: () => heard.push(surface.canDraw ? "begins" : "ends"),
    onChange: () => {
      const { at, isOn, hasLeft } = own;
      const bottom = isOn ? WORDS : BARS;
      if (bottom !== surface.pane.bottom) {
        surface.pane = { ...surface.pane, bottom };
        own.check();
      }
      heard.push(`${at}${isOn ? "" : " off"}${hasLeft ? " left" : ""}`);
    },
  });
  walk = own;
  surface.strokes.open();
  return { surface, walk: own };
}
export function walkOn(text: string, places: Places, steps: readonly Step[]): Walked {
  const wire = alone({ n: 0, text, beside: { places, notes: asNotes(steps) } });
  const heard: string[] = [];
  const { surface, walk } = openOn(wire, heard);
  const { step, say } = pointerOn(surface, () => heard.push("menu"));
  /** In the order of `Stage`. */
  const picture = (): boolean => {
    clock.time += 16;
    step();
    const { all } = surface.sheets;
    const moves = [walk.step(16), surface.move(16), ...all.map(({ glide }) => glide.step(16))];
    all.forEach((sheet) => (sheet.at = sheet.place));
    moves.push(surface.angle.step(16));
    walk.look();
    return moves.includes(true);
  };
  const pass: Walked["pass"] = (most = 400) => {
    let count = 0;
    while (count < most && picture()) {
      count += 1;
    }
    return count;
  };
  return {
    ...{ surface, walk, wire, heard, pass, say },
    pull: ([x, y], [toX, toY], more = {}, pictures = 6) => {
      say("pointerdown", x, y, more);
      for (let k = 1; k <= pictures; k++) {
        const share = k / pictures;
        say("pointermove", x + (toX - x) * share, y + (toY - y) * share, more);
        pass(1);
      }
      say("pointerup", toX, toY, more);
    },
    click: (more = {}) => {
      say("pointerdown", 600, 300, more);
      say("pointerup", 600, 300, more);
    },
    size: (wide, high) => {
      const pane: Pane = { ...surface.pane, wide, high };
      surface.pane = pane;
      walk.check();
    },
  };
}
