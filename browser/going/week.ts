import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import Drawing from "./drawing";

const signedOut: Page<Shared> = {
  tab: "Sign in",
  show: (now) => fill(Drawing, "Signed out", { Bar: bar(now) }),
};
interface State {
  readonly note: string;
  readonly isMore: boolean;
}
const week: Page<Shared, "/week?at", State> = {
  // Whoever isn't there has no name either. Nobody asks for this then, because another page stands here.
  tab: ({ me }) => `The week of ${(me as string).toUpperCase()}`,
  start: () => ({ note: "", isMore: false }),
  show: (now, set, step) => {
    if (now.me === null) {
      return signedOut;
    }
    const number = Number(now.at ?? 1);
    const go = (to: number) => () => step(() => ({ at: `${to}` }));
    const own = {
      Bar: bar(now),
      Weeks: { Before: number > 1 ? go(number - 1) : null, After: go(number + 1) },
      Meals: {
        Called: `Week ${number}`,
        Note: { value: now.note, onType: (note: string) => set(() => ({ note })) },
        More: () => set(({ isMore }) => ({ isMore: !isMore })),
        Rest: now.isMore ? ("open" as const) : null,
      },
    };
    return now.here.wide ? fill(Drawing, "Our week", own) : fill(Drawing, "Our week phone", own);
  },
};
export default week;
