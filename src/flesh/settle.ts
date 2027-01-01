// What a look says about a box, for each state that the box can be in, with nothing left open.
import { endOf, flatOf } from "#flesh/numbers";
import { seenOf } from "#skin/mix";
import type {
  Color,
  Full,
  Halo,
  Look,
  Off,
  OffLook,
  Paper,
  Settled,
  Shine,
  StateLook,
  States,
  TouchLook,
} from "#skin/skin";

/** So long it takes when a look doesn't say it: to the mouse and back, and until somebody feels that it's held. */
const [HOVER, PRESS] = [140, 70];

const shineOf = (halo: Halo | "none" | undefined, color: Color): Shine => {
  const { far = 0, soft, strong } = halo === undefined || halo === "none" ? NONE : halo;
  const seen = Math.round(seenOf(color) * Math.min(1, Math.max(0, strong)));
  return { far, soft, ink: seen === 0 ? 0 : ((color & 0xffffff00) | seen) >>> 0 };
};
const NONE: Halo = { soft: 0, strong: 0 };

/**
 * `looks` are all that fit the box, the strongest last. With `isRow`, it's one of many, and somebody can choose it. When a look says
 * nothing about that, it has the color of marked words. Every look has one, and everything can be read on it.
 */
export function settle(full: Full, looks: readonly Look[], paper: Paper, isRow = false): Full {
  const { line, ink, wrong: own } = full;
  const resolve = (...all: readonly StateLook<Color>[]): Settled => {
    const said: StateLook<Color> = Object.assign({}, ...all);
    const { fill = 0, edge = 0 } = said;
    const light = flatOf(line > 0 && seenOf(flatOf(edge)) > 0 ? edge : fill);
    const { rises, leans } = said as TouchLook<Color>;
    return {
      ...{ fill, edge, ink: said.ink ?? ink },
      shadow: shineOf(said.shadow, paper.shadow ?? 0),
      glow: shineOf(said.glow, said.light ?? light),
      ...(rises !== undefined && { rises }),
      ...(leans !== undefined && { leans }),
    };
  };
  const rest: StateLook<Color> = Object.assign(
    { fill: full.fill, edge: full.edge },
    ...looks.flatMap(({ fill, edge, more = {} }) => [
      ...(fill === undefined ? [] : [{ fill }]),
      ...(edge === undefined ? [] : [{ edge }]),
      restOf(more),
    ]),
  );
  const [hover, press, off, on, wrong] = STATES.map((state) => {
    const all = looks.flatMap(({ more }) => more?.[state] ?? []);
    return all.length === 0 ? undefined : (Object.assign({}, ...all) as TouchLook<Color>);
  });
  const quick = hover?.ms ?? HOVER;
  const chosen = resolve(rest, on ?? press ?? (isRow ? { fill: paper.mark } : {}));
  const fault = { ...resolve(rest, { edge: own.edge }, wrong ?? {}), line: own.line };
  const states: States = {
    ...{ rest: resolve(rest), off: resolve(rest, lowered(off)), on: chosen, wrong: fault },
    wrongOn: { ...flatOn(chosen), edge: fault.edge, line: fault.line },
    hover: hover && resolve(rest, hover),
    press: press && resolve(rest, press),
    both: hover && press && resolve(rest, hover, press),
    ms: [quick, press?.ms ?? Math.min(quick, PRESS)],
  };
  return {
    ...full,
    pressed: flatOf((states.press ?? states.rest).fill),
    ...{ off: flat(states.off), on: flat(states.on), states },
    wrong: { ...flat(states.wrong), line: own.line },
    reach: reachOf(states, full.thick),
  };
}
const STATES = ["hover", "press", "off", "on", "wrong"] as const;
/** What nobody can use never stands out further than what one can. */
const lowered = ({ rises, ...off }: OffLook<Color> = {}): OffLook<Color> =>
  rises === undefined ? off : { ...off, rises: Math.min(0, rises) };
/** A switch that is on stands out as far as one that is off, whatever a press does with it. */
const flatOn = ({ rises: _rises, leans: _leans, ...on }: Settled): Settled => on;
const flat = ({ fill, edge, ink }: Settled): Off => ({
  ...{ fill: flatOf(fill), edge: flatOf(edge), ink },
});
/** So far one can see something of it around the box, in any state. Its shadow and its light go around its side as well. */
const reachOf = ({ rest, off, on, wrong, hover, press, both }: States, thick = 0): number => {
  const halos = [rest, off, on, wrong, hover, press, both].flatMap((one) =>
    one ? [one.shadow, one.glow] : [],
  );
  const around = halos.map(({ far, soft, ink }) => (seenOf(ink) > 0 ? endOf(far, soft) : 0));
  return Math.max(...around) + thick + Math.max(0, hover?.rises ?? 0);
};
/** What it always says, and not only for a while. */
const restOf = ({ fill, edge, light, shadow, glow }: StateLook<Color>): StateLook<Color> => ({
  ...(fill !== undefined && { fill }),
  ...(edge !== undefined && { edge }),
  ...(light !== undefined && { light }),
  ...(shadow !== undefined && { shadow }),
  ...(glow !== undefined && { glow }),
});
