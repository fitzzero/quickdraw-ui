import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import Drawing from "./drawing";

const nowhere: Page<Shared> = {
  tab: "Not found",
  show: (now) => fill(Drawing, "Not found", { Bar: bar(now), Hint: "" }),
};
export default nowhere;
