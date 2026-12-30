// This page wants to lead somebody elsewhere, but too early: nobody goes anywhere while a page says something about itself.
import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { app, bar, NIGHT, type Shared } from "./app";
import Drawing from "./drawing";

/** The address says in which place it does that. */
const leadIn = (here: string, where: string): void => {
  if (here === where) {
    app.replace("/week");
  }
};
const early: Page<Shared, "/early/[where]", { readonly isThere: boolean }> = {
  tab: ({ where }) => {
    leadIn("tab", where);
    return "An early one";
  },
  skin: ({ here }) => {
    leadIn("/early/skin", here.path);
    return NIGHT;
  },
  start: ({ where }) => {
    leadIn("start", where);
    return { isThere: true };
  },
  show: (now) => {
    leadIn("show", now.where);
    return fill(Drawing, "Not found", { Bar: bar(now), Hint: "" });
  },
};
export default early;
