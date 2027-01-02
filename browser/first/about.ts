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
  readonly color: string;
  /** What their own pictures are called. */
  readonly own: readonly string[];
}
const nameOf = ({ name }: File): string => name;
const about: Page<Shared, "/about", State> = {
  tab: "About us",
  about: { says: "Who cooks here.", isPrivate: true },
  skin: cellar,
  start: () => ({ serve: "Warm", extras: [], packed: false, color: "#ff8800", own: [] }),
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
      Own: { onFiles: (files) => set(({ own }) => ({ own: [...own, ...files.map(nameOf)] })) },
      Color: { value: now.color, onType: (color) => set(() => ({ color })) },
      Chosen: [
        ...[now.serve, now.extras.join("+") || "none", now.packed ? "packed" : "here"],
        ...now.own,
      ].join(":"),
    }),
};
export default about;
