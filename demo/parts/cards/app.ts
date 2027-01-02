import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Recipe {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly kept: boolean;
}
interface State {
  readonly recipes: readonly Recipe[];
}

const RecipeCard = (
  { id, name, about, kept }: Recipe,
  set: Setter<State>,
): Fill<typeof Drawing, "Recipes.List.Recipe"> => {
  const says = kept ? "Kept" : "Keep";
  return {
    Dish: { src: null, letter: name },
    Name: { to: `#${id}`, says: name },
    About: about,
    Keep: {
      says,
      on: kept,
      called: `${says} ${name}`,
      onPress: () =>
        set(({ recipes }) => ({
          recipes: recipes.map((one) => (one.id === id ? { ...one, kept: !one.kept } : one)),
        })),
    },
  };
};

export const app: Screen<State> = {
  start: () => ({
    recipes: [
      { id: "soup", name: "Potato soup", about: "Half an hour, four people", kept: false },
      { id: "bread", name: "Rye bread", about: "One loaf, ten slices", kept: true },
      { id: "pie", name: "Apple pie", about: "One hour, six people", kept: false },
    ],
  }),
  show: (now, set) =>
    fill(Drawing, "Recipes", {
      Recipe: { ...each(now.recipes, RecipeCard, set), says: "Recipes" },
    }),
};
