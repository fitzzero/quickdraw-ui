// One page, three looks. The looks are files in garden/, and this page knows nothing about them but their names. In
// the address: `?look=office` begins with that one, also with one that isn't among the three. `?plain` leaves the
// page to the browser, `?count=1000` is for more chats, and `?text=1.5` for larger words.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { inDark, inLight, larger, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { chatsWith, type State } from "./screen";
import { forSwitch, switchTo } from "./switch";

const asked = new URLSearchParams(location.search);
const THREE = ["bones", "office", "quickdraw"];
const first = asked.get("look") ?? "bones";
const files = THREE.includes(first) ? THREE : [...THREE, first];

/** Every file in garden/ is a look, so whoever adds one tells nobody. */
const load = async (file: string): Promise<Skin> => {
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

const narrow = matchMedia("(max-width: 800px)");
/** The size of the window decides whether it's the page of a phone. */
const follow: NonNullable<Screen<State>["follow"]> = (set) => {
  const tell = (): void => set(() => ({ isNarrow: narrow.matches, isDrawer: false }));
  tell();
  narrow.addEventListener("change", tell);
  return () => narrow.removeEventListener("change", tell);
};

const night = matchMedia("(prefers-color-scheme: dark)");
const text = textNow();

async function start(root: HTMLElement, bar: HTMLElement): Promise<void> {
  const looks = (await Promise.all(files.map(load))).map((look) =>
    text > 1 ? larger(look, text) : look,
  );
  const names = looks.map(({ name }) => name);
  let at = files.indexOf(first);
  const skin = (): Skin => looks[at] as Skin;
  const switchSkin = (): Skin => forSwitch(night.matches ? inDark(skin()) : inLight(skin()));
  const options = {
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  };
  /** What stands around both pages has the color that they end with. */
  const paint = (): void => {
    const { ground } = switchSkin().paper;
    document.body.style.backgroundColor = `#${ground.toString(16).padStart(8, "0")}`;
  };
  const wear = (next: number): void => {
    if (!looks[next] || next === at) {
      return;
    }
    at = next;
    page.wear(skin());
    choice.wear(switchSkin());
    choice.show(switchTo({ names, at, wear }));
    paint();
    asked.set("look", files[at] ?? "");
    history.replaceState(null, "", `?${asked.toString()}${location.hash}`);
  };
  const page = play(root, chatsWith(Number(asked.get("count") ?? 24), follow), {
    ...options,
    skin: skin(),
  });
  const choice = play(bar, switchTo({ names, at, wear }), { ...options, skin: switchSkin() });
  paint();
  night.addEventListener("change", () => {
    choice.wear(switchSkin());
    paint();
  });
  document.addEventListener("keydown", ({ key, target, altKey, ctrlKey, metaKey }) => {
    if (!(target instanceof HTMLInputElement) && !altKey && !ctrlKey && !metaKey) {
      wear(Number(key) - 1);
    }
  });
}

const [root, home] = [document.getElementById("app"), document.getElementById("looks")];
if (root && home) {
  // One document has room for one page, and so has each shadow root.
  const bar = document.createElement("div");
  bar.style.height = `${72 * text}px`;
  home.attachShadow({ mode: "open" }).append(bar);
  void start(root, bar);
}
