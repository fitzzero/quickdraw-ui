import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { app, bar, type Shared } from "./app";
import Drawing from "./drawing";

const KINDS = ["Soup", "Salad", "Cake"] as const;
interface Dish {
  readonly id: string;
  readonly kind: (typeof KINDS)[number];
  readonly isQuick: boolean;
  readonly votes: number;
}
interface State {
  readonly idea: string;
  readonly kind: Dish["kind"] | null;
  readonly isQuick: boolean;
  readonly dishes: readonly Dish[];
  /** The one that somebody has pressed. */
  readonly chosen: string | null;
}
const DISHES = Array.from({ length: 60 }, (_, k): Dish => {
  const kind = KINDS[k % KINDS.length] ?? "Soup";
  return { id: `${kind} ${k + 1}`, kind, isQuick: k % 2 === 0, votes: 0 };
});

const all: Page<Shared, "/?find", State> = {
  tab: "Dishes",
  about: { says: 'Sixty dishes, and "one" more & more.', picture: "/dishes.png" },
  start: () => ({ idea: "", kind: null, isQuick: false, dishes: DISHES, chosen: null }),
  show: (now, set) => {
    const { find = "", idea, kind, isQuick, dishes, chosen } = now;
    const voted = (id: string) => () =>
      set((state) => ({
        dishes: state.dishes.map((one) => (one.id === id ? { ...one, votes: one.votes + 1 } : one)),
      }));
    const add = (state: State): Partial<State> => {
      const next: Dish = { id: `${state.idea}!`, kind: "Soup", isQuick: true, votes: 0 };
      return { idea: "", dishes: [next, ...state.dishes] };
    };
    const [Find, Idea, Which] = [
      { value: find, onType: (words: string) => set(() => ({ find: words || undefined })) },
      {
        ...{ value: idea, onType: (words: string) => set(() => ({ idea: words })) },
        onEnter: () => set(add),
      },
      {
        Kind: {
          ...{ value: kind, options: KINDS },
          // Whoever wants another kind begins to look for something anew.
          onChoose: (next: Dish["kind"]) => set(() => ({ kind: next, find: undefined })),
        },
        Quick: { on: isQuick, onToggle: (on: boolean) => set(() => ({ isQuick: on })) },
      },
    ];
    const isShown = (one: Dish): boolean =>
      one.id.includes(find) && (!kind || one.kind === kind) && (!isQuick || one.isQuick);
    const Dish = each(dishes.filter(isShown), ({ id, votes }) => ({
      Name: { says: id, to: app.to("/dish/[id]", { id }) },
      Votes: `${votes}`,
      Vote: voted(id),
      onPress: () => set(() => ({ chosen: id })),
    }));
    const Question = chosen ? `Do we eat ${chosen}?` : "What do we eat tonight?";
    return now.here.wide
      ? fill(Drawing, "All dishes wide", {
          ...{ Bar: bar(now), Question, Find, Idea, Which },
          Dishes: { Dish },
        })
      : fill(Drawing, "All dishes", { Bar: bar(now), Question, Find, Idea, ...Which, Dish });
  },
};
export default all;
