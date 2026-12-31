// The only page with sliders, in a drawing of its own. So what these need comes along with this page, and not before. As in days.ts, a build
// is always made on a Monday, and somebody opens the page on a Tuesday.
import {
  column,
  drawing,
  each,
  fill,
  link,
  row,
  same,
  screen,
  slider,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";

const Taste = drawing({
  Bar: row({ Dishes: link("All"), About: link("Us"), Days: link("Days") }),
  "Season it": screen({
    Bar: same("Bar"),
    Question: title("How do you like it?"),
    "Salt label": text("How much salt").for("Salt"),
    Salt: slider,
    Heat: slider,
    Says: text("30, nothing, told 0 times").example,
    Days: column.rest.scrolls({
      Day: column.many({
        "Much label": text("Monday").example.for("Much"),
        Much: slider,
      }),
    }),
  }),
});
const isThere = typeof document !== "undefined";
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
interface State {
  readonly salt: number;
  readonly heat: number | null;
  readonly spoons: Readonly<Record<string, number>>;
  /** So often code has heard that somebody has chosen something. */
  readonly told: number;
}
const taste: Page<Shared, "/taste", State> = {
  tab: "Season it",
  start: () => ({ salt: 30, heat: null, spoons: {}, told: 0 }),
  show: ({ salt, heat, spoons, told, ...now }, set) =>
    fill(Taste, "Season it", {
      Bar: bar(now),
      Salt: {
        value: salt,
        step: 5,
        onChoose: (next) => set(({ told: count }) => ({ salt: next, told: count + 1 })),
      },
      Heat: {
        value: heat,
        onChoose: (next) => set(({ told: count }) => ({ heat: next, told: count + 1 })),
      },
      Says: `${salt}, ${heat ?? "nothing"}, told ${told} times`,
      Day: each(
        isThere ? DAYS.slice(1) : DAYS.slice(0, 6),
        (day, all) => ({
          "Much label": day,
          Much: {
            ...{ value: all[day] ?? 2, most: 10 },
            onChoose: (next: number) =>
              set((last) => ({ spoons: { ...last.spoons, [day]: next }, told: last.told + 1 })),
          },
        }),
        spoons,
      ),
    }),
};
export default taste;
