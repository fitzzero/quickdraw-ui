// What was here once has another address by now, so this page leads there.
import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { app, bar, type Shared } from "./app";
import Drawing from "./drawing";

const old: Page<Shared> = {
  tab: "The old list",
  follow: () => {
    app.replace("/");
    return undefined;
  },
  show: (now) => fill(Drawing, "Not found", { Bar: bar(now), Hint: "" }),
};
export default old;
