// How large the line and the knob of a slider are, and what they look like. Only the word `slider` brings this along.
import type { Cell } from "#engine/page";
import { lightOf } from "#skin/lab";
import type { Color, Full, Look, Off, Seen, Skin, StateLook } from "#skin/skin";

/** So high is its line, and so large the knob on it. */
export const SLIDE = { line: 6, knob: 20 } as const;
/** Without a word about that in its look, it's so large that a finger can hit it. */
const [HIGH, WIDE] = [{ high: 44 }, { wide: 120 }] as const;
/**
 * What a skin doesn't say about a slider is as with its switches. But how wide those are says nothing about one. And in flat colors, what
 * they call `pressed` is a switch that is on, and nobody holds that down.
 */
export function looksIn({ kinds }: Skin): readonly (Look | undefined)[] {
  const { pressed: _on, ...toggle } = kinds.toggle ?? {};
  return [{ ...HIGH, ...toggle, ...WIDE }, kinds.slider];
}

const CLEAR = { fill: 0, edge: 0, ink: 0 };
/** Its box shows nothing itself, in none of its states. */
const UNDER = {
  ...{ ...CLEAR, line: 0, pressed: 0, states: undefined },
  ...{ off: CLEAR, on: CLEAR, wrong: { ...CLEAR, line: 0 } },
};
/**
 * One only sees what is in its box. So that has the look of a slider, and the box has none. Below others, it's never lower than its look
 * says, also when it takes the rest of a column: it has no words that would hold its room, and a finger couldn't hit it.
 */
export const partsOf = (
  skin: Skin,
  seen: Seen,
  look: Full,
  isInRow: boolean,
): Pick<Cell, "look" | "slide" | "wants"> => ({
  ...{ look: { ...look, ...UNDER }, slide: asSlider(skin, seen, look) },
  ...(!isInRow && { wants: look.high }),
});
/**
 * The knob of a switch can be as light as the page, because it lies on something dark there. But that of a slider lies on a thin line. So as
 * long as a skin says nothing about it, the knob and the bar up to it both have the color of what the one of a switch lies on while that is
 * on. Only where one could hardly see that, they have the other one. And when a skin only says something about the bar, that is for both.
 */
function asSlider(skin: Skin, seen: Seen, look: Full): Full {
  const { paper } = skin;
  const { on, states } = look;
  const lit = states ? on : switchOn(skin, look);
  const around = paper.depths[Math.min(seen.depth, paper.depths.length - 1)] ?? 0;
  const behind = around % 256 > 0 ? around : paper.ground;
  const strong = lit.fill % 256 > 0 && standsOut(lit.fill, behind) ? lit.fill : lit.edge;
  const said = ownOn(skin, seen);
  const seenIn = <C>({ fill, edge }: { readonly fill: C; readonly edge: C }) => {
    const bar = said.fill === undefined ? strong : fill;
    return { fill: bar, edge: said.edge === undefined ? bar : edge };
  };
  return {
    ...{ ...look, on: { ...on, ...seenIn(on) } },
    ...(states && { states: { ...states, on: { ...states.on, ...seenIn(states.on) } } }),
  };
}
/** What the one of a switch lies on in flat colors while that is on, and that knob. Those of the slider itself say nothing about it. */
const switchOn = ({ kinds: { toggle = {} } }: Skin, look: Full): Omit<Off, "ink"> => ({
  ...{ fill: toggle.pressed ?? toggle.fill ?? look.fill, edge: toggle.edge ?? look.edge },
  ...toggle.on,
});
/** What a skin itself says about the bar and the knob, for all sliders or just for this one. */
const ownOn = ({ kinds, boxes }: Skin, { addresses }: Seen): StateLook =>
  Object.assign(
    {},
    ...[kinds.slider, ...addresses.map((address) => boxes?.[address])].map(
      (own) => own?.on ?? own?.more?.on,
    ),
  );
/** Whether everybody can see something without words on that color. The numbers are those of WCAG. */
function standsOut(one: Color, behind: Color): boolean {
  const [a, b] = [one, behind].map((color) => {
    const [red, green, blue] = lightOf(color);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
  }) as [number, number];
  return Math.max(a, b) >= Math.min(a, b) * 3;
}
