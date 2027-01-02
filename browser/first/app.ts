// The app for first-picture.spec.ts and first-hands.spec.ts. `quickdraw-ui build` writes its pages into their HTML, and a test lets their
// script wait. In its drawing, each row has room for twice as large letters on a phone: a page only goes on in a new line once it runs.
import type { Fill } from "@fitzzero/quickdraw-ui/draw";
import { type Now, pages } from "@fitzzero/quickdraw-ui/web/pages";
import type Drawing from "./drawing";
import { cellar, kitchen } from "./looks";

/** What all pages share. */
export interface Shared {
  readonly isInCellar: boolean;
}
/** A build knows nothing of what stands in there. */
const isThere = typeof document !== "undefined";

export const app = pages(
  {
    "/?find": () => import("./all"),
    "/dish/[id]": () => import("./dish"),
    "/days": () => import("./days"),
    "/cook/[name]": () => import("./cook"),
    "/about": () => import("./about"),
    "/taste": () => import("./taste"),
  },
  {
    nowhere: () => import("./nowhere"),
    skin: ({ isInCellar }: Shared) => (isInCellar ? cellar : kitchen),
    widths: [900],
    start: (): Shared => ({ isInCellar: isThere && localStorage.getItem("look") === "cellar" }),
  },
);

export const bar = ({ here }: Now<Shared>): Fill<typeof Drawing, "Bar"> => ({
  Dishes: { to: app.to("/"), on: here.path === "/" },
  About: { to: app.to("/about"), on: here.path === "/about" },
  Days: { to: app.to("/days"), on: here.path === "/days" },
});
