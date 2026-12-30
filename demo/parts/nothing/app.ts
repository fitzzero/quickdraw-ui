import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  /** Why somebody doesn't see what they came for. */
  readonly why: "not found" | "signed out" | "not allowed";
}

const nothingOf = ({ why }: State, set: Setter<State>): Fill<typeof Drawing, "Nothing"> => ({
  Main: why,
  Home: "#home",
  In: () => set(() => ({ why: "not allowed" })),
  Whom: "Ask Ada to let you in.",
  Ask: () => location.assign("#"),
});

export const app: Screen<State> = {
  start: () => ({ why: "not found" }),
  // In your app, the address and the server say why. Here, "Home" wants to know who one is.
  follow: (set) => {
    const tell = (): void =>
      set(() => ({ why: location.hash === "#home" ? "signed out" : "not found" }));
    tell();
    addEventListener("hashchange", tell);
    return () => removeEventListener("hashchange", tell);
  },
  show: (now, set) => fill(Drawing, "Nothing", nothingOf(now, set)),
};
