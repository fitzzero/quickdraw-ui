// The app for the tests of going.ts. Each of its pages has a file of its own, as docs/pages.md says, and that one comes when
// somebody goes there.
import type { Fill } from "@fitzzero/quickdraw-ui/draw";
import { bones, inDark, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Now, pages } from "@fitzzero/quickdraw-ui/web/pages";
import type Drawing from "./drawing";

/** What all pages share. */
export interface Shared {
  /** Null is nobody. */
  readonly me: string | null;
  readonly isNight: boolean;
  /** Who is here stands in the bar, and somebody has opened that. */
  readonly isOpen: boolean;
}
const [day, night] = [inLight, inDark].map((only) => withoutNames(only(bones))) as [Skin, Skin];

export const app = pages(
  {
    "/?find": () => import("./all"),
    "/dish/[id]?picture": () => import("./dish"),
    "/week?at": () => import("./week"),
    "/broken": () => import("./broken"),
    "/wrong": () => import("./wrong"),
    "/early/[where]": () => import("./early"),
    "/old": () => import("./old"),
    "/call": () => import("./call"),
    "/closing": () => import("./closing"),
    "/over": () => import("./over"),
  },
  {
    nowhere: () => import("./nowhere"),
    skin: ({ isNight }: Shared) => (isNight ? night : day),
    widths: [700],
    start: (): Shared => ({ me: "Ada", isNight: false, isOpen: false }),
    follow: () => {
      // As for whoever isn't signed in, and before any page is there. A test says so.
      if (sessionStorage.getItem("sent away")) {
        app.replace("/week");
      }
      return undefined;
    },
  },
);
export const NIGHT = night;

export const bar = ({ me, isOpen, here }: Now<Shared>): Fill<typeof Drawing, "Bar"> => ({
  Dishes: { to: app.to("/"), on: here.path === "/" },
  Week: { to: app.to("/week"), on: here.path === "/week" },
  First: app.to("/dish/[id]", { id: 1 }),
  Broken: app.to("/broken"),
  Wrong: app.to("/wrong"),
  Old: app.to("/old"),
  Kitchen: "/kitchen",
  Elsewhere: "http://elsewhere.test/",
  Hash: "#further",
  Own: here.path,
  Guests: () => app.set((now) => ({ isOpen: !now.isOpen })),
  Waits: here.goingTo ? `Going to ${here.goingTo}` : "",
  All: isOpen ? "open" : null,
  Who: me ?? "nobody",
});
