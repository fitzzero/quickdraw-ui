// What a look says about a box, for each state that the box can be in, with nothing left open.
import { flatOf, seenOf } from "#flesh/numbers";
import type {
  Color,
  Full,
  Halo,
  Look,
  Paper,
  Settled,
  Shine,
  StateLook,
  TouchLook,
} from "#skin/skin";

/** So long it takes when a look doesn't say it: to the mouse and back, and until somebody feels that it's held. */
const [HOVER, PRESS] = [140, 70];

const shineOf = (halo: Halo | "none" | undefined, color: Color): Shine => {
  const { far = 0, soft, strong } = halo === undefined || halo === "none" ? NONE : halo;
  const seen = Math.round(seenOf(color) * Math.min(1, Math.max(0, strong)));
  return { far, soft, ink: ((color & 0xffffff00) | seen) >>> 0 };
};
const NONE: Halo = { soft: 0, strong: 0 };

/** `looks` are all that fit the box, the strongest last. */
export function settle(full: Full, looks: readonly Look[], paper: Paper): Full {
  const { line, ink } = full;
  const resolve = (...all: readonly StateLook[]): Settled => {
    const said: StateLook = Object.assign({}, ...all);
    const { fill = 0, edge = 0 } = said;
    const own = flatOf(line > 0 && seenOf(flatOf(edge)) > 0 ? edge : fill);
    return {
      ...{ fill, edge, ink: said.ink ?? ink },
      shadow: shineOf(said.shadow, paper.shadow ?? 0),
      glow: shineOf(said.glow, said.light ?? own),
    };
  };
  const rest: StateLook = Object.assign(
    { fill: full.fill, edge: full.edge },
    ...looks.flatMap(({ fill, edge, more = {} }) => [
      ...(fill === undefined ? [] : [{ fill }]),
      ...(edge === undefined ? [] : [{ edge }]),
      restOf(more),
    ]),
  );
  const [hover, press, off] = (["hover", "press", "off"] as const).map((state) => {
    const all = looks.flatMap(({ more }) => more?.[state] ?? []);
    return all.length === 0 ? undefined : (Object.assign({}, ...all) as TouchLook);
  });
  const quick = hover?.ms ?? HOVER;
  const states = {
    ...{ rest: resolve(rest), off: resolve(rest, off ?? {}) },
    hover: hover && resolve(rest, hover),
    press: press && resolve(rest, press),
    both: hover && press && resolve(rest, hover, press),
    ms: [quick, press?.ms ?? Math.min(quick, PRESS)] as const,
  };
  const { fill, edge, ink: dead } = states.off;
  return {
    ...full,
    pressed: flatOf(states.press?.fill ?? states.rest.fill),
    off: { fill: flatOf(fill), edge: flatOf(edge), ink: dead },
    states,
  };
}
/** What it always says, and not only for a while. */
const restOf = ({ fill, edge, light, shadow, glow }: StateLook): StateLook => ({
  ...(fill !== undefined && { fill }),
  ...(edge !== undefined && { edge }),
  ...(light !== undefined && { light }),
  ...(shadow !== undefined && { shadow }),
  ...(glow !== undefined && { glow }),
});
