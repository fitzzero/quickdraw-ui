// A list that changes by itself: others play, and whoever gets more points rises. So one sees who that was.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

export interface Run {
  readonly id: number;
  readonly name: string;
  readonly points: number;
  /** The first has the most points, however the list is sorted. */
  readonly place: number;
}
export interface State {
  readonly runs: readonly Run[];
  readonly isByName: boolean;
  /** Whether others play right now. */
  readonly isLive: boolean;
}

const NAMES =
  "Ada Ben Cleo Dan Ella Finn Gia Hugo Iris Jon Kira Leo Mona Nils Olga Paul Quinn Rosa Sami Tilda".split(
    " ",
  );
/** A round brings so many points, and whoever is one place further up has so many more at the beginning. */
const [ROUND, STEP] = [200, 70];

const nameOf = (id: number): string => {
  const name = NAMES[id % NAMES.length] ?? "";
  return id < NAMES.length ? name : `${name} ${Math.floor(id / NAMES.length) + 1}`;
};
/** So many people who have played, the best one first. */
const runsOf = (count: number): readonly Run[] =>
  Array.from({ length: count }, (_, at) => ({
    id: at,
    name: nameOf((at * 7) % count),
    points: (count - at) * STEP,
    place: at + 1,
  }));

/** Gives each of them their place. One that has stayed the same is the same as before, so its row stays as it is. */
function placed(runs: readonly Run[], isByName: boolean): readonly Run[] {
  const byPoints = [...runs]
    .sort((one, other) => other.points - one.points)
    .map((run, at) => (run.place === at + 1 ? run : { ...run, place: at + 1 }));
  return isByName ? byPoints.sort((one, other) => one.name.localeCompare(other.name)) : byPoints;
}
/** Somebody has played, and maybe better than others. */
const withRound = ({ runs, isByName }: State, id: number, points: number): Partial<State> => ({
  runs: placed(
    runs.map((run) => (run.id === id ? { ...run, points: run.points + points } : run)),
    isByName,
  ),
});
/** Somebody plays for the first time, and somebody else doesn't want to be in the list any more. */
function withOther({ runs, isByName }: State): Partial<State> {
  const id = 1 + Math.max(0, ...runs.map((run) => run.id));
  const { points } = pick(runs);
  const gone = pick(runs);
  const fresh: Run = { id, name: nameOf(id), points: points + 1, place: 0 };
  return { runs: placed([...runs.filter((run) => run !== gone), fresh], isByName) };
}
const pick = (runs: readonly Run[]): Run => runs[Math.floor(Math.random() * runs.length)] as Run;

type Follow = NonNullable<Screen<State>["follow"]>;
/** Every so many milliseconds, somebody has played. In an app, this comes from a server. */
export const othersPlay =
  (every: number): Follow =>
  (set) => {
    let round = 0;
    const timer = setInterval(() => {
      round++;
      set((state) => {
        if (!state.isLive) {
          return {};
        }
        const points = ROUND + Math.floor(Math.random() * 3) * STEP;
        return round % 4 === 0 ? withOther(state) : withRound(state, pick(state.runs).id, points);
      });
    }, every);
    return () => clearInterval(timer);
  };

const RunRow = (run: Run, set: Setter<State>): Fill<typeof Drawing, "Run"> => ({
  Place: String(run.place),
  Who: run.name,
  Points: run.points.toLocaleString("en-US"),
  onPress: () => set((state) => withRound(state, run.id, ROUND)),
});

/** The page with so many people. */
export const scoresWith = (count: number, follow?: Follow): Screen<State> => ({
  start: () => ({ runs: runsOf(count), isByName: false, isLive: follow !== undefined }),
  ...(follow && { follow }),
  show: ({ runs, isByName, isLive }, set) =>
    fill(Drawing, "High scores", {
      Order: {
        says: isByName ? "By points" : "By name",
        onPress: () =>
          set((state) => ({ isByName: !isByName, runs: placed(state.runs, !isByName) })),
      },
      Run: each(runs, RunRow, set),
      Others: { on: isLive, onToggle: (on) => set(() => ({ isLive: on })) },
    }),
});
