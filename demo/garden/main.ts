// One page, three looks. The looks are files in garden/, and this page knows nothing about them but their names. In
// the address: `?look=office` begins with that one, also with one that isn't among the three. `?plain` leaves the
// page to the browser, `?count=1000` is for more chats, and `?text=1.5` for larger words.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { inDark, inLight, larger, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { chatsWith, type State } from "./screen";

const asked = new URLSearchParams(location.search);
const NAMES = ["bones", "office", "quickdraw"];
const first = asked.get("look") ?? "bones";
const names = NAMES.includes(first) ? NAMES : [...NAMES, first];

/** Every file in garden/ is a look, so whoever adds one tells nobody. */
const load = async (name: string): Promise<Skin> => {
  const { default: look } = (await import(`../../garden/${name}.ts`)) as { default: Skin };
  return look;
};

/** What somebody has set as the size of words in their browser, or on their iPhone. */
function textNow(): number {
  const probe = document.createElement("i");
  probe.style.font = "-apple-system-body";
  document.body.append(probe);
  const apple = probe.style.font === "" ? 1 : Number.parseFloat(getComputedStyle(probe).fontSize) / 17;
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
  const looks = await Promise.all(names.map(load));
  const skins = looks.map((look) => (text > 1 ? larger(look, text) : look));
  let at = names.indexOf(first);
  const playing = play(root, chatsWith(Number(asked.get("count") ?? 24), follow), {
    skin: skins[at] as Skin,
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
  const buttons = skins.map(({ name }, k) => {
    const [button, key] = [document.createElement("button"), document.createElement("small")];
    key.textContent = String(k + 1);
    key.ariaHidden = "true";
    button.append(name, key);
    button.addEventListener("click", () => wear(k));
    return button;
  });
  bar.append(...buttons);
  /** The bar belongs to the lab. It only takes a few colors from the look. */
  const paint = (): void => {
    const skin = skins[at] as Skin;
    const { paper, kinds } = night.matches ? inDark(skin) : inLight(skin);
    const colors = {
      ...{ ground: paper.ground, ink: paper.ink, ring: paper.ring },
      edge: kinds.field?.edge,
    };
    for (const [name, color = 0] of Object.entries(colors)) {
      document.body.style.setProperty(`--${name}`, `#${color.toString(16).padStart(8, "0")}`);
    }
    buttons.forEach((button, k) => button.setAttribute("aria-pressed", String(k === at)));
  };
  const wear = (k: number): void => {
    const skin = skins[k];
    if (!skin || k === at) {
      return;
    }
    at = k;
    playing.wear(skin);
    paint();
    asked.set("look", names[k] ?? "");
    history.replaceState(null, "", `?${asked.toString()}${location.hash}`);
  };
  paint();
  night.addEventListener("change", paint);
  document.addEventListener("keydown", ({ key, target, altKey, ctrlKey, metaKey }) => {
    if (!(target instanceof HTMLInputElement) && !altKey && !ctrlKey && !metaKey) {
      wear(Number(key) - 1);
    }
  });
}
const [root, bar] = [document.getElementById("app"), document.getElementById("looks")];
if (root && bar) {
  void start(root, bar);
}
