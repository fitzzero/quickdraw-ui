// Do the browser and our engine make the same page of a drawing, on this device? First with numbers: both
// lay out random screens. Then for the eye: every drawing as a page that blinks between the two.
import { each, fill, type Fill, type Filled } from "@fitzzero/quickdraw-ui/draw";
import { bones, larger } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { type Picked, sample } from "#twin/sample";
import Chats from "../chats/drawing";
import { DRAWINGS } from "../drawings";
import { pagesOf } from "./pages";
import { type Compared, Comparison } from "./compare";
import { compareMenus } from "./menus";
import {
  forming,
  marking,
  numbers,
  randomMenu,
  randomPage,
  randomTable,
  randomTree,
  randomValues,
  randomWrappedMenu,
  randomWraps,
  scrolling,
  steady,
  wrapWindowOf,
} from "./random";

function find(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`index.html has no #${id}`);
  }
  return element;
}
const pages = Object.entries(DRAWINGS).flatMap(([file, drawing]) => pagesOf(file, drawing));
/** The chats once more, and so many that nobody sees all of them at once. A test can ask for others. */
const MANY = /^chats\/(\d+) chats$/;
const SOME = [300, 1000];

// --- numbers

/** How many random screens. A test can ask for others: `?screens=2000&from=1`. */
const wanted = new URLSearchParams(location.search);
const SCREENS = Number(wanted.get("screens") ?? 2000);
/** Some more by name, such as those that were different once: `?screens=0&also=347,978`. */
const ALSO = (wanted.get("also") ?? "").split(",").filter(Boolean).map(Number);
/** How many of them have a menu at one of their boxes, each in five windows: `?screens=0&menus=200`. */
const MENUS = Number(wanted.get("menus") ?? 200);
/** How many of them have a table: `?screens=0&menus=0&tables=200`. */
const TABLES = Number(wanted.get("tables") ?? 200);
const FROM = Number(wanted.get("from") ?? 1);
/** For somebody who has set letters that are so many times as large: `?letters=2`. */
const LETTERS = Number(wanted.get("letters") ?? 1);
/** Some have room for all columns of a table, and most don't. */
const WINDOWS = [
  [390, 844],
  [900, 600],
  [320, 500],
  [1500, 700],
] as const;
/** In their texts, some of the words stand out: `?marks`. */
const sayIt = wanted.has("marks") ? marking : (): undefined => undefined;
/** Most of their texts are for a field: `?fields`. */
const formed: typeof forming = wanted.has("fields") ? forming : (tree) => tree;
/** Their rows go on in the next line when there is too little room: `?wraps`. */
const hasWraps = wanted.has("wraps");
/** So long at a time. In between, the browser can draw and scroll. */
const TURN = 40;

interface Sum {
  screens: number;
  boxes: number;
  /** The furthest that any box is off, and which one that is. */
  most: number;
  worst: string;
  readonly different: string[];
  texts: number;
  /** Words whose lines end somewhere else on a board. */
  readonly broken: string[];
  /** The furthest that a board is off about how wide some words are. */
  wide: number;
}
const sum: Sum = {
  ...{ screens: 0, boxes: 0, most: 0, worst: "", different: [] },
  ...{ texts: 0, broken: [], wide: 0 },
};
function add(name: string, { boxes, worst, differences, texts }: Compared): void {
  sum.screens++;
  sum.boxes += boxes;
  sum.texts += texts.length;
  sum.broken.push(...texts.filter(({ isSame }) => !isSame).map(({ words }) => words));
  sum.wide = Math.max(sum.wide, ...texts.map(({ by }) => by));
  if (!worst) {
    return;
  }
  const [there, here] = [worst.browser, worst.ours].map((place) =>
    place.map((size) => size.toFixed(2)).join(" "),
  );
  const says = `${name}: ${worst.box} is at ${there}, and for us at ${here}`;
  if (worst.by > sum.most) {
    [sum.most, sum.worst] = [worst.by, says];
  }
  if (differences.length > 0) {
    sum.different.push(says);
  }
}
/** One screen after the other: every drawing we have, then random ones. */
function* work(comparison: Comparison): Generator<void> {
  for (const { key, drawing, screen, wide, high } of pages) {
    add(key, comparison.of(drawing, screen, sample(drawing, screen), wide, high));
    yield;
  }
  for (const seed of [...Array.from({ length: SCREENS }, (_, k) => FROM + k), ...ALSO]) {
    // Every second one has lists in it, and every third one is a wide screen.
    const raw = hasWraps ? randomWraps(seed, seed % 2 === 0) : randomTree(seed, seed % 2 === 0);
    const tree = formed(raw, seed);
    const [wide, high] = hasWraps ? wrapWindowOf(seed) : seed % 3 === 0 ? [900, 600] : [390, 844];
    const values = steady(randomValues(tree, "Page", seed, sayIt(seed)));
    add(
      `seed ${seed}`,
      comparison.of(
        tree,
        "Page",
        hasWraps ? values : randomValues(tree, "Page", seed, sayIt(seed)),
        wide,
        high,
      ),
    );
    if (seed % 4 === 0) {
      const shown = hasWraps ? values : randomValues(tree, "Page", seed, sayIt(seed));
      add(`seed ${seed}, scrolling`, comparison.of(scrolling(tree), "Page", shown, wide, high));
    }
    yield;
  }
  for (let seed = FROM; seed < FROM + TABLES; seed++) {
    const tree = formed(randomTable(seed), seed);
    const [wide, high] = WINDOWS[seed % WINDOWS.length] ?? [390, 844];
    const values = steady(randomValues(tree, "Page", seed, sayIt(seed)));
    add(`table ${seed}`, comparison.of(tree, "Page", values, wide, high));
    yield;
  }
  for (let seed = FROM; seed < FROM + MENUS; seed++) {
    const raw = hasWraps
      ? randomWrappedMenu(seed, seed % 2 === 0)
      : randomMenu(seed, seed % 2 === 0);
    const tree = formed(raw, seed);
    const rawValues = randomValues(tree, "Page", seed, sayIt(seed));
    const values = hasWraps ? steady(rawValues) : rawValues;
    add(`menu ${seed}`, compareMenus(comparison, tree, values, numbers(seed)));
    if (seed % 4 === 0) {
      const all = compareMenus(comparison, scrolling(tree), values, numbers(seed));
      add(`menu ${seed}, scrolling`, all);
    }
    yield;
  }
}
function count(): void {
  const place = document.createElement("div");
  // Laid out, but never drawn and out of the way.
  place.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none";
  document.body.append(place);
  const steps = work(new Comparison(place, larger(bones, LETTERS)));
  const go = (): void => {
    const until = performance.now() + TURN;
    let isDone = false;
    while (!isDone && performance.now() < until) {
      isDone = steps.next().done === true;
    }
    say(isDone);
    if (isDone) {
      place.remove();
    } else {
      setTimeout(go);
    }
  };
  go();
}
function say(isDone: boolean): void {
  const { screens, boxes, most, worst, different, texts, broken, wide } = sum;
  const result = find("result");
  const many = (number: number): string => number.toLocaleString("en");
  const verdict =
    different.length === 0
      ? `none is off by more than ${most.toFixed(2)} px.`
      : `${many(different.length)} screens differ.\n${different.slice(0, 5).join("\n")}`;
  const lines = `Lines that end somewhere else on a board: in ${many(broken.length)} of ${many(texts)} texts.`;
  result.textContent = `${many(screens)} screens with ${many(boxes)} boxes: ${verdict}\n${lines}`;
  if (isDone) {
    result.dataset["different"] = String(different.length);
    result.dataset["most"] = String(most);
    result.dataset["worst"] = worst;
    result.dataset["texts"] = String(texts);
    result.dataset["broken"] = JSON.stringify(broken);
    result.dataset["wide"] = String(wide);
  }
}

// --- one page, for the eye

/** Every row says something else, so each needs letters of its own. */
function manyChats(many: number): Filled {
  const chats = Array.from({ length: many }, (_, id) => id);
  const row = (id: number): Fill<typeof Chats, "Chat"> => ({
    is: id % 3 === 0 ? "online" : null,
    Name: `Chat ${id}, ${"about something else ".repeat(id % 3)}`,
  });
  const ask = (): void => undefined;
  const draft = { value: "", onType: ask };
  return fill(Chats, "Chats", {
    New: ask,
    List: null,
    Chat: each(chats, row),
    Draft: draft,
    Ask: null,
  });
}
/**
 * `one-chat/Chat page|Confirm` is that page with the dialog Confirm on top, and `random/12` the random
 * screen with the number 12. In `marks/12`, some of its words stand out, and in `fields/12`, most texts are for its fields.
 */
function pageAt(address: string): Filled | undefined {
  const [key = "", ...onTop] = address.split("|");
  const [, kind, seed] = /^(random|marks|table|fields)\/(\d+)$/.exec(key) ?? [];
  const [, many] = MANY.exec(key) ?? [];
  if (many !== undefined) {
    return manyChats(Number(many));
  }
  if (seed !== undefined) {
    return randomPage(Number(seed), kind as Parameters<typeof randomPage>[1]);
  }
  const found = pages.find((one) => one.key === key);
  if (!found) {
    return undefined;
  }
  const { drawing, screen } = found;
  const picked: Picked = Object.fromEntries(onTop.map((one) => [one, true as const]));
  return { drawing, screen, values: sample(drawing, screen, picked) };
}
function open(first: Filled): Playing {
  const [flip, blink] = [find("flip"), find("blink")];
  let isPlain = false;
  const playing = play(find("page"), first, {
    skin: bones,
    onDrawn: (isDrawn) => {
      flip.textContent = isDrawn ? "Engine" : "HTML";
      flip.setAttribute("aria-pressed", String(isDrawn));
    },
  });
  const turn = (): void => {
    isPlain = !isPlain;
    playing.setPlain(isPlain);
  };
  let timer = 0;
  const stop = (): void => {
    clearInterval(timer);
    timer = 0;
    blink.setAttribute("aria-pressed", "false");
  };
  flip.addEventListener("click", () => {
    stop();
    turn();
  });
  blink.addEventListener("click", () => {
    if (timer > 0) {
      stop();
      return;
    }
    timer = window.setInterval(turn, 700);
    blink.setAttribute("aria-pressed", "true");
  });
  find("back").addEventListener("click", () => {
    location.hash = "";
  });
  return playing;
}

const addressNow = (): string => decodeURIComponent(location.hash.slice(1));
const page = pageAt(addressNow());
if (page) {
  find("page").hidden = false;
  find("hands").hidden = false;
  const playing = open(page);
  addEventListener("hashchange", () => {
    const next = pageAt(addressNow());
    if (next) {
      playing.show(next);
    } else {
      location.reload();
    }
  });
} else {
  addEventListener("hashchange", () => location.reload());
  find("numbers").hidden = false;
  const links = [...pages.map(({ key }) => key), ...SOME.map((many) => `chats/${many} chats`)];
  find("pages").replaceChildren(
    ...links.map((key) => {
      const [item, link] = [document.createElement("li"), document.createElement("a")];
      link.href = `#${encodeURIComponent(key)}`;
      link.textContent = key;
      item.append(link);
      return item;
    }),
  );
  count();
}
