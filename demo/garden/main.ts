// One page, four looks. The looks are files in garden/, and this page knows nothing about them but their names. In
// the address: `?look=office` begins with that one, also with one that isn't among the four. `?plain` leaves the
// page to the browser, `?count=1000` is for more chats, and `?text=1.5` for larger words.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import type { Filled } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones as board, inDark, inLight, larger, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import YourChats from "../../drawings/your-chats";
import { contrastsIn, hideWords, showWords, type Words } from "./contrast";
import { findRoom, type Names, namesOn } from "./room";
import { chatsWith, startWith, type State } from "./screen";
import { forSwitch, switchTo } from "./switch";

/** For the checks of a look and for the browser tests, so that they needn't load all of this for each picture. */
export interface Hatch {
  /** Lets the browser draw the page, or the engine again. */
  readonly setPlain: (isPlain: boolean) => void;
  /** Another look, by the name of its file, with words that are so much larger. */
  readonly dress: (file: string, larger: number) => Promise<void>;
  /** Whether the look that is on has colors of its own for the night. */
  readonly hasNight: () => boolean;
  /** The page as somebody finds it after they did something. */
  readonly put: (state: Partial<State>) => void;
  /** The name of each box, by the class of its element. */
  readonly names: () => Names;
  readonly findRoom: () => ReturnType<typeof findRoom>;
  readonly hideWords: (asks: readonly string[]) => readonly Words[];
  readonly showWords: () => void;
  readonly contrastsIn: typeof contrastsIn;
}

const asked = new URLSearchParams(location.search);
const FOUR = ["bones", "office", "quickdraw", "night"];
const COUNT = Number(asked.get("count") ?? 24);
const first = asked.get("look") ?? "bones";
const files = FOUR.includes(first) ? FOUR : [...FOUR, first];

/** Every file in garden/ is a look, so whoever adds one tells nobody. The board's own ink is one, too. */
const load = async (file: string): Promise<Skin> => {
  if (file === "board") {
    return board;
  }
  const { default: look } = (await import(`../../garden/${file}.ts`)) as { default: Skin };
  return look;
};

/** What somebody has set as the size of words in their browser, or on their iPhone. */
function textNow(): number {
  const probe = document.createElement("i");
  probe.style.font = "-apple-system-body";
  document.body.append(probe);
  const apple =
    probe.style.font === "" ? 1 : Number.parseFloat(getComputedStyle(probe).fontSize) / 17;
  probe.remove();
  const browser = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
  return Number(asked.get("text") ?? Math.max(1, apple, browser));
}

type Place = readonly [x: number, y: number];
/** With a key, it's the middle of the button that has the focus. */
function placeOf({ detail, clientX, clientY, target }: MouseEvent): Place {
  if (detail > 0 || !(target instanceof Element)) {
    return [clientX, clientY];
  }
  const { x, y, width, height } = target.getBoundingClientRect();
  return [x + width / 2, y + height / 2];
}

const hex = (color: number): string => `#${color.toString(16).padStart(8, "0")}`;

const narrow = matchMedia("(max-width: 800px)");
/** The size of the window decides whether it's the page of a phone. */
let put: Hatch["put"] = () => undefined;
const follow: NonNullable<Screen<State>["follow"]> = (set) => {
  const fresh = startWith(COUNT);
  put = (state) => set(({ isNarrow }) => ({ ...fresh, isNarrow, ...state }));
  const tell = (): void => set(() => ({ isNarrow: narrow.matches, isDrawer: false }));
  tell();
  narrow.addEventListener("change", tell);
  return () => narrow.removeEventListener("change", tell);
};

const night = matchMedia("(prefers-color-scheme: dark)");
const text = textNow();

async function start(root: HTMLElement, bar: HTMLElement): Promise<void> {
  const looks = (await Promise.all(files.map(load))).map((look) => larger(look, text));
  const choices = looks.map(({ name }) => name);
  let on = looks[files.indexOf(first)] as Skin;
  const switchSkin = (): Skin => forSwitch(night.matches ? inDark(on) : inLight(on));
  /** Where somebody has pressed the switch. The new look comes from there. */
  let pressed: Place | undefined;
  bar.addEventListener("click", (event) => (pressed = placeOf(event)), true);
  const switchNow = (): Filled =>
    switchTo({
      ...{ names: choices, at: choices.indexOf(on.name) },
      wear: (at) => pick(at, pressed),
    });
  /** What stands around both pages has the color that they end with. */
  const paint = (): void => {
    const { ground, shade } = switchSkin().paper;
    document.body.style.backgroundColor = hex(ground);
    document.body.style.setProperty("--shade", hex(shade));
  };
  const dress = (look: Skin, from?: Place): void => {
    on = look;
    page.wear(on, { from });
    choice.wear(switchSkin(), { from });
    choice.show(switchNow());
    paint();
  };
  const pick = (at: number, from?: Place): void => {
    const next = looks[at];
    if (next && next !== on) {
      dress(next, from);
      asked.set("look", files[at] ?? "");
      history.replaceState(null, "", `?${asked.toString()}${location.hash}`);
    }
  };

  const options = {
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  };
  const page = play(root, chatsWith(COUNT, follow), { ...options, skin: on });
  const choice = play(bar, switchNow(), { ...options, skin: switchSkin() });
  paint();
  night.addEventListener("change", () => {
    choice.wear(switchSkin());
    paint();
  });
  document.addEventListener("keydown", ({ key, target, altKey, ctrlKey, metaKey }) => {
    const isTyping = target instanceof Element && target.matches("input,textarea");
    if (!isTyping && !altKey && !ctrlKey && !metaKey) {
      pick(Number(key) - 1);
    }
  });
  const names = (): Names =>
    namesOn(YourChats, narrow.matches ? "Your chats phone" : "Your chats", on);
  const hatch: Hatch = {
    setPlain: (isPlain) => [page, choice].forEach((one) => one.setPlain(isPlain)),
    dress: async (file, by) => {
      const look = larger(await load(file), by);
      if (!choices.includes(look.name)) {
        // One that isn't among the four has the fifth place on the switch.
        choices[FOUR.length] = look.name;
      }
      dress(look);
    },
    hasNight: () => on.dark !== undefined,
    put: (state) => put(state),
    names,
    findRoom: () => findRoom(root, names()),
    hideWords: (asks) => hideWords(root, asks),
    ...{ showWords, contrastsIn },
  };
  Object.assign(window, hatch);
}

const [root, home] = [document.getElementById("app"), document.getElementById("looks")];
if (root && home) {
  // One document has room for one page, and so has each shadow root.
  const bar = document.createElement("div");
  bar.style.height = `${72 * text}px`;
  home.attachShadow({ mode: "open" }).append(bar);
  void start(root, bar);
}
