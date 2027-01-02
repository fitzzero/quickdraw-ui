import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

type Tab = "mine" | "team" | "plan";
interface State {
  readonly tab: Tab;
  readonly name: string;
  readonly people: number;
}

function tabsOf(
  { tab }: State,
  show: (next: Tab) => void,
): Pick<Fill<typeof Drawing, "Settings">, "Mine" | "Team" | "Plan" | "Pane"> {
  return {
    Mine: () => show("mine"),
    Team: () => show("team"),
    Plan: () => show("plan"),
    Pane: tab,
  };
}

export const app: Screen<State> = {
  start: () => ({ tab: "mine", name: "Ada Moss", people: 5 }),
  show: (now, set) =>
    fill(Drawing, "Settings", {
      ...tabsOf(now, (tab) => set(() => ({ tab }))),
      "My name": { value: now.name, onType: (name) => set(() => ({ name })) },
      Members: `${now.people} people share this place.`,
      Invite: () => set(({ people }) => ({ people: people + 1 })),
    }),
};
