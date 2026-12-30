// Runs the app of going/app.ts, and says to the window what a test can do with it.
import type { Playing } from "@fitzzero/quickdraw-ui/web";
import { app, NIGHT } from "./going/app";

/** What the window has of it. */
export interface Shown {
  readonly app: typeof app;
  readonly NIGHT: typeof NIGHT;
  /** Where its pages stand. Nobody else gets into a closed shadow root. */
  readonly root: HTMLElement;
  /** What `play` has given back. */
  readonly playing: Pick<Playing, "wear" | "close">;
  /** A test says so before all of this begins. */
  readonly home?: ShadowRootMode;
}
const { home } = window as unknown as Shown;
let root = document.getElementById("app") as HTMLElement;
if (home) {
  const inside = document.createElement("div");
  inside.style.height = "100%";
  root.replaceChildren();
  root.attachShadow({ mode: home }).append(inside);
  root = inside;
}
Object.assign(window, { app, NIGHT, root });
Object.assign(window, { playing: await app.play(root) });
