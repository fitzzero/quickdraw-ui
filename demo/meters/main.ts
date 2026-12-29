// "Rain barrels", with a meter in each row and a small chart that code draws. In the address: `?plain` leaves the page to the
// browser, `?count=1000` is for more barrels, and `?look=quickdraw` puts on a look out of garden/. `?every=2000` says how
// often the rain fills them, in milliseconds, and 0 is never. `?shipped` leaves out what only helps while developing.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import RainBarrels from "./drawing";
import { chart, meter, percent, sky } from "./sketches";

/** For the browser tests. */
export interface Hatch {
  readonly playing: Playing;
  readonly wear: (look: string) => Promise<void>;
  /** It has rained once more. */
  readonly rain: () => void;
}
interface State {
  /** How often it has rained since the page is open. */
  readonly step: number;
  readonly hour: number | undefined;
  readonly isAsked: boolean;
}
const asked = new URLSearchParams(location.search);
const [count, every] = [Number(asked.get("count") ?? 14), Number(asked.get("every") ?? 2500)];
const PLACES = ["Behind the shed", "At the gate", "By the roses", "Below the roof", "In the yard"];

/** The same each time: how full each of them is after so many showers, and how much it has rained in each hour. */
const wave = (seed: number): number => (Math.sin(seed * 12.9898) * 43_758.5453) % 1;
const levelOf = (id: number, step: number): number =>
  Math.min(1, Math.max(0.03, Math.abs(wave(id + 1)) + 0.25 * Math.sin(step / 3 + id * 2)));
const rainOf = (step: number): readonly number[] =>
  Array.from({ length: 24 }, (_, k) => {
    const at = k + step;
    return Math.max(0, 1.2 + 1.4 * Math.sin(at / 2.6) + 0.8 * Math.sin(at / 1.1));
  });

let rain: Hatch["rain"] = () => undefined;
const barrels: Screen<State> = {
  start: () => ({ step: 0, hour: undefined, isAsked: false }),
  show: ({ step, hour, isAsked }, set) => {
    const [hours, now] = [rainOf(step), hour ?? -1];
    const all = Array.from({ length: count }, (_, id) => ({ id, level: levelOf(id, step) }));
    const sum = hours.reduce((much, one) => much + one, 0);
    const close = (): void => set(() => ({ isAsked: false }));
    return fill(
      RainBarrels,
      "Rain barrels",
      {
        Ask: () => set(() => ({ isAsked: true })),
        When: hour === undefined ? "Rain today" : `${24 - now} hours ago`,
        "How much": `${(hours[now] ?? sum).toFixed(1)} mm`,
        Hours: chart(hours, hour, (at) => set(() => ({ hour: at }))),
        Barrel: each(
          all.sort((one, other) => other.level - one.level),
          ({ id, level }) => ({
            Where: `${PLACES[id % PLACES.length]} ${id + 1}`,
            Level: meter(level),
            Full: percent(level),
          }),
        ),
        "About them": isAsked ? { onClose: close, Close: close } : null,
      },
      { behind: sky((hours.at(-1) ?? 0) / 3.4) },
    );
  },
  follow: (set) => {
    rain = () => set(({ step }) => ({ step: step + 1 }));
    const timer = every > 0 ? setInterval(rain, every) : undefined;
    return () => clearInterval(timer);
  },
};

const load = async (look: string | null): Promise<Skin> => {
  if (!look) {
    return bones;
  }
  const { default: skin } = (await import(`../../garden/${look}.ts`)) as { default: Skin };
  return skin;
};
async function start(root: HTMLElement): Promise<void> {
  const playing = play(root, barrels, {
    skin: await load(asked.get("look")),
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
  const hatch: Hatch = {
    playing,
    wear: async (look) => playing.wear(await load(look)),
    rain: () => rain(),
  };
  Object.assign(window, { hatch });
}
const root = document.getElementById("app");
if (root) {
  void start(root);
}
