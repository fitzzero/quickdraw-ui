import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import Drawing from "./drawing";
import { cellar } from "./looks";

const about: Page<Shared> = {
  tab: "About us",
  about: { says: "Who cooks here.", isPrivate: true },
  skin: cellar,
  show: (now) => fill(Drawing, "About us", { Bar: bar(now), Hungry: "We are hungry" }),
};
export default about;
