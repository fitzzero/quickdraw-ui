// One chart for everything that changes over time: the messages of a week, of a day, and in that of one kind. All that somebody
// does stands in the address, so the same address is always the same picture: `?look=night` puts on a look out of garden/,
// `?path=day-0,words` goes into a lane, `?at=43200` is a moment, `?chosen=photos` a lane, and `?front` turns it to the front.
// `?plain` leaves the page to the browser.
import {
  chart,
  type Chart,
  type Lane,
  meter,
  ring,
  sign,
  type ChartView,
} from "@fitzzero/quickdraw-ui/chart";
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { each, type Filled, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import Drawing from "./drawing";
import { type Level, levelAt, MOST, TIME } from "./numbers";

/** For the browser tests. */
export interface Hatch {
  readonly playing: Playing;
  readonly wear: (look: string) => Promise<void>;
  readonly now: () => State;
  readonly put: (state: Partial<State>) => void;
}
export interface State {
  readonly path: readonly string[];
  readonly view: ChartView;
  readonly isNarrow: boolean;
}
const asked = new URLSearchParams(location.search);
const narrow = matchMedia("(max-width: 800px)");
const numberIn = (name: string): number | undefined =>
  asked.has(name) ? Number(asked.get(name)) : undefined;

let state: State = {
  path: (asked.get("path") ?? "day-0").split(",").filter(Boolean),
  view: {
    ...{ at: numberIn("at"), chosen: asked.get("chosen") ?? undefined },
    isFront: asked.has("front") ? asked.get("front") !== "no" : undefined,
  },
  isNarrow: narrow.matches,
};
let put: Hatch["put"] = () => undefined;

/** How many messages an hour that is, in words. */
const amountOf = (value: number): string => value.toFixed(value < 10 ? 1 : 0);
const chartOf = ({ path, view, isNarrow }: State, level: Level, set: Setter<State>): Chart =>
  chart({
    ...{ ...TIME, ...level, most: MOST, path, view, amountOf },
    levelOf: (value) => String(Math.round(value)),
    onView: (next) => set(() => ({ view: next })),
    onBack: () => set(() => ({ path: path.slice(0, -1), view: {} })),
    ...(path.length < 2 && {
      onOpen: (id) =>
        set(() => ({ path: [...path, String(id)], view: { ...view, chosen: undefined } })),
    }),
    ...(isNarrow && { words: { lane: "Lane phone", mark: "Mark phone" } }),
  });
function show(now: State, set: Setter<State>): Filled {
  state = now;
  const { path, view, isNarrow } = now;
  const level = levelAt(path);
  const history = chartOf(now, level, set);
  const { reads, names, marks, turn } = history;
  const go = (next: readonly string[]) => (): void => set(() => ({ path: next, view: {} }));
  const back = path.length > 0 ? go(path.slice(0, -1)) : null;
  const says = reads.sum === null ? "" : `${amountOf(reads.sum)} messages an hour`;
  const [week, day] = [
    { onPress: go([]), on: path.length === 0 },
    { onPress: go(["day-0"]), on: path.length > 0 },
  ];
  if (isNarrow) {
    return fill(Drawing, "Charts phone", {
      ...{ "Back phone": back, "Which phone": level.says, "Front phone": turn },
      ...{ "At phone": reads.says, "Much phone": says, "History phone": history },
      ...{ "Lane phone": names, "Mark phone": marks, "Week phone": week, "Day phone": day },
      "Tile phone": each(level.lanes.slice(0, 3), (lane) => ({
        ...{ "Tile name": lane.name, "Tile line": tileOf(lane) },
      })),
    });
  }
  const { whole } = reads;
  const isWhole = level.depth === "each";
  return fill(Drawing, "Charts", {
    ...{ Back: back, Which: level.says, Says: level.about, Week: week, Day: day },
    ...{ Front: { onPress: turn, on: view.isFront === true } },
    ...{ History: history, Lane: names, Mark: marks },
    ...{ When: reads.says, "How much": isWhole ? says : "Messages an hour, on each day" },
    ...{ Reads: isWhole ? "a whole" : null, Share: meter(whole) },
    Part: each(
      reads.lanes,
      (lane, all) => ({
        ...{ Sign: sign({ ...all, only: lane.id }), Name: lane.name, Value: lane.says },
        Meter: meter({ ...all, most: MOST / 2, only: lane.id }),
      }),
      whole,
    ),
    Ring: ring({ ...whole, says: `By part at ${reads.says}` }),
  });
}
/** A small chart for each lane. It's the same one as long as the lane is. */
const tileOf = (lane: Lane): Chart =>
  chart({ ...TIME, most: MOST / 3, says: lane.name, lanes: [lane], isSmall: true });
const charts: Screen<State> = {
  start: () => state,
  show,
  follow: (set) => {
    put = (next) => set(() => next);
    const tell = (): void => set(() => ({ isNarrow: narrow.matches }));
    narrow.addEventListener("change", tell);
    return () => narrow.removeEventListener("change", tell);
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
  const playing = play(root, charts, {
    skin: await load(asked.get("look")),
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
  const hatch: Hatch = {
    playing,
    wear: async (look) => playing.wear(await load(look)),
    now: () => state,
    put: (next) => put(next),
  };
  Object.assign(window, { hatch });
}
const root = document.getElementById("app");
if (root) {
  void start(root);
}
