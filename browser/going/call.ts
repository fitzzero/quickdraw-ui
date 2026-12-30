// Whoever leaves this page is led to their week, because that's where a call stands once it's over.
import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { app, bar, type Shared } from "./app";
import Drawing from "./drawing";

const call: Page<Shared> = {
  tab: "A call",
  follow: () => () => app.go("/week"),
  show: (now) => fill(Drawing, "Not found", { Bar: bar(now), Hint: "It rings" }),
};
export default call;
