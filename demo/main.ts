// The lab: every drawing of this repository as a page, in the look of the bones. The one in the middle
// is drawn by the engine or by the browser, as somebody likes, and all others by the browser. Where
// there is code, the page works. Everywhere else, a press follows the arrow of the drawing.
import {
  inDark,
  type Ink,
  inked,
  inLight,
  type Skin,
  withoutNames,
} from "@fitzzero/quickdraw-ui/skin";
import { type Choice, choices, type Picked, sample } from "@fitzzero/quickdraw-ui/twin";
import { look } from "./chats/look";
import { dress, inkDots, keepInk, keptInk } from "./inks";
import { type Step, stepsOf } from "./lab/arrows";
import { CODE, type Code } from "./lab/code";
import { DRAWINGS } from "./lab/drawings";
import { later } from "./lab/later";
import { type LabPage, pagesOf } from "./lab/pages";
import { View } from "./lab/view";

/** A page in the lab: once large, and once small in the strip of all pages. */
interface Shown {
  readonly page: LabPage;
  readonly steps: ReadonlyMap<string, Step>;
  readonly large: View;
  readonly small: View;
  readonly slide: HTMLElement;
  readonly item: HTMLElement;
  /** Without it, or while somebody would rather see an example, the page only shows what could be there. */
  readonly code: Code | undefined;
  isExample: boolean;
  picked: Picked;
}

function find(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`index.html has no #${id}`);
  }
  return element;
}
const [stage, strip] = [find("stage"), find("strip")];
const narrow = matchMedia("(max-width: 700px)");
const night = matchMedia("(prefers-color-scheme: dark)");
const root = document.documentElement;

let shown: readonly Shown[] = [];
let at = 0;
/** Undefined means: as the device says. */
let isDark: boolean | undefined;
let hasNames = true;
/** Whether the engine draws the page in the middle. */
let isEngine = true;

const isDarkNow = (): boolean => isDark ?? night.matches;
/** All the ways in which the bones can look in this ink. The first one follows the device. */
function waysOf(chosen: Ink): readonly (readonly Skin[])[] {
  const skin = inked(chosen, look);
  return [skin, withoutNames(skin)].map((one) => [one, inLight(one), inDark(one)]);
}
let skins = waysOf(keptInk());
const skinNow = (): Skin =>
  skins[hasNames ? 0 : 1]?.[isDark === undefined ? 0 : isDark ? 2 : 1] ?? look;

/** The code of a page, if that's what it shows right now. */
const codeOf = ({ code, isExample }: Shown): Code | undefined => (isExample ? undefined : code);
function draw(one: Shown): void {
  const { page, picked, steps, large, small } = one;
  const { drawing, screen } = page;
  const code = codeOf(one);
  const filled = code?.page() ?? { drawing, screen, values: sample(drawing, screen, picked) };
  large.show(code ?? filled, skinNow());
  small.show(filled, skinNow());
  if (!code) {
    large.mark(steps.keys());
  }
}
/** Does something that changes what one sees, and lets the browser blend the two pictures. */
function change(then: () => void): void {
  if ("startViewTransition" in document) {
    document.startViewTransition(then);
  } else {
    then();
  }
}

// --- the pages

function makePage(page: LabPage): Shown {
  const [large, small] = [new View(), new View()];
  const slide = document.createElement("section");
  slide.className = "slide";
  slide.setAttribute("aria-label", page.name);
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = "Tap to come closer";
  slide.append(large.frame, hint);
  const item = document.createElement("button");
  const [name, about] = [document.createElement("span"), document.createElement("small")];
  name.textContent = page.name;
  about.textContent = page.from === page.name ? "" : page.from;
  // The small page is only a picture: nothing in it can be reached, and its words name nothing.
  small.frame.inert = true;
  item.setAttribute("aria-label", [name.textContent, about.textContent].filter(Boolean).join(", "));
  item.append(small.frame, name, about);
  const steps = stepsOf(page.drawing, page.screen);
  const code = CODE[page.key];
  const one: Shown = { page, steps, large, small, slide, item, code, isExample: !code, picked: {} };
  large.onPress((through, event) => press(one, through, event));
  item.addEventListener("click", () => goTo(shown.indexOf(one)));
  return one;
}
/** Makes all pages. A back end gets another shape on a phone, so this runs again when that changes. */
function start(): void {
  const key = decodeURIComponent(location.hash.slice(1)) || shown[at]?.page.key;
  const pages = Object.entries(DRAWINGS).flatMap(([file, drawing]) =>
    pagesOf(file, drawing, narrow.matches),
  );
  shown = pages.map(makePage);
  stage.replaceChildren(...shown.map(({ slide }) => slide));
  strip.replaceChildren(
    ...shown.map(({ item }) => item),
    linkTo("board/index.html", "A board to draw on"),
    linkTo("same/index.html", "Browser and engine, compared"),
  );
  showLook();
  fit();
  at = Math.max(
    0,
    shown.findIndex(({ page }) => page.key === key),
  );
  goTo(at, "instant");
  arrive();
  rest();
}
function linkTo(page: string, says: string): HTMLElement {
  const link = document.createElement("a");
  link.href = page;
  link.textContent = says;
  return link;
}

/** Below this, a drawing is one of a phone. */
const PHONE = 500;
const SMALL = 68;
function fit(): void {
  const { clientWidth: wide, clientHeight: high } = stage;
  const edge = narrow.matches ? 8 : 28;
  for (const { page, slide, large, small } of shown) {
    const isReal = narrow.matches && page.wide <= PHONE;
    const isNear = slide.classList.contains("near");
    const whole = Math.min(1, (wide - 2 * edge) / page.wide, (high - 2 * edge) / page.high);
    const scale = isNear ? Math.max(0.6, high / page.high) : whole;
    slide.classList.toggle("real", isReal);
    slide.classList.toggle("phone", page.wide <= PHONE);
    slide.classList.toggle("far", narrow.matches && !isReal && !isNear);
    if (isReal) {
      large.size(wide, high, 1);
    } else {
      large.size(page.wide, page.high, scale);
    }
    small.size(page.wide, page.high, SMALL / page.high);
  }
}

// --- from one page to another

/** Where the pages are on their way to, until they rest. So two quick presses flip two pages. */
let heading: number | undefined;
/** Where they are right now. 1.5 is halfway between the second page and the third. */
const place = (): number => stage.scrollLeft / stage.clientWidth;
const restsAt = (page: number): boolean => Math.abs(place() - page) < 0.01;
function goTo(to: number, behavior?: ScrollBehavior): void {
  const slide = shown[to]?.slide;
  if (!slide) {
    return;
  }
  heading = restsAt(to) ? undefined : to;
  // Over many pages at once, scrolling would only be a blur.
  const isAtOnce = Math.abs(to - at) > 2 || matchMedia("(prefers-reduced-motion: reduce)").matches;
  slide.scrollIntoView({
    behavior: behavior ?? (isAtOnce ? "instant" : "smooth"),
    inline: "center",
    block: "nearest",
  });
}
/** The pages stand still. Only now the engine takes over, so a flip never waits for it. */
function rest(): void {
  for (const [k, { large }] of shown.entries()) {
    if (k === at) {
      large.start(isEngine);
    } else {
      large.stop();
    }
  }
}
let resting = 0;
stage.addEventListener("scroll", () => {
  clearTimeout(resting);
  resting = window.setTimeout(rest, 120);
  const now = Math.round(place());
  if (heading !== undefined && restsAt(heading)) {
    heading = undefined;
  }
  if (now !== at && shown[now]) {
    at = now;
    arrive();
  }
});
const letGo = (): void => {
  heading = undefined;
};
stage.addEventListener("pointerdown", letGo);
stage.addEventListener("wheel", letGo, { passive: true });
/** Says everywhere which page this is. */
function arrive(): void {
  const one = shown[at];
  if (!one) {
    return;
  }
  const { page, item } = one;
  find("name").textContent = page.name;
  const about = [`${page.wide} × ${page.high}`, `${at + 1} of ${shown.length}`];
  find("about").textContent = [...(page.from === page.name ? [] : [page.from]), ...about].join(
    " · ",
  );
  history.replaceState(null, "", `#${encodeURIComponent(page.key)}`);
  for (const other of shown) {
    other.slide.inert = other !== one;
    other.item.setAttribute("aria-current", String(other === one));
  }
  item.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  showChoices(one);
}

// --- what there is to pick

function showChoices(one: Shown): void {
  const { page, code, isExample } = one;
  // Code decides by itself what is there.
  const every = isExample ? choices(page.drawing, page.screen) : [];
  const onTop = every.filter(({ states }) => !states);
  // What isn't on top right now has no state either.
  const hidden = onTop.filter(({ key }) => !(key in one.picked)).map(({ key }) => `${key}/`);
  const all = every.filter(({ key }) => !hidden.some((before) => key.startsWith(before)));
  const groups = [
    group("Drawn by", [
      pickButton("engine", isEngine, () => drawnBy(true)),
      pickButton("browser", !isEngine, () => drawnBy(false)),
    ]),
    ...(code
      ? [
          group("Filled by", [
            pickButton("code", !isExample, () => fillBy(one, false)),
            pickButton("example", isExample, () => fillBy(one, true)),
          ]),
        ]
      : []),
    ...all.filter(({ states }) => states).map((choice) => stateGroup(one, choice)),
    ...(onTop.length > 0
      ? [
          group(
            "On top",
            onTop.map((choice) => topButton(one, choice)),
          ),
        ]
      : []),
  ];
  find("choices").replaceChildren(...groups);
  const arrows = page.arrows > 0 ? [`${page.arrows} arrows between the parts`] : [];
  const missing = [...later(page.drawing, page.screen), ...arrows];
  find("later").textContent = missing.length > 0 ? `Not shown yet. ${missing.join(". ")}.` : "";
}
/** Flips between the two. Nothing on the page moves then. */
function drawnBy(engine: boolean): void {
  isEngine = engine;
  rest();
  const one = shown[at];
  if (one) {
    showChoices(one);
  }
}
function fillBy(one: Shown, isExample: boolean): void {
  one.isExample = isExample;
  change(() => {
    draw(one);
    showChoices(one);
  });
}
function group(name: string, buttons: readonly HTMLElement[]): HTMLElement {
  const [all, label] = [document.createElement("div"), document.createElement("b")];
  all.setAttribute("role", "group");
  all.setAttribute("aria-label", name);
  label.textContent = name;
  all.append(label, ...buttons);
  return all;
}
function pickButton(name: string, isOn: boolean, then: () => void): HTMLElement {
  const [button, inside] = [document.createElement("button"), document.createElement("span")];
  button.className = "switch";
  button.setAttribute("aria-pressed", String(isOn));
  inside.textContent = name;
  button.append(inside);
  button.addEventListener("click", then);
  return button;
}
function stateGroup(one: Shown, { key, name, states = [], isAlwaysInOne }: Choice): HTMLElement {
  const picked = one.picked[key];
  const now = Array.isArray(picked) ? picked : isAlwaysInOne ? states.slice(0, 1) : [];
  const buttons = states.map((state) => {
    const isOn = now.includes(state);
    const others = isAlwaysInOne ? [] : now.filter((other) => other !== state);
    const next = isOn && !isAlwaysInOne ? others : [...others, state];
    return pickButton(state, isOn, () => pick(one, { ...one.picked, [key]: next }));
  });
  return group(name, buttons);
}
const topButton = (one: Shown, { key, name }: Choice): HTMLElement =>
  pickButton(name, key in one.picked, () =>
    pick(one, turned(one.picked, key, !(key in one.picked))),
  );
function turned(picked: Picked, key: string, isOn: boolean): Picked {
  const { [key]: _before, ...others } = picked;
  return isOn ? { ...others, [key]: true } : others;
}
function pick(one: Shown, picked: Picked): void {
  one.picked = picked;
  change(() => {
    draw(one);
    showChoices(one);
  });
}

// --- hands

function press(one: Shown, through: readonly Element[], event: MouseEvent): void {
  const steps = through.flatMap(({ classList }) =>
    [...classList].map((name) => one.steps.get(name)),
  );
  const step = codeOf(one) ? undefined : steps.find((found) => found !== undefined);
  if (step?.does === "go") {
    goTo(
      shown.findIndex(
        ({ page }) => page.drawing === one.page.drawing && page.screen === step.screen,
      ),
    );
  } else if (step) {
    pick(one, turned(one.picked, step.key, step.does === "show"));
  } else if (through[0]?.tagName === "DIALOG") {
    closeTop(one);
  } else {
    comeCloser(one, event);
  }
}
/** Takes away what was put on top last. Says whether there was something. */
function closeTop(one: Shown): boolean {
  const last = Object.keys(one.picked)
    .filter((key) => one.picked[key] === true)
    .at(-1);
  if (last !== undefined) {
    pick(one, turned(one.picked, last, false));
  }
  return last !== undefined;
}
/** On a phone, a page of a desk is small. A tap brings that place closer, and the next one goes back. */
function comeCloser({ page, slide, large }: Shown, { clientX }: MouseEvent): void {
  if (!narrow.matches || page.wide <= PHONE) {
    return;
  }
  const { left, width } = large.frame.getBoundingClientRect();
  const across = (clientX - left) / width;
  change(() => {
    const isNear = slide.classList.toggle("near");
    fit();
    slide.scrollLeft = isNear ? across * large.frame.offsetWidth - slide.clientWidth / 2 : 0;
  });
}
document.addEventListener("keydown", (event) => {
  const [target] = event.composedPath();
  const one = shown[at];
  const isArrow = event.key === "ArrowRight" || event.key === "ArrowLeft";
  if (!one || event.defaultPrevented) {
    return;
  }
  const isTyping = target instanceof Element && target.matches("input,textarea");
  if (isArrow && !isTyping) {
    event.preventDefault();
    // Held down, it flips one page after the other.
    const from = heading ?? at;
    if (!event.repeat || from === at) {
      goTo(from + (event.key === "ArrowRight" ? 1 : -1));
    }
  } else if (event.key === "Escape" && !closeTop(one)) {
    showAlone(false);
  }
});

// --- the switches

function showLook(): void {
  root.style.colorScheme = isDark === undefined ? "" : isDark ? "dark" : "light";
  find("dark").setAttribute("aria-pressed", String(isDarkNow()));
  find("names").setAttribute("aria-pressed", String(hasNames));
  for (const one of shown) {
    draw(one);
  }
}
find("dark").addEventListener("click", () => {
  isDark = !isDarkNow();
  change(showLook);
});
find("names").addEventListener("click", () => {
  hasNames = !hasNames;
  change(showLook);
});
night.addEventListener("change", showLook);
dress(keptInk());
inkDots(keptInk(), (chosen) => {
  keepInk(chosen);
  skins = waysOf(chosen);
  change(() => {
    dress(chosen);
    showLook();
  });
});
function showAlone(isAlone: boolean): void {
  change(() => {
    root.classList.toggle("alone", isAlone);
    fit();
  });
}
find("alone").addEventListener("click", () => showAlone(true));
find("back").addEventListener("click", () => showAlone(false));

let width = stage.clientWidth;
new ResizeObserver(() => {
  const before = at;
  fit();
  // Only a new width moves the pages. The height changes with the choices, also in the middle of a flip.
  if (width !== stage.clientWidth) {
    width = stage.clientWidth;
    goTo(before, "instant");
  }
}).observe(stage);
narrow.addEventListener("change", start);
start();
