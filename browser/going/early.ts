// This page wants to lead somebody elsewhere, but in the wrong place: nobody goes anywhere while a page says what to show.
import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { app, bar, type Shared } from "./app";
import Drawing from "./drawing";

const early: Page<Shared> = {
  tab: "An early one",
  show: (now) => {
    app.replace("/week");
    return fill(Drawing, "Not found", { Bar: bar(now), Hint: "" });
  },
};
export default early;
