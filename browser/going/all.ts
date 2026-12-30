import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { app, bar, type Shared } from "./app";
import Drawing from "./drawing";

const DISHES = Array.from({ length: 60 }, (_, k) => ({ id: k + 1, name: `Dish ${k + 1}` }));

const all: Page<Shared, "/?find"> = {
  tab: "Dishes",
  show: ({ find = "", ...now }, set) =>
    fill(Drawing, "All dishes", {
      Bar: bar(now),
      Find: { value: find, onType: (words) => set(() => ({ find: words || undefined })) },
      Dish: each(
        DISHES.filter(({ name }) => name.includes(find)),
        ({ id, name }) => ({
          Name: { says: name, to: app.to("/dish/[id]", { id }) },
        }),
      ),
    }),
};
export default all;
