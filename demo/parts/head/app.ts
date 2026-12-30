import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly people: number;
  /** Somebody else has changed it, and this page doesn't show that yet. */
  readonly news: string | null;
}

const headOf = ({ people, news }: State, set: Setter<State>): Fill<typeof Drawing, "Trip"> => ({
  is: news === null ? null : "with news",
  Back: "#trips",
  Name: "Weekend trip",
  About: `Three days, ${people} people`,
  Edit: () => undefined,
  Says: news ?? "",
  Show: () => set((now) => ({ people: now.people + 2, news: null })),
});

export const app: Screen<State> = {
  start: () => ({ people: 5, news: "Ben has added two people." }),
  show: (now, set) => fill(Drawing, "Trip", headOf(now, set)),
};
