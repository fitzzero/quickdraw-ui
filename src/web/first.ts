// The first picture of a page. `quickdraw-ui build` writes it into the HTML, and these lines into the head of that. They do what no build can
// know: which window this is, what the address says, what somebody has chosen on this device, and how far they had scrolled. And until the
// page's own script is there, they write down what somebody does (early.ts). All of that is done once the HTML is there, and then that script
// begins.
import {
  type ChoiceLook,
  type ChoiceWhenPairs,
  type Early,
  earlyOn,
  type First,
  FIRST_ID,
  HOME,
  writeDown,
} from "#web/early";
import { isMarked, isPlainKey, PRESSED, usedAt } from "#web/focus";
import type { Scrollers } from "#web/names";
import { keptNow } from "#web/pages/kept";

const doc = document;
const { head } = doc;
const QD = "[data-qd]";
const COL = "[data-colors]";
const RANGE = "[type=range]";
const all = <E extends Element = Element>(s: string, p: ParentNode = doc): readonly E[] => [
  ...p.querySelectorAll<E>(s),
];
const clear = (els: readonly (Element | undefined)[]): void => els.forEach((e) => e?.remove());
const make = <K extends keyof HTMLElementTagNameMap>(t: K): HTMLElementTagNameMap[K] =>
  doc.createElement(t);
const media = (q: string): boolean => matchMedia(q).matches;
const is = (el: Element, s: string): boolean => el.matches(s);
const lineOf = (range: Element): HTMLElement => range.nextElementSibling as HTMLElement;

function wordsAt(pattern: string): Readonly<Record<string, string>> | undefined {
  const cut = (p: string): readonly string[] => p.split("/").filter(Boolean);
  const [want, got] = [cut(pattern), cut(location.pathname)];
  const out: Record<string, string> = {};
  const ok =
    want.length === got.length &&
    want.every((seg, i) => {
      let part = got[i] ?? "";
      try {
        part = decodeURIComponent(part);
      } catch {}
      const name = /^\[(.+)\]$/.exec(seg)?.[1];
      if (name) {
        out[name] = part;
        return true;
      }
      return seg === part;
    });
  return ok ? out : undefined;
}

function listen(): Early {
  const over = new AbortController();
  const used = new Map<Element, boolean | undefined>();
  const early: Early = { hasActed: false, used, end: () => over.abort() };
  const on = <Name extends "click" | "input" | "keydown" | "pointercancel" | "pointerdown">(
    name: Name,
    then: (element: Element, event: DocumentEventMap[Name]) => void,
  ): void => {
    doc.addEventListener(
      name,
      (event) => {
        const { target } = event;
        early.hasActed = true;
        if (target instanceof Element && target.closest(`#${HOME}`)) {
          then(target, event);
        }
      },
      { capture: true, signal: over.signal },
    );
  };
  // A finger that only scrolls the page has moved the knob below it all the same, and nobody has meant that. So it goes back to where it was,
  // also when somebody has brought it there before.
  const back = new Map<Element, () => void>();
  on("pointerdown", (el) => {
    if (is(el, RANGE)) {
      const { value } = el as HTMLInputElement;
      const line = lineOf(el).cloneNode();
      const had = used.has(el);
      back.set(el, () => {
        (el as HTMLInputElement).value = value;
        lineOf(el).replaceWith(line);
        if (!had) {
          used.delete(el);
        }
      });
    }
  });
  on("pointercancel", (el) => back.get(el)?.());
  on("input", (el) => {
    used.set(el, used.get(el));
    if (is(el, RANGE)) {
      // Of a slider, one only sees what lies on it, and that knows by this how far its knob is (src/twin/slider.ts).
      const { value, min, max } = el as HTMLInputElement;
      lineOf(el).style.setProperty("--at", `${(+value - +min) / (+max - +min)}`);
    }
  });
  on("click", (el, { detail }) => {
    const u = usedAt(el);
    if (u && is(u, PRESSED) && !(detail > 0 && is(u, "[data-press]") && isMarked(u))) {
      used.set(u, used.get(u) ?? detail === 0);
    }
  });
  on("keydown", (el, e) => {
    const { key, shiftKey } = e;
    const line = is(el, "textarea") && (shiftKey || !is(el, "[enterkeyhint]"));
    // For a color and for files, a browser opens something with Enter, and that needs no script. `CHOSEN` says the same, but with that, the
    // style sheet of these fields would come along into each HTML. And on a slider, that key does nothing.
    const typed = is(el, `input:not([type=color],[type=file],${RANGE}),textarea`);
    const enter = key === "Enter" && typed && !line;
    const press = (key === "Enter" || key === " ") && is(el, "[data-press]:not(button,[href])");
    if (isPlainKey(e) && (enter || press)) {
      e.preventDefault();
      used.set(el, true);
    }
  });
  return early;
}

function tell(root: Element, words: Readonly<Record<string, string>>): void {
  for (const [name, own] of Object.entries(words)) {
    const says = `[${name}]`;
    const put = (t: string): string => t.replaceAll(says, () => own);
    const its = encodeURIComponent(says);
    const walk = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode as Text;
      if (node.data.includes(says)) {
        node.data = put(node.data);
      }
    }
    for (const el of all("*", root)) {
      for (const a of ["alt", "aria-label", "placeholder", "value", "href"]) {
        const was = el.getAttribute(a) ?? "";
        const now =
          a === "href"
            ? was.replaceAll(says, its).replaceAll(its, () => encodeURIComponent(own))
            : put(was);
        if (now !== was) {
          el.setAttribute(a, now);
        }
      }
    }
    doc.title = put(doc.title);
  }
}

function goBack(root: Element, scrollers: Scrollers): void {
  const views: unknown = keptNow()?.at?.views;
  for (const { box, by } of Array.isArray(views) ? views.map(Object) : []) {
    const [id, across] = (Array.isArray(box) && box.length === 1 && scrollers[box[0]]) || [];
    const view = root.querySelector<HTMLElement>(`.b${id}>:is(.v,.w)`);
    const way = across ? "scrollLeft" : "scrollTop";
    if (view && view[way] === 0) {
      view[way] = Number(by) || 0;
      view.dataset["scrolled"] = `${view[way]}`;
    }
  }
}

function setGround([day, night, scheme]: readonly [string, string, string]): void {
  const { dataset, style } = doc.documentElement;
  dataset["qdGround"] = "";
  style.colorScheme = scheme;
  style.background = ["light", `dark(${day}, ${night})`].join("-");
  for (const m of all<HTMLMetaElement>("meta")) {
    if (m.name === "color-scheme") {
      m.content = scheme;
    } else if (m.name === "theme-color") {
      m.content = m.media.includes("dark") ? night : day;
    }
  }
}

function readState({ app = "", keeps, looks, bodies }: First): Readonly<Record<string, unknown>> {
  if (!looks && !bodies) {
    return {};
  }
  const state: Record<string, unknown> = { here: media("(prefers-color-scheme:dark)") };
  for (const [k, vals] of Object.entries(keeps ?? {})) {
    let p: unknown = null;
    try {
      const raw = localStorage.getItem(`quickdraw-ui:${app ? `${app}:` : ""}${k}`);
      if (raw !== null) {
        p = raw;
        p = JSON.parse(raw);
      }
    } catch {}
    state[k] = vals.includes(p) ? p : null;
  }
  return state;
}

type Fetched = { readonly title?: string; readonly body: string; readonly views: Scrollers };

function addLink(
  files: readonly string[],
  idx: number | undefined,
  rel: string,
): HTMLLinkElement | undefined {
  if (idx === undefined || idx < 0) {
    return undefined;
  }
  const l = make("link");
  l.rel = rel;
  l.href = `/assets/${files[idx]}`;
  head.append(l);
  return l;
}

function addSheet(
  files: readonly string[],
  idx: number | undefined,
  colors: boolean,
  wait: Promise<unknown>[],
): HTMLLinkElement | undefined {
  const l = addLink(files, idx, "stylesheet");
  if (l) {
    l.dataset["qd"] = "";
    if (colors) {
      l.dataset["colors"] = "";
    }
    if (!l.sheet) {
      wait.push(
        new Promise<void>((r) => {
          const done = (): void => r();
          l.onload = done;
          l.onerror = done;
        }),
      );
    }
  }
  return l;
}

function swapSheet(l: HTMLLinkElement | undefined, sel: string): boolean {
  if (!l) {
    return true;
  }
  if (l.sheet) {
    clear(all(sel));
    return true;
  }
  l.remove();
  return false;
}

function preloadLook(
  files: readonly string[],
  look: ChoiceLook | undefined,
  wait: Promise<unknown>[],
): void {
  if (!look) {
    return;
  }
  const [, ground, scripts, fonts] = look;
  if (ground) {
    setGround(ground);
  }
  scripts.forEach((i) => addLink(files, i, "modulepreload"));
  fonts.forEach(([family, i]) => {
    const l = addLink(files, i, "preload");
    if (l) {
      l.as = "font";
      l.crossOrigin = "";
      if (typeof FontFace === "function" && doc.fonts) {
        const face = new FontFace(family, `url(${l.href})`, { weight: "1 1000" });
        doc.fonts.add(face);
        wait.push(face.load().catch(() => undefined));
      }
    }
  });
}

function swapTemplate(
  root: Element,
  others: readonly HTMLTemplateElement[],
  wide: number,
  dark: 0 | 1,
  withBody: boolean,
): void {
  const forW = others.filter((t) => t.dataset["wide"] === `${wide}`);
  const own =
    forW.find((t) => t.hasAttribute("data-dark") === Boolean(dark)) ??
    forW.find((t) => !t.hasAttribute("data-dark"));
  if (own) {
    clear(all(`style${QD}`));
    head.append(...all(`style${QD}`, own.content));
    if (withBody) {
      root.replaceChildren(own.content);
    }
  }
}

interface ChoicePlan {
  readonly veil: boolean;
  readonly title: boolean;
  readonly links: readonly (HTMLLinkElement | undefined)[];
  readonly apply: (
    root: Element,
    others: readonly HTMLTemplateElement[],
    early: Early,
    base: Scrollers,
  ) => Scrollers;
}

function matchIn<T extends readonly [ChoiceWhenPairs, ...unknown[]]>(
  list: readonly T[] | undefined,
  state: Readonly<Record<string, unknown>>,
  atWin: (item: T) => boolean,
): T | undefined {
  return list?.find((item) => atWin(item) && item[0].every(([k, v]) => state[k] === v));
}

function fetchBody(
  files: readonly string[],
  bIdx: number,
  wait: Promise<unknown>[],
): () => Fetched | undefined {
  let fetched: Fetched | undefined;
  if (bIdx >= 0) {
    wait.push(
      fetch(`/assets/${files[bIdx]}`)
        .then(
          (r) => (r.ok ? (r.json() as Promise<Fetched>) : undefined),
          () => undefined,
        )
        .then((d) => {
          fetched = d;
        }),
    );
  }
  return () => fetched;
}

function applyFetched(
  root: Element,
  bIdx: number,
  fetched: Fetched | undefined,
  cTitle: string | null,
  early: Early,
  base: Scrollers,
): Scrollers {
  const nextTitle = fetched ? fetched.title : (cTitle ?? undefined);
  if (nextTitle !== undefined) {
    doc.title = nextTitle;
  }
  if (bIdx < 0) {
    return base;
  }
  if (!fetched) {
    early.isInitial = true;
    return base;
  }
  root.innerHTML = fetched.body;
  return fetched.views;
}

function hasAny(values: readonly unknown[]): boolean {
  return values.some(Boolean);
}

function planChoice(
  first: First,
  winIdx: number,
  wide: number,
  wait: Promise<unknown>[],
): ChoicePlan {
  const { files = [], looks, bodies } = first;
  const state = readState(first);
  const look = matchIn(looks, state, (l) => l[5][winIdx]?.[0] !== -2);
  const body = matchIn(bodies, state, (b) => b[3][winIdx] !== -2);
  preloadLook(files, look, wait);
  const [, ground, , fontIds = [], lookId, sheets = []] = look ?? [];
  const [, cTitle = null, dark = 0, bodyFiles = []] = body ?? [];
  const [sIdx, cIdx] = sheets[winIdx] ?? [];
  const [sLink, cLink] = [addSheet(files, sIdx, false, wait), addSheet(files, cIdx, true, wait)];
  const bIdx = bodyFiles[winIdx] ?? -1;
  const getFetched = fetchBody(files, bIdx, wait);
  return {
    veil: hasAny([sLink, cLink, fontIds.length > 0, dark, bIdx >= 0]),
    title: cTitle !== null || bIdx >= 0,
    links: [sLink, cLink],
    apply: (root, others, early, base) => {
      if (ground) {
        setGround(ground);
      }
      const fetched = getFetched();
      swapTemplate(root, others, wide, dark, bIdx < 0 || !fetched);
      const out = applyFetched(root, bIdx, fetched, cTitle, early, base);
      if (
        swapSheet(sLink, `style${QD}:not(${COL})`) &&
        swapSheet(cLink, `style${QD}${COL}`) &&
        lookId
      ) {
        head.querySelector(QD)?.setAttribute("data-look", lookId);
      }
      return out;
    },
  };
}

function windowAt(
  windows: First["windows"],
): readonly [idx: number, wide: number, scrollers: Scrollers] {
  let idx = 0;
  windows.forEach(([w], i) => {
    if (media(`(min-width:${w}px)`)) {
      idx = i;
    }
  });
  const [wide, scrollers] = windows[idx] ?? [0, {}];
  return [idx, wide, scrollers];
}

function runWhenReady(wait: Promise<unknown>[], go: () => void): void {
  const onReady = (fn: () => void): void => {
    doc.addEventListener("readystatechange", fn, { once: true });
  };
  if (wait.length === 0) {
    onReady(go);
  } else {
    wait.push(
      new Promise<void>((r) => {
        onReady(() => r());
      }),
    );
    void Promise.all(wait).then(go);
  }
}

function begin(first: First): void {
  const { path, lacks = false, ways = [], windows } = first;
  const early = listen();
  writeDown(early);
  const words = path === undefined ? {} : wordsAt(path);
  const isElsewhere = !words || ways.some((w) => wordsAt(w));
  const [winIdx, wide, scrollers] = windowAt(windows);
  const wait: Promise<unknown>[] = [];
  const plan = isElsewhere ? undefined : planChoice(first, winIdx, wide, wait);
  const [veil, nameless] = [make("style"), make("title")];
  veil.dataset["veil"] = "";
  veil.append(`#${HOME}>*{visibility:hidden}`);
  const untold = isElsewhere || lacks;
  if (untold || plan?.title) {
    head.prepend(nameless);
  }
  if (untold || wide > 0 || plan?.veil) {
    head.prepend(veil);
  }
  runWhenReady(wait, () => {
    const root = doc.getElementById(HOME);
    const others = all<HTMLTemplateElement>("template[data-wide]");
    clear(others);
    try {
      if (!root || earlyOn(root) !== early) {
        clear([nameless, ...(plan?.links ?? [])]);
        return;
      }
      if (isElsewhere) {
        clear(all(`:is(style,link)${QD}`));
        root.replaceChildren();
        return;
      }
      nameless.remove();
      const active = plan ? plan.apply(root, others, early, scrollers) : scrollers;
      tell(root, words);
      if (!early.hasActed) {
        goBack(root, active);
      }
    } finally {
      veil.remove();
    }
  });
}

const said = doc.getElementById(FIRST_ID)?.textContent;
if (said && doc.readyState === "loading") {
  begin(JSON.parse(said) as First);
}
