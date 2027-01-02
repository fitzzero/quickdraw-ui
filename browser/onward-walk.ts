// Goes through the app of onward.spec.ts at random: somebody presses with the mouse or a finger, types and uses keys, while
// others change the page and answers come late. It runs in the page itself, so many steps take no longer than a few from
// outside.
import { app, type State } from "./onward-app";

/** What the window has of it. */
export interface Walker {
  /** Gives back what was wrong, with the steps that have led there. `tell` hears of every step. */
  readonly walk: (much: {
    readonly from: number;
    readonly to: number;
    readonly steps: number;
    readonly tell?: (step: string) => void;
  }) => Promise<readonly string[]>;
}

const active = (): Element => document.activeElement ?? document.body;
const isThere = (one: Element): boolean =>
  one.checkVisibility({ visibilityProperty: true }) && one.closest("[inert]") === null;
const isOpen = (): boolean => document.querySelector("dialog[open]") !== null;
/** Only the element that has the focus can have any of this. */
const LENT = '[style*="outline"],[tabindex="-1"]:not(.v,.w,dialog,[data-press],[role=tab])';
/** These bring a field, and nobody has to press anything else to type into it. */
const BRINGS = ["Edit", "Rename", "Add", "Add one", "Write"];
const SPOTS = ["North", "South", "West"];
const STOPS =
  'button:enabled:not([tabindex="-1"]),a[href],input:enabled,textarea,select:enabled,[tabindex="0"]';
/** Where the device opens something, or one pulls a knob, and the box of that. While nobody can choose there, the focus can wait on it. */
const PICKED = ["[type=date]", "[type=color]", "[type=file]"];
const CHOSEN = [...PICKED, "[type=range]"];
const PICKS = `div:has(${CHOSEN.map((one) => `>${one}`).join()})`;
/** No browser knows a hand that only a script has, so none can belong to a slider. */
HTMLElement.prototype.setPointerCapture = (): void => undefined;
/** A link in the words of a text. One that is a box has a class. */
const IN_TEXT = "a:not([class])";
/** What somebody presses with. In Safari, the mouse gives no button the focus. A screen reader only says that it's a press. */
const HANDS = ["mouse", "Safari's mouse", "finger", "reader"] as const;
type Field = HTMLInputElement | HTMLTextAreaElement;
/** What the link in a text says that somebody is at, where it leads, and what it stands in. */
interface Link {
  readonly says: string | null;
  readonly to: string | null;
  readonly home: Element | null;
}
interface Press {
  readonly name: string;
  readonly time: number;
  /** The field that somebody has come from, with its words then. */
  readonly from: Field | undefined;
  readonly words: string;
}
const INIT = { bubbles: true, composed: true, cancelable: true };

/** The browser has done all that it does by itself, but hasn't drawn yet. */
const soon = (): Promise<unknown> =>
  new Promise((then) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = then;
    port2.postMessage(0);
  });
const picture = (): Promise<unknown> => new Promise(requestAnimationFrame).then(soon);

const isField = (one: unknown): one is Field =>
  (one instanceof HTMLInputElement && one.type !== "range") || one instanceof HTMLTextAreaElement;
/** Where nobody types on the glass of a phone. */
const isPicked = (one: Element): boolean => one.matches(PICKED.join());
/** Whether it's a field, and one begins there as one should: with all words marked, or behind many lines. */
const isBegun = (one: Element): boolean =>
  isField(one) &&
  one.selectionStart === (one instanceof HTMLInputElement ? 0 : one.value.length) &&
  one.selectionEnd === one.value.length;
/** The button above a talk. It's off until earlier lines have come. */
const earlier = (): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find((one) => one.textContent === "Earlier");
const topOf = (one: Element): number => one.getBoundingClientRect().top;
const linkOf = (one: Element): Link | undefined =>
  one.matches(IN_TEXT)
    ? { says: one.textContent, to: one.getAttribute("href"), home: one.parentElement }
    : undefined;
const isSame = (one: Link, other: Link): boolean => one.says === other.says && one.to === other.to;
/** What it is, and in which row. */
function nameOf(one: Element): string {
  if (one === document.body) {
    return "nothing";
  }
  const first = one.closest(".r")?.querySelector("span,input");
  const row = isField(first) ? first.value : first?.textContent;
  const words = one.getAttribute("aria-label") ?? one.textContent?.slice(0, 20);
  return `${one.localName} "${words}"${row ? ` of ${row}` : ""}`;
}

/** Whoever listens finds one main title: the first one that is there, but for those in a row or in what lies on top. */
function wrongTitle(): string {
  const levelOf = (one: Element): string =>
    one.getAttribute("aria-level") ?? one.localName.slice(1);
  const all = [...document.querySelectorAll("h1,h2")].filter((one) => one.checkVisibility());
  const mains = all.filter((one) => levelOf(one) === "1");
  const first = all.find((one) => one.closest(".r,.o") === null);
  return mains.length === (first ? 1 : 0) && mains[0] === first
    ? ""
    : `the main title is ${mains.map(nameOf).join(" and ") || "nowhere"}`;
}

class Walk {
  /** What has happened so far. */
  readonly story: string[] = [];
  private people: State["people"] = [..."ABCDEF"].map((id) => ({ id }));
  private random: number;
  /** What somebody has pressed with this step. */
  private pressed: Element | undefined;
  /** The field that they come from. */
  private from: Field | undefined;
  private last: Press | undefined;
  /** What had the focus right before code has heard of that, and the field that a dialog has it from. */
  private kept: Element | undefined;
  private lent: Element | undefined;
  /** They have let go of the focus themselves: with a press on a button that is off, or with Tab behind the last thing. */
  private hasLetGo = false;
  /** What went wrong while they did it. */
  private wrong = "";
  /** What one reads in the talk, and where it stands. */
  private read: ReadonlyMap<Element, number> | undefined;
  constructor(seed: number) {
    this.random = seed * 7919;
    app.answers.splice(0);
    app.after = this.below(3) === 0 ? Infinity : 0;
    // Some begin in the form, where one chooses a day, a color and a photo.
    const isForm = this.below(4) === 0;
    app.set({
      ...{ is: "shown", draft: "", why: "", people: this.people, menu: null, sure: null },
      ...{ news: false, thanks: false, step: isForm ? 2 : 0, isWriting: false, canStop: false },
      ...{ find: "", say: "", isSending: false, day: "", ink: "", loud: null },
      things: isForm ? [] : ["Tea"].slice(this.below(2)),
      ...{ lines: 9, isAsking: false, spots: SPOTS, sizes: {}, sizing: null },
      ...{ closesLast: this.below(2) === 0, listens: this.below(2) === 0, isOff: false },
      ...{ gone: this.gone(), isLinked: this.below(2) === 0 },
    });
  }
  /** A whole number below that. */
  private below(most: number): number {
    const now = this.random;
    this.random = (Math.imul(now ^ (now >>> 15), 1 | now) + 0x6d2b79f5) | 0;
    return ((this.random ^ (this.random >>> 13)) >>> 0) % most;
  }
  private pick<T>(all: readonly T[]): T | undefined {
    return all[this.below(all.length)];
  }
  /** Mostly, somebody is gone. It's one of two, so sometimes only the words around a link are other ones. */
  private gone(): State["gone"] {
    return this.below(5) === 0 ? null : [this.below(3) === 0 ? "Yan" : "Zoe", this.below(5)];
  }

  /** Says what is wrong after it. */
  async step(): Promise<string> {
    [this.pressed, this.hasLetGo, this.read] = [undefined, false, undefined];
    const what = this.below(12);
    // Nobody presses anything that they haven't seen yet. What others do comes at any moment.
    await (what < 9 ? picture() : undefined);
    const [was, wasOpen, link] = [active(), isOpen(), linkOf(active())];
    this.from = what < 9 && isField(was) ? was : this.from;
    const isAnswer = what === 9;
    this.last = isAnswer ? this.last : undefined;
    if (what < 5) {
      this.press();
    } else if (what < 7) {
      this.key();
    } else if (what < 8) {
      this.tab();
    } else if (what < 9) {
      this.goInto();
    } else if (isAnswer) {
      this.story.push(`one of ${app.answers.length} answers`);
      this.look();
      app.answers.shift()?.();
    } else {
      this.other();
    }
    await soon();
    const now = active();
    this.story.push(`${this.story.pop()} → ${nameOf(now)}`);
    const had = was !== document.body && !this.hasLetGo;
    const all = [
      ...[this.wrong, this.wrongAt(now, had), this.wrongAfter(now)],
      what < 9 || !link ? "" : this.wrongLink(link, now),
      ...[this.wrongBehind(now, wasOpen), this.wrongAbove(), wrongTitle()],
    ];
    return all.find((one) => one !== "") ?? "";
  }
  /** Whoever was typing when a dialog has opened goes on there when it has closed. */
  private wrongBehind(now: Element, wasOpen: boolean): string {
    if (isOpen() && !wasOpen) {
      this.lent = isField(this.kept) ? this.kept : undefined;
    }
    const isBack = now === this.lent || !this.lent || !isThere(this.lent);
    return wasOpen && !isOpen() && !isBack ? "a dialog has kept the focus of a field" : "";
  }
  private wrongAt(now: Element, had: boolean): string {
    const { pressed } = this;
    const isPressedGone =
      pressed !== undefined && (!isThere(pressed) || pressed.matches(":disabled"));
    if (now === document.body) {
      return (had && !pressed) || isPressedGone ? "nothing has it any more" : "";
    }
    if (!isThere(now)) {
      return "nobody sees what has it";
    }
    if ([...document.querySelectorAll(LENT)].some((one) => one !== now)) {
      return "something is left behind";
    }
    const brings = isPressedGone && BRINGS.includes(pressed?.textContent ?? "") && app.after === 0;
    return brings && !this.isNew(now) ? "nobody can type" : "";
  }

  /**
   * Somebody was at a link while others have changed the page. They are still there when it is, whatever stands around it now. And with
   * the next press, they would never do what another one in there does.
   */
  private wrongLink(link: Link, now: Element): string {
    const { home } = link;
    const all = [...(home?.querySelectorAll(IN_TEXT) ?? [])].flatMap((one) => linkOf(one) ?? []);
    const at = linkOf(now);
    if (!home || !isThere(home) || !all.some((one) => isSame(one, link))) {
      return "";
    }
    if (at?.home === home && !isSame(at, link)) {
      return "somebody is at another link";
    }
    return all.length === 1 && !at ? "a link has lost it" : "";
  }

  /** Somebody presses the button for earlier lines, or their answer comes. */
  private look(pressed?: Element): void {
    const button = earlier();
    const view = button?.closest(".v");
    if (view && (pressed ? pressed === button : button?.disabled)) {
      const { top, bottom } = view.getBoundingClientRect();
      const all = [...view.querySelectorAll(".r")].map((one) => [one, topOf(one)] as const);
      this.read = new Map(all.filter(([, at]) => at > top && at < bottom));
    }
  }
  /** That button is on again, and one goes on reading right where one was. */
  private wrongAbove(): string {
    const ways = [...(this.read ?? [])].flatMap(([one, at]) =>
      isThere(one) ? [Math.round(topOf(one) - at)] : [],
    );
    const by = earlier()?.disabled === false ? ways.find((way) => way !== 0) : undefined;
    return by === undefined ? "" : `a button that is on again has moved all by ${by}`;
  }
  /** Whether somebody begins to type there. The field that they have come from can be empty by now, but it isn't new. */
  private isNew(now: Element): boolean {
    return isBegun(now) && now !== this.last?.from;
  }
  /** The press has emptied the field that somebody has come from: at once, or with an answer right after it. */
  private wrongAfter(now: Element): string {
    const { name = "", time = 0, from, words } = this.last ?? {};
    const isEmptied = !!words && from?.value === "" && isThere(from);
    const isInDialog = now.closest("dialog") !== from?.closest("dialog");
    // After two seconds, it's no answer any more. A busy machine can take that long.
    const isLate = performance.now() - time > 1500;
    const isRight =
      now === from || isInDialog || isLate || (BRINGS.includes(name) && this.isNew(now));
    return isEmptied && !isRight ? "nobody can write the next one" : "";
  }

  // --- what somebody does

  /** They press this, and come from that field. Whatever they press next, they come from here. */
  private pressIt(one: HTMLElement, field: Field | undefined, detail: number): void {
    const [name, time] = [one.textContent ?? "", performance.now()];
    const from = field && isThere(field) ? field : undefined;
    // Whoever uses a screen reader is at the button, whatever has the focus.
    [this.pressed, this.from, this.kept] = [one, undefined, detail > 0 ? active() : undefined];
    this.last = { name, time, from, words: from?.value ?? "" };
    this.look(one);
    one.dispatchEvent(new MouseEvent("click", { ...INIT, detail }));
  }
  private press(): void {
    // Only a few pages have a list, a day, a color, a photo or a slider, so there, these get their turn often.
    const often = <T extends Element>(what: string, one: number): T | undefined =>
      this.pick(
        [...document.querySelectorAll<T>(what)].filter(isThere).filter(() => this.below(one) === 0),
      );
    const list = often<HTMLSelectElement>("select:enabled", 3);
    if (list) {
      this.choose(list);
      return;
    }
    const chosen = often<HTMLInputElement>(CHOSEN.map((one) => `${one}:enabled`).join(), 2);
    if (chosen) {
      this[chosen.type === "range" ? "slide" : "goInto"](chosen);
      return;
    }
    const all = [...document.querySelectorAll<HTMLButtonElement>(`button,${IN_TEXT}`)];
    const one = this.pick(this.near(all.filter(isThere)));
    const [hand, was] = [this.pick(HANDS), active()];
    if (one && hand) {
      const isReader = hand === "reader";
      this.story.push(`press ${nameOf(one)} with a ${hand}${one.disabled ? ", but it's off" : ""}`);
      one.scrollIntoView({ block: "nearest" });
      if (!isReader) {
        this.touch(one, hand);
      }
      if (!one.disabled) {
        this.pressIt(one, isField(was) ? was : undefined, isReader ? 0 : 1);
      }
    }
  }
  /** Every other time, only what stands beside the focus: whoever has typed something mostly presses "Send". */
  private near<T extends Element>(all: readonly T[]): readonly T[] {
    let some: readonly T[] = [];
    for (let box = active().parentElement; box && some.length === 0; box = box.parentElement) {
      some = all.filter((one) => box?.contains(one));
    }
    return this.below(2) === 0 ? all : some;
  }
  /** What a browser does before it calls that a press, and where the focus goes unless somebody holds that back. */
  private touch(one: HTMLButtonElement, hand: (typeof HANDS)[number]): void {
    const [was, isFinger] = [active() as HTMLElement, hand === "finger"];
    const more = { ...INIT, isPrimary: true, pointerType: isFinger ? "touch" : "mouse" };
    const isFree = one.dispatchEvent(new PointerEvent("pointerdown", more));
    // On a button that is off, it tells nobody about the mouse.
    const isLeft = one.disabled ? isFree : one.dispatchEvent(new MouseEvent("mousedown", INIT));
    if (isLeft === (isField(was) && ((isFinger && !isPicked(was)) || one.disabled))) {
      this.wrong = isLeft ? "a press takes the focus from a field" : "a press is held back";
    }
    // Safari gives it to whatever has a number of its own for Tab.
    if (isLeft && (one.disabled || (hand === "Safari's mouse" && !one.hasAttribute("tabindex")))) {
      was.blur();
      this.hasLetGo = one.disabled;
    } else if (isLeft) {
      // It's in sight already. Safari would still scroll there, and only once the press has changed the page.
      one.focus({ preventScroll: true });
    }
    if (!one.disabled) {
      one.dispatchEvent(new MouseEvent("mouseup", INIT));
    }
  }
  /** Tab goes to the next thing on the page, unless a menu knows better. */
  private tab(): void {
    this.story.push(`Tab on ${nameOf(active())}`);
    if (active().dispatchEvent(new KeyboardEvent("keydown", { ...INIT, key: "Tab" }))) {
      const isNext = (one: Element): boolean =>
        (active().compareDocumentPosition(one) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      const all = [...document.querySelectorAll<HTMLElement>(STOPS)].filter(isThere);
      const next = all.find(isNext);
      (next ?? (active() as HTMLElement))[next ? "focus" : "blur"]();
      this.hasLetGo = !next;
    }
  }
  /** Somebody chooses something in a list. The browser opens that itself, so only what comes of it is here. */
  private choose(list: HTMLSelectElement): void {
    const [at, isSafari] = [this.below(list.length - 1) + 1, this.below(3) === 0];
    this.story.push(`choose "${list.options[at]?.text}" in ${nameOf(list)}`);
    list.scrollIntoView({ block: "nearest" });
    const more = { ...INIT, isPrimary: true, pointerType: "mouse" };
    list.dispatchEvent(new PointerEvent("pointerdown", more));
    list.dispatchEvent(new MouseEvent("mousedown", INIT));
    if (isSafari) {
      (active() as HTMLElement).blur();
    } else {
      list.focus({ preventScroll: true });
    }
    // Whoever takes the same one again has chosen nothing.
    if (at !== list.selectedIndex) {
      [this.pressed, this.from, this.kept] = [list, undefined, active()];
      list.selectedIndex = at;
      list.dispatchEvent(new InputEvent("input", { bubbles: true }));
      list.dispatchEvent(new Event("change", { bubbles: true }));
    }
    this.hasLetGo = isSafari;
  }
  /** Somebody pulls the knob of a slider, or moves it with a key. In Safari, the mouse gives that no focus either. */
  private slide(range: HTMLInputElement): void {
    const [hand, most] = [this.pick(HANDS), this.below(4) * 40];
    this.story.push(`slide ${nameOf(range)} by ${most} with a ${hand}`);
    range.scrollIntoView({ block: "nearest" });
    const { left, top } = range.getBoundingClientRect();
    const at = { ...INIT, clientX: left + 5, clientY: top + 5, isPrimary: true };
    const more = { ...at, pointerType: hand === "finger" ? "touch" : "mouse" };
    [this.pressed, this.from, this.kept] = [range, undefined, active()];
    if (hand === "reader") {
      range.focus();
      range.value = `${most}`;
      range.dispatchEvent(new InputEvent("input", { bubbles: true }));
      return;
    }
    range.dispatchEvent(new PointerEvent("pointerdown", more));
    range.dispatchEvent(new MouseEvent("mousedown", at));
    if (hand === "mouse") {
      range.focus({ preventScroll: true });
    } else {
      (active() as HTMLElement).blur();
      this.hasLetGo = true;
    }
    for (const by of [most / 2, most]) {
      range.dispatchEvent(new PointerEvent("pointermove", { ...more, clientX: at.clientX + by }));
    }
    range.dispatchEvent(new PointerEvent("pointerup", more));
  }
  /** Somebody presses into a field, and mostly types there. */
  private goInto(which?: Field): void {
    const all = [...document.querySelectorAll<Field>("input:enabled,textarea")]
      .filter(isField)
      .filter(isThere);
    const one = which ?? this.pick(all);
    if (one) {
      this.story.push(`go into ${nameOf(one)}`);
      const more = { ...INIT, isPrimary: true, pointerType: "mouse" };
      one.dispatchEvent(new PointerEvent("pointerdown", more));
      one.dispatchEvent(new MouseEvent("mousedown", INIT));
      one.focus();
      one.dispatchEvent(new MouseEvent("mouseup", INIT));
      if (this.below(3) > 0) {
        this.type(one);
      }
    }
  }
  private type(field: Field): void {
    if (field instanceof HTMLInputElement && field.type === "file") {
      this.give(field);
    } else if (!field.readOnly) {
      const isMany = field instanceof HTMLTextAreaElement;
      const more = isMany ? ["One\nmore", "One\ntwo\nthree\nfour"] : [];
      const words = isPicked(field)
        ? { date: ["", "2027-03-12", "0202-03-12"], color: ["#2155c4", "#000000"] }[field.type]
        : ["", "x", "Night", ...more];
      field.value = this.pick(words ?? []) as string;
      field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
  }
  /** Somebody chooses a photo there, or drops one on it. */
  private give(field: HTMLInputElement): void {
    const [held, isDropped] = [new DataTransfer(), this.below(2) === 0];
    held.items.add(new File(["a boat"], "boat.png", { type: "image/png" }));
    this.story.push(`${this.story.pop()}, ${isDropped ? "drop" : "choose"} a photo`);
    [this.pressed, this.from, this.kept] = [field, undefined, active()];
    if (isDropped) {
      field.dispatchEvent(new DragEvent("drop", { ...INIT, dataTransfer: held }));
    } else {
      field.files = held.files;
      field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
  }
  private key(): void {
    const now = active();
    const key = this.pick(["Enter", "Escape", "ArrowDown", "x"]) as string;
    this.story.push(`key ${key} on ${nameOf(now)}`);
    this.kept = now;
    const isFree = now.dispatchEvent(new KeyboardEvent("keydown", { ...INIT, key }));
    if (isFree && key === "Enter" && now.matches("button,a[href]")) {
      this.pressIt(now as HTMLElement, this.from, 0);
    } else if (key === "x" && isField(now)) {
      this.type(now);
    }
  }
  /** Somebody else changes something. */
  private other(): void {
    const [id, at, { people }] = [`N${this.below(1000)}`, this.below(6), this];
    const lists = [
      people.filter((_, k) => k !== at),
      [{ id }, ...people].slice(0, 9),
      [...people, { id, draft: id }].slice(-9),
      [...people].reverse(),
      [],
    ];
    const said: readonly Partial<State>[] = [...Array(4)].map(() => ({ gone: this.gone() }));
    const all: readonly Partial<State>[] = [
      ...said,
      ...lists.map((some) => ({ people: some })),
      ...[{ is: "shown" } as const, { is: "changing", draft: id } as const],
      ...[{ news: at < 3 }, { menu: null }, { sure: null }, { isOff: at < 2 }],
      ...[{ step: at % 3 }, { step: 0 }, { things: ["Tea", "Milk"].slice(at % 3) }, { things: [] }],
      // Code takes the place of some buttons, or gives it back. That's so with the next picture.
      ...[{ spots: SPOTS.slice(at % 4) }, { spots: SPOTS.slice(0, at % 4) }],
      { isLinked: at < 3 },
    ];
    // Whoever is at a link mostly has the words around it changed. And a day, a color or a photo goes off, and on again.
    const [isAtLink, isAtDay] = [linkOf(active()) !== undefined, active().closest(PICKS) !== null];
    const own = isAtLink ? said : isAtDay ? [{ isOff: true }, { isOff: false }] : [];
    const change = this.pick(own.length > 0 && this.below(3) > 0 ? own : all);
    this.people = change?.people ?? people;
    this.story.push(`other ${JSON.stringify(change).slice(0, 80)}`);
    app.set(change ?? {});
  }
}

const walk: Walker["walk"] = async ({ from, to, steps, tell }) => {
  const wrong: string[] = [];
  for (let seed = from; seed <= to; seed++) {
    const one = new Walk(seed);
    await soon();
    for (let step = 0; step < steps; step++) {
      const what = await one.step();
      tell?.(`${seed}: ${one.story.at(-1)}`);
      if (what !== "") {
        wrong.push(`${seed}: ${what}. ${one.story.slice(-5).join(" | ")}`);
        break;
      }
    }
  }
  return wrong;
};
Object.assign(window, { walk });
