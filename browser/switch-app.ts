// The app for switch-picture.spec.ts: switches of every kind, in a flat look and in one in which their knobs are things.
import { drawing, fill, screen, toggle } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { asLook, dress as dressFlat, type WholeLook } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import { play } from "@fitzzero/quickdraw-ui/web";

export type Look = "bones" | "flat" | "solid";
/** What the window has of it. */
export interface App {
  readonly wear: (look: Look) => void;
  readonly setPlain: (isPlain: boolean) => void;
}

const Page = drawing({
  Home: screen({
    Mute: toggle("Mute"),
    Dark: toggle("Dark"),
    Never: toggle("Never").disabled,
    Always: toggle("Always").on.disabled,
  }),
});
const start = asLook(withoutNames(inLight(bones)));
/** Each state has colors of its own, so that a test sees which one it is. */
const SWITCH = {
  pad: [6, 8],
  ...{ high: 44, line: 1, fill: 0xffffffff, edge: 0x5c6470ff },
  hover: { fill: 0xdfe8ffff, edge: 0x2155c4ff },
  press: { fill: 0xffd9a0ff, edge: 0xb8432fff },
  on: { fill: 0x0b6b4bff, edge: 0xf6fcf9ff, ink: 0x0b6b4bff },
  off: { fill: 0xeeeeeeff, edge: 0xb0b0b0ff, ink: 0x767676ff },
} as const;
const LOOK = {
  ...{ ...start, name: "Switches", behind: { fill: 0xf4f1eaff } },
  paper: { ...start.paper, shadow: 0x20242cff, depths: [0] },
  kinds: { ...start.kinds, toggle: SWITCH },
  boxes: {
    // All that a look can say about a box, it can say about a track.
    Dark: {
      shadow: { far: 2, soft: 4, strong: 0.4 },
      on: { fill: { from: 0x3b2a4dff, to: 0x7a3b69ff, goes: "right" }, edge: 0xffd9a0ff },
    },
  },
} as const satisfies WholeLook;
const THING = { thick: 3, hover: { rises: 1 }, press: { rises: -2 } } as const;
const LOOKS: Readonly<Record<Look, Skin>> = {
  bones: inLight(bones),
  flat: dressFlat(Page, LOOK),
  solid: dress(Page, {
    ...LOOK,
    kinds: {
      ...LOOK.kinds,
      toggle: {
        ...{ ...SWITCH, thick: THING.thick },
        hover: { ...SWITCH.hover, ...THING.hover },
        press: { ...SWITCH.press, ...THING.press },
      },
    },
  }),
};

const home: Screen<{ readonly mute: boolean; readonly dark: boolean }> = {
  start: () => ({ mute: false, dark: false }),
  show: ({ mute, dark }, set) =>
    fill(Page, "Home", {
      Mute: { on: mute, onToggle: (on) => set(() => ({ mute: on })) },
      Dark: { on: dark, onToggle: (on) => set(() => ({ dark: on })) },
    }),
};
const root = document.getElementById("app") as HTMLElement;
const playing = play(root, home, { skin: LOOKS.bones });
const app: App = {
  wear: (look) => playing.wear(LOOKS[look]),
  setPlain: (isPlain) => playing.setPlain(isPlain),
};
Object.assign(window, app);
