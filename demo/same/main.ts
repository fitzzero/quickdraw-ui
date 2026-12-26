// Do the browser and our engine make the same page of a drawing, on this device? First with numbers: both
// lay out random screens. Then for the eye: every drawing as a page that blinks between the two.
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { type Picked, sample } from "@fitzzero/quickdraw-ui/twin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { DRAWINGS } from "../lab/drawings";
import { type LabPage, pagesOf } from "../lab/pages";
import { type Compared, Comparison } from "./compare";
import { randomTree, randomValues } from "./random";

function find(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`index.html has no #${id}`);
  }
  return element;
}
const pages = Object.entries(DRAWINGS).flatMap(([file, drawing]) => pagesOf(file, drawing, true));

// --- numbers

/** How many random screens. A test can ask for others: `?screens=2000&from=1`. */
const wanted = new URLSearchParams(location.search);
const SCREENS = Number(wanted.get("screens") ?? 2000);
const FROM = Number(wanted.get("from") ?? 1);
/** So long at a time. In between, the browser can draw and scroll. */
const TURN = 40;

interface Sum {
  screens: number;
  boxes: number;
  most: number;
  readonly different: string[];
}
const sum: Sum = { screens: 0, boxes: 0, most: 0, different: [] };
function add(name: string, { boxes, most, differences }: Compared): void {
  sum.screens++;
  sum.boxes += boxes;
  const [first] = differences;
  if (first) {
    const places = [first.browser, first.ours].map((place) =>
      place.map((size) => size.toFixed(1)).join(" "),
    );
    sum.different.push(`${name}: ${first.box} is at ${places[0]}, and for us at ${places[1]}`);
  }
  sum.most = Math.max(sum.most, most);
}
/** One screen after the other: every drawing we have, then random ones. */
function* work(comparison: Comparison): Generator<void> {
  for (const { key, drawing, screen, wide, high } of pages) {
    add(key, comparison.of(drawing, screen, sample(drawing, screen), wide, high));
    yield;
  }
  for (let seed = FROM; seed < FROM + SCREENS; seed++) {
    // Every second one has lists in it, and every third one is a wide screen.
    const tree = randomTree(seed, seed % 2 === 0);
    const [wide, high] = seed % 3 === 0 ? [900, 600] : [390, 844];
    const values = randomValues(tree, "Page", seed);
    add(`seed ${seed}`, comparison.of(tree, "Page", values, wide, high));
    yield;
  }
}
function count(): void {
  const place = document.createElement("div");
  // Laid out, but never drawn and out of the way.
  place.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none";
  document.body.append(place);
  const steps = work(new Comparison(place, bones));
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
  const { screens, boxes, most, different } = sum;
  const result = find("result");
  const many = (number: number): string => number.toLocaleString("en");
  const verdict =
    different.length === 0
      ? `none is off by more than ${most.toFixed(2)} px.`
      : `${many(different.length)} screens differ.\n${different.slice(0, 5).join("\n")}`;
  result.textContent = `${many(screens)} screens with ${many(boxes)} boxes: ${verdict}`;
  if (isDone) {
    result.dataset["different"] = String(different.length);
    result.dataset["most"] = String(most);
  }
}

// --- one page, for the eye

/** `#one-chat/Chat page|Confirm` is that page with the dialog Confirm on top. */
function open(page: LabPage, onTop: readonly string[]): void {
  const { drawing, screen } = page;
  const picked: Picked = Object.fromEntries(onTop.map((key) => [key, true as const]));
  const values = sample(drawing, screen, picked);
  const [flip, blink] = [find("flip"), find("blink")];
  let isPlain = false;
  const playing = play(
    find("page"),
    { drawing, screen, values },
    {
      skin: bones,
      onDrawn: (isDrawn) => {
        flip.textContent = isDrawn ? "Engine" : "HTML";
        flip.setAttribute("aria-pressed", String(isDrawn));
      },
    },
  );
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
}

const [key, ...onTop] = decodeURIComponent(location.hash.slice(1)).split("|");
const page = pages.find((one) => one.key === key);
addEventListener("hashchange", () => location.reload());
if (page) {
  find("page").hidden = false;
  find("hands").hidden = false;
  open(page, onTop);
} else {
  find("numbers").hidden = false;
  find("pages").replaceChildren(
    ...pages.map(({ key: to, name, from }) => {
      const [item, link] = [document.createElement("li"), document.createElement("a")];
      link.href = `#${encodeURIComponent(to)}`;
      link.textContent = name === from ? name : `${from}: ${name}`;
      item.append(link);
      return item;
    }),
  );
  count();
}
