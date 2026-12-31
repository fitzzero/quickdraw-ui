import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import Drawing from "./drawing";
import { cellar } from "./looks";

const SERVES = ["Warm", "Cold"] as const;
const EXTRAS = ["Bread", "Herb"] as const;
interface State {
  readonly serve: (typeof SERVES)[number];
  readonly extras: readonly (typeof EXTRAS)[number][];
  readonly packed: boolean;
}
const about: Page<Shared, "/about", State> = {
  tab: "About us",
  about: { says: "Who cooks here.", isPrivate: true },
  skin: cellar,
  start: () => ({ serve: "Warm", extras: [], packed: false }),
  show: (now, set) =>
    fill(Drawing, "About us", {
      Bar: bar(now),
      Hungry: "We are hungry",
      Serve: {
        value: now.serve,
        options: SERVES,
        onChoose: (serve) => set(() => ({ serve })),
      },
      Extra: {
        value: now.extras,
        options: EXTRAS,
        onChoose: (extras) => set(() => ({ extras })),
      },
      Packed: {
        on: now.packed,
        onToggle: (packed) => set(() => ({ packed })),
      },
      Chosen: `${now.serve}:${now.extras.join("+") || "none"}:${now.packed ? "packed" : "here"}`,
    }),
};
export default about;
