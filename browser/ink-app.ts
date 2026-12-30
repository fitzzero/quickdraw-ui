// The app for ink-picture.spec.ts: words in buttons, links and rows that are on, off, or held down.
import {
  button,
  column,
  drawing,
  fill,
  link,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

export type Look = "day" | "night" | "dressed" | "mixed";
/** What the window has of it. */
export interface App {
  readonly wear: (look: Look) => void;
  readonly setPlain: (isPlain: boolean) => void;
}

const Page = drawing({
  Home: screen({
    Plain: button.row({ Ada: text("Ada") }),
    Chosen: button.row.on({ Ben: title("Ben"), Row: row({ Deep: text("Deep") }) }),
    Gone: button.row.disabled({ Cleo: text("Cleo"), Own: text("Own") }),
    Way: link.row.on({ Where: text("Where") }),
    Holder: button.row.on({ Card: column({ Inner: text("Inner") }) }),
    Person: row.many({ Name: text }),
  }),
});
const own = { "Home.Gone.Own": { ink: 0xb8432fff } } as const;
const plain = withoutNames(bones);
const start = asLook(inLight(plain));
const LOOKS: Readonly<Record<Look, Skin>> = {
  day: { ...inLight(plain), boxes: own },
  night: { ...inDark(plain), boxes: own },
  dressed: dress(Page, {
    ...{ ...start, name: "Inks", behind: { fill: 0xf4f1eaff } },
    kinds: {
      ...start.kinds,
      text: { fill: 0, ink: 0x5c6470ff },
      button: {
        ...{ pad: [6, 12], high: 44, line: 1, fill: 0xffffffff, edge: 0x5c6470ff, ink: 0x2155c4ff },
        on: { fill: 0x0b6b4bff, ink: 0xf6fcf9ff },
        off: { fill: 0xeeeeeeff, ink: 0x767676ff },
      },
    },
    many: { fill: 0xffffffff, on: { fill: 0x3b2a4dff, ink: 0xffd9a0ff } },
    boxes: own,
  }),
  // Flat colors, and a button whose ink is another one than that of the page.
  mixed: {
    ...{ ...inLight(plain), boxes: own },
    kinds: {
      ...inLight(plain).kinds,
      button: {
        ...inLight(plain).kinds.button,
        ink: 0xffffffff,
        fill: 0x2155c4ff,
        pressed: 0x0b2a6bff,
      },
    },
  },
};

const nothing = (): void => undefined;
const home: Screen<{ readonly chosen: number }> = {
  start: () => ({ chosen: 1 }),
  show: ({ chosen }, set) =>
    fill(Page, "Home", {
      Plain: { says: "Plain", onPress: nothing },
      Chosen: { says: "Chosen", onPress: nothing },
      Gone: "Gone",
      Way: { says: "Way", to: "/way" },
      Holder: { says: "Holder", onPress: nothing },
      Person: {
        items: [0, 1],
        row: (id: number) => ({
          Name: `Person ${id}`,
          on: id === chosen,
          onPress: () => set(() => ({ chosen: id })),
        }),
        shared: undefined,
      },
    }),
};
const root = document.getElementById("app") as HTMLElement;
const playing = play(root, home, { skin: LOOKS.day });
const app: App = {
  wear: (look) => playing.wear(LOOKS[look]),
  setPlain: (isPlain) => playing.setPlain(isPlain),
};
Object.assign(window, app);
