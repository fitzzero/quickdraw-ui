import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const SHOWN = 4;
const ME = "Mia Bell";
interface State {
  readonly people: readonly string[];
}

const FaceItem = (name: string): Fill<typeof Drawing, "Crew.Who.Face"> => ({
  src: null,
  says: name,
});

function facesOf({ people }: State, set: Setter<State>): Fill<typeof Drawing, "Crew"> {
  const rest = people.length - SHOWN;
  const isJoined = people.includes(ME);
  return {
    Who: rest > 0 ? "more" : null,
    Face: { ...each(people.slice(0, SHOWN), FaceItem), says: "People" },
    More: rest > 0 ? `and ${rest} more` : "",
    Join: {
      says: isJoined ? "Leave watch" : "Join watch",
      on: isJoined,
      onPress: () =>
        set((now) => ({
          people: now.people.includes(ME)
            ? now.people.filter((one) => one !== ME)
            : [ME, ...now.people],
        })),
    },
  };
}

export const app: Screen<State> = {
  start: () => ({
    people: ["Ada Moss", "Ben Hale", "Cleo Finn", "Dan Reed", "Ella Ward", "Finn Cole"],
  }),
  show: (now, set) => fill(Drawing, "Crew", facesOf(now, set)),
};
