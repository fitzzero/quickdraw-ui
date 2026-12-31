import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import Drawing from "./drawing";

const isThere = typeof document !== "undefined";
const COOKS: Readonly<Record<string, readonly string[]>> = { ada: ["Ada", "Monday"] };

/** Nobody is called "[name]". In a browser, this page counts on that, and only a build gets an answer for it. */
const cook: Page<Shared, "/cook/[name]"> = {
  tab: "A cook",
  show: (now) => {
    const [name, day] = isThere ? (COOKS[now.name] as readonly string[]) : ["Somebody", "some day"];
    return fill(Drawing, "About us", { Bar: bar(now), Hungry: `${name} cooks on ${day}` });
  },
};
export default cook;
