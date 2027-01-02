// What only a browser knows: which day it is. A build is always made on a Monday, and somebody opens the page on a Tuesday.
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import closed from "./closed";
import Drawing from "./drawing";

const isThere = typeof document !== "undefined";
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday"];
const HOURS = Array.from({ length: 24 }, (_, hour) => `${hour}:00`);
const MEALS = ["Soup", "Cake"];

/** What somebody has typed and chosen for each day. */
type Plans = Readonly<
  Record<string, { readonly wish?: string; readonly meal?: string; readonly keep?: boolean }>
>;
interface State {
  readonly cooks: readonly string[];
  readonly plans: Plans;
}
const days: Page<Shared, "/days", State> = {
  tab: "The next days",
  start: () => ({ cooks: [], plans: {} }),
  show: (now, set) => {
    if (now.isInCellar) {
      return closed;
    }
    const next = isThere ? DAYS.slice(1) : DAYS.slice(0, 3);
    const plan = (day: string, more: Plans[string]) =>
      set(({ plans }) => ({ plans: { ...plans, [day]: { ...plans[day], ...more } } }));
    return fill(Drawing, "The next days", {
      Bar: bar(now),
      Late: isThere ? "late" : null,
      Early: isThere ? null : "early",
      Day: each(next, (day) => ({
        Called: day,
        Cook: () => set(({ cooks }) => ({ cooks: [...cooks, day] })),
      })),
      Cooks: now.cooks.join(", ") || "Nobody cooks",
      Hour: each(HOURS, (hour) => hour),
      Wish: each(
        next,
        (day, plans) => ({
          For: day,
          What: { value: plans[day]?.wish ?? "", onType: (wish: string) => plan(day, { wish }) },
          Meal: {
            ...{ value: plans[day]?.meal ?? null, options: MEALS },
            onChoose: (meal: string) => plan(day, { meal }),
          },
          Keep: {
            on: plans[day]?.keep === true,
            onToggle: (keep: boolean) => plan(day, { keep }),
          },
        }),
        now.plans,
      ),
    });
  },
};
export default days;
