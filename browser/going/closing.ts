// The same for a page that only stands in the place of this one, for as long as nobody is there.
import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import call from "./call";
import Drawing from "./drawing";

const closing: Page<Shared> = {
  tab: "Closing",
  show: (now) =>
    now.me === null ? call : fill(Drawing, "Not found", { Bar: bar(now), Hint: "We close" }),
};
export default closing;
