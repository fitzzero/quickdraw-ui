import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import Drawing from "./drawing";

type Dish = { id: number; name: string; votes: number };
type State = { dishes: Dish[]; idea: string };

const vote = ({ dishes }: State, id: number) => ({
  dishes: dishes
    .map((dish) => (dish.id === id ? { ...dish, votes: dish.votes + 1 } : dish))
    .sort((one, other) => other.votes - one.votes),
});
const add = ({ dishes, idea }: State) => ({
  dishes: idea ? [...dishes, { id: dishes.length, name: idea, votes: 1 }] : dishes,
  idea: "",
});

const dinner: Screen<State> = {
  // What is true when the page opens.
  start: () => ({ dishes: [{ id: 0, name: "Soup", votes: 2 }], idea: "" }),
  // What the boxes of the drawing hold for that. It runs again after each `set`.
  show: ({ dishes, idea }, set) =>
    fill(Drawing, "Dinner", {
      Dish: each(dishes, ({ id, name, votes }) => ({
        Name: name,
        Votes: `${votes}`,
        "Me too": () => set((now) => vote(now, id)),
      })),
      Idea: { value: idea, onType: (text) => set(() => ({ idea: text })), onEnter: () => set(add) },
    }),
};

play(document.getElementById("app") as HTMLElement, dinner, { skin: withoutNames(bones) });
