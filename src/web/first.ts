// The first picture of a page. `quickdraw-ui build` writes it into the HTML, and these lines into the head of that. They do what no build can
// know: which window this is, what the address says, and how far somebody had scrolled who comes back. And until the page's own script is
// there, they write down what somebody does (early.ts). All of that is done once the HTML is there, and then that script begins.
import { type Early, earlyOn, type First, FIRST_ID, HOME, writeDown } from "#web/early";
import { isMarked, isPlainKey, PRESSED, usedAt } from "#web/focus";
import type { Scrollers } from "#web/names";
import { type Values, wayOf, wordsIn } from "#web/pages/address";
import { keptNow } from "#web/pages/kept";

/** What a key only presses with code. */
const KEYED = "[data-press]:not(button,[href])";
/** Begins to write down what somebody does. */
function listen(): Early {
  const over = new AbortController();
  const early: Early = { hasActed: false, used: new Map(), end: () => over.abort() };
  const on = <Name extends "click" | "input" | "keydown" | "pointerdown">(
    name: Name,
    then: (element: Element, event: DocumentEventMap[Name]) => void,
  ): void => {
    const hear = (event: DocumentEventMap[Name]): void => {
      const { target } = event;
      early.hasActed = true;
      if (target instanceof Element && target.closest(`#${HOME}`)) {
        then(target, event);
      }
    };
    document.addEventListener(name, hear, { capture: true, signal: over.signal });
  };
  on("pointerdown", () => undefined);
  on("input", (element) => early.used.set(element, early.used.get(element)));
  on("click", (element, { detail }) => {
    const used = usedAt(element);
    // With the mouse, somebody can mark words in a row.
    const isMarking = detail > 0 && used?.matches("[data-press]") && isMarked(used);
    if (used?.matches(PRESSED) && !isMarking) {
      // What a label is for, a browser presses once more itself. Safari says then that it was with a key.
      early.used.set(used, early.used.get(used) ?? detail === 0);
    }
  });
  on("keydown", (element, event) => {
    const { key, shiftKey } = event;
    // In a field for many lines, Enter only does something when that says so. Otherwise, it begins a new one.
    const isLine = element.matches("textarea") && (shiftKey || !element.matches("[enterkeyhint]"));
    const isDone = key === "Enter" && element.matches("input,textarea") && !isLine;
    const isPress = (key === "Enter" || key === " ") && element.matches(KEYED);
    if (isPlainKey(event) && (isDone || isPress)) {
      event.preventDefault();
      early.used.set(element, true);
    }
  });
  return early;
}

const sheetsIn = (home: ParentNode): readonly Element[] => [
  ...home.querySelectorAll("style[data-qd]"),
];
/** Shows this page in the place of the one that stands there. */
function change(root: Element, { content }: HTMLTemplateElement): void {
  sheetsIn(document).forEach((sheet) => sheet.remove());
  document.head.append(...sheetsIn(content));
  root.replaceChildren(content);
}
/** What one reads or hears of an element beside its words, and where a link leads. */
const SAID = ["alt", "aria-label", "placeholder", "value", "href"];
/** Puts the words of the address where the build only knew what they are called. */
function tell(root: Element, words: Values): void {
  for (const [name, word] of Object.entries(words)) {
    const [says, own] = [`[${name}]`, String(word)];
    const inPlace = (text: string): string => text.replaceAll(says, () => own);
    // Anybody can have written this address. So its words only get into a link as one part of a path, and never as `javascript:`.
    const its = encodeURIComponent(says);
    const inLink = (to: string): string =>
      to.replaceAll(says, its).replaceAll(its, () => encodeURIComponent(own));
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode as Text;
      if (text.data.includes(says)) {
        text.data = inPlace(text.data);
      }
    }
    for (const element of root.querySelectorAll("*")) {
      for (const about of SAID) {
        const before = element.getAttribute(about) ?? "";
        const now = about === "href" ? inLink(before) : inPlace(before);
        if (now !== before) {
          element.setAttribute(about, now);
        }
      }
    }
    document.title = inPlace(document.title);
  }
}
/** Scrolls to where somebody was, unless they are elsewhere by now. The page's own script goes on from there. */
function goBack(root: Element, scrollers: Scrollers): void {
  const views: unknown = keptNow()?.at?.views;
  // Another version of the app may have written them.
  for (const { box, by } of Array.isArray(views) ? views.map(Object) : []) {
    // The first one says which box that is. The others would be the rows that it stands in.
    const [id, isAcross] = (Array.isArray(box) && box.length === 1 && scrollers[box[0]]) || [];
    const view = root.querySelector<HTMLElement>(`.b${id}>:is(.v,.w)`);
    const way = isAcross ? "scrollLeft" : "scrollTop";
    if (view && view[way] === 0) {
      view[way] = Number(by) || 0;
      // By this, that script sees that no hand has done it.
      view.dataset["scrolled"] = `${view[way]}`;
    }
  }
}

function begin({ path, lacks = false, ways = [], windows }: First): void {
  const early = listen();
  writeDown(early);
  const wordsAt = (one: string): Values | undefined => wordsIn(wayOf(one, undefined), location);
  const words = path === undefined ? {} : wordsAt(path);
  const isElsewhere = !words || ways.some(wordsAt);
  const fits = ([from]: First["windows"][number]): boolean =>
    matchMedia(`(min-width:${from}px)`).matches;
  const [wide, scrollers] = windows.filter(fits).at(-1) ?? [0, {}];

  // On a slow line, HTML comes bit by bit. So until all of it is there, nobody sees a page that isn't theirs yet.
  const veil = document.createElement("style");
  veil.append(`#${HOME}>*{visibility:hidden}`);
  // Nor its name in the tab. The first title in the head is the one that counts.
  const nameless = document.createElement("title");
  const isUntold = isElsewhere || lacks;
  document.head.prepend(...(isUntold ? [veil, nameless] : wide > 0 ? [veil] : []));

  const go = (): void => {
    const root = document.getElementById(HOME);
    const others = [...document.querySelectorAll<HTMLTemplateElement>("template[data-wide]")];
    // Whatever fails after this, one sees a page.
    [veil, ...others].forEach((one) => one.remove());
    if (!root || earlyOn(root) !== early) {
      // The page's own script hasn't waited for the HTML, and does all of that itself.
      return;
    }
    if (isElsewhere) {
      sheetsIn(document).forEach((sheet) => sheet.remove());
      root.replaceChildren();
      return;
    }
    nameless.remove();
    const own = others.find((one) => one.dataset["wide"] === `${wide}`);
    if (own) {
      change(root, own);
    }
    tell(root, words);
    if (!early.hasActed) {
      goBack(root, scrollers);
    }
  };
  document.addEventListener("readystatechange", go, { once: true });
}

const said = document.getElementById(FIRST_ID)?.textContent;
// Some hosts put off every script. By then, the page can run already.
if (said && document.readyState === "loading") {
  begin(JSON.parse(said));
}
