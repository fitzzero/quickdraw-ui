// Goes through the app of onward.spec.ts at random: somebody presses, types and uses keys, while others change the page and
// answers come late. It runs in the page itself, so many steps take no longer than a few from outside.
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
/** Only the element that has the focus can have any of this. */
const LENT = '[style*="outline"],[tabindex="-1"]:not(.v,dialog,[data-press])';
/** These bring a field, and nobody has to press anything else to type into it. */
const BRINGS = ["Edit", "Rename", "Add", "Add one", "Write"];

/** The browser has done all that it does by itself, but hasn't drawn yet. */
const soon = (): Promise<unknown> =>
  new Promise((then) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = then;
    port2.postMessage(0);
  });
const picture = (): Promise<unknown> => new Promise(requestAnimationFrame).then(soon);

const isField = (one: unknown): one is HTMLInputElement | HTMLTextAreaElement =>
  one instanceof HTMLInputElement || one instanceof HTMLTextAreaElement;
/** Whether it's a field, and one begins there as one should: with all words marked, or behind many lines. */
const isBegun = (one: Element): boolean =>
  isField(one) &&
  one.selectionStart === (one instanceof HTMLInputElement ? 0 : one.value.length) &&
  one.selectionEnd === one.value.length;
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

class Walk {
  /** What has happened so far. */
  readonly story: string[] = [];
  private people: State["people"] = [..."ABCDEF"].map((id) => ({ id }));
  private last: number;
  /** What somebody has pressed with this step. */
  private pressed: Element | undefined;
  constructor(seed: number) {
    this.last = seed * 7919;
    app.answers.splice(0);
    app.after = this.below(3) === 0 ? Infinity : 0;
    app.set({
      ...{ is: "shown", draft: "", why: "", people: this.people, menu: null, sure: null },
      ...{ news: false, thanks: false, step: 0, things: [], isWriting: false, canStop: false },
      say: "",
      ...{ closesLast: this.below(2) === 0, listens: this.below(2) === 0, isOff: false },
    });
  }
  /** A whole number below that. */
  private below(most: number): number {
    this.last = (Math.imul(this.last ^ (this.last >>> 15), 1 | this.last) + 0x6d2b79f5) | 0;
    return ((this.last ^ (this.last >>> 13)) >>> 0) % most;
  }
  private pick<T>(all: readonly T[]): T | undefined {
    return all[this.below(all.length)];
  }

  /** Says what is wrong after it. */
  async step(): Promise<string> {
    const had = active() !== document.body;
    this.pressed = undefined;
    const what = this.below(9);
    // Nobody presses anything that they haven't seen yet. What others do comes at any moment.
    await (what < 6 ? picture() : undefined);
    if (what < 4) {
      this.press();
    } else if (what < 6) {
      this.key();
    } else if (what < 7) {
      this.story.push(`one of ${app.answers.length} answers`);
      app.answers.shift()?.();
    } else {
      this.other();
    }
    await soon();
    const now = active();
    this.story.push(`${this.story.pop()} → ${nameOf(now)}`);
    return this.wrongAt(now, had);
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
    return brings && !isBegun(now) ? "nobody can type" : "";
  }

  // --- what somebody does

  private press(): void {
    const all = [...document.querySelectorAll<HTMLElement>("button:enabled")].filter(isThere);
    const one = this.pick(all);
    if (!one) {
      return;
    }
    this.pressed = one;
    this.story.push(`press ${nameOf(one)}`);
    one.scrollIntoView({ block: "nearest" });
    const say = (name: string): boolean =>
      one.dispatchEvent(new MouseEvent(name, { bubbles: true, composed: true }));
    say("pointerdown");
    say("mousedown");
    // In Safari, a button that somebody presses has no focus.
    if (this.below(3) === 0) {
      (active() as HTMLElement).blur();
    } else {
      one.focus();
    }
    say("mouseup");
    one.click();
  }
  private key(): void {
    const now = active();
    const key = this.pick(["Enter", "Escape", "ArrowDown", "x"]) as string;
    this.story.push(`key ${key} on ${nameOf(now)}`);
    const init = { key, bubbles: true, cancelable: true, composed: true };
    const isFree = now.dispatchEvent(new KeyboardEvent("keydown", init));
    if (isFree && key === "Enter" && now instanceof HTMLButtonElement) {
      this.pressed = now;
      now.click();
    } else if (key === "x" && isField(now) && !now.readOnly) {
      const many = now instanceof HTMLTextAreaElement ? ["One\nmore", "One\ntwo\nthree\nfour"] : [];
      now.value = this.pick(["", "x", "Night", ...many]) as string;
      now.dispatchEvent(new InputEvent("input", { bubbles: true }));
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
    const change = this.pick<Partial<State>>([
      ...lists.map((all) => ({ people: all })),
      ...[{ is: "shown" } as const, { is: "changing", draft: id } as const],
      ...[{ news: at < 3 }, { menu: null }, { sure: null }, { isOff: at < 2 }],
      ...[{ step: at % 3 }, { step: 0 }, { things: ["Tea", "Milk"].slice(at % 3) }, { things: [] }],
    ]);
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
