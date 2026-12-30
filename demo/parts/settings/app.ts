import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly hasSounds: boolean;
  readonly isQuiet: boolean;
  /** On so many other devices somebody is signed in. */
  readonly others: number;
}

function settingsOf(
  { hasSounds, isQuiet, others }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Settings"> {
  const isAlone = others === 0;
  return {
    Sounds: { on: hasSounds, onToggle: (on) => set(() => ({ hasSounds: on })) },
    Night: { on: isQuiet, onToggle: (on) => set(() => ({ isQuiet: on })) },
    Address: "ada@example.com",
    "My devices": isAlone
      ? "Signed in here only"
      : `Signed in on ${others} other ${others === 1 ? "device" : "devices"}`,
    Last: isAlone ? "Right now" : "The last one an hour ago",
    Out: isAlone ? null : () => set(() => ({ others: 0 })),
    // Before anything goes for good, ask: see "A question".
    Delete: () => undefined,
  };
}

export const app: Screen<State> = {
  start: () => ({ hasSounds: true, isQuiet: false, others: 2 }),
  show: (now, set) => fill(Drawing, "Settings", settingsOf(now, set)),
};
