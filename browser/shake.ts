// Runs in the page of a chat: anything at all happens there, again and again, while somebody scrolls and writes. After each
// time, it looks whether what they saw is still where it was.
import type { Message, Talk } from "./talk";

export interface Shaken {
  /** What went wrong, in words. */
  readonly wrong: readonly string[];
  /** How often a message was compared, and how often one was at the end. */
  readonly compared: number;
  readonly atEnd: number;
  /** And how often one was only a few pixels above that. */
  readonly nearEnd: number;
}
type Say = (what: string) => void;
export type Shaking = Window & { shake: (times: number, seed: number) => Promise<Shaken> };

/** Whoever is so close to the end, and rests, is there. */
const NEAR = 24;
const wait = async (frames: number): Promise<void> => {
  for (let left = frames; left > 0; left--) {
    await new Promise((then) => {
      requestAnimationFrame(() => setTimeout(then));
    });
  }
};
class Shaker {
  private readonly page = window as unknown as Talk;
  private readonly app = document.getElementById("app") as HTMLElement;
  private readonly view = this.app.querySelector(".v") as HTMLElement;
  private readonly wrong: string[] = [];
  private compared = 0;
  private atEnd = 0;
  private nearEnd = 0;
  private all: readonly Message[] = [];
  /** Below all others, those that the server doesn't have yet. */
  private coming: readonly Message[] = [];
  private state: number;
  constructor(seed: number) {
    this.state = seed;
  }
  private upTo(most: number): number {
    this.state = (Math.imul(this.state, 1_103_515_245) + 12_345) & 0x7f_ff_ff_ff;
    return Math.floor((this.state / 0x80_00_00_00) * most);
  }

  // --- what happens

  private put(messages: readonly Message[], coming = this.coming): void {
    [this.all, this.coming] = [messages, coming];
    this.page.set(() => ({ messages, coming, older: 0 }));
  }
  private get next(): number {
    return Math.max(0, ...[...this.all, ...this.coming].map(({ id }) => id)) + 1;
  }
  private words(id: number): string {
    return `#${id} ${"and so on ".repeat(this.upTo(24))}`;
  }
  private fresh(from: number, count: number): readonly Message[] {
    return Array.from({ length: count }, (_, k) => {
      const id = from + k;
      return { id, says: this.words(id), ...(this.upTo(3) > 0 && { who: "Ben" }) };
    });
  }
  private remove(gone: readonly (number | undefined)[]): readonly (number | undefined)[] {
    this.put(this.all.filter(({ id }) => !gone.includes(id)));
    return gone;
  }
  /** Somebody writes a bit more, or something else. With that, the field below the list gets higher or lower. */
  private write(): void {
    const field = this.app.querySelector("textarea") as HTMLTextAreaElement;
    field.focus({ preventScroll: true });
    if (this.upTo(3) === 0) {
      field.select();
    }
    const words = "\n".repeat(this.upTo(4)) + "and so on ".repeat(this.upTo(9));
    // For a key, a browser says so before.
    field.dispatchEvent(new InputEvent("beforeinput", { bubbles: true }));
    document.execCommand(words === "" ? "delete" : "insertText", false, words);
  }
  /** Each does something, and says which messages are others now, or gone. */
  private readonly deeds: readonly (() => readonly (number | undefined)[])[] = [
    () => {
      const { all, coming, next } = this;
      this.put([...all, ...this.fresh(next, 1 + this.upTo(2))]);
      // Between the last one and those that wait.
      return coming.length > 0 ? [all.at(-1)?.id] : [];
    },
    // Somebody sends one, and the server has one of those that wait. When it isn't the first, it goes past the others.
    () => {
      const { all, coming, next } = this;
      this.put(all, [...coming, { id: next, says: this.words(next) }]);
      return [];
    },
    () => {
      const { all, coming } = this;
      const at = this.upTo(coming.length);
      this.put(
        [...all, ...coming.slice(at, at + 1)],
        coming.filter((_, k) => k !== at),
      );
      return at > 0 ? coming.map(({ id }) => id) : [];
    },
    () => {
      const count = 1 + this.upTo(3);
      this.put([...this.fresh((this.all[0]?.id ?? 0) - count, count), ...this.all]);
      return [];
    },
    () => {
      const count = this.all.length > 40 ? 1 + this.upTo(3) : 0;
      return this.remove(this.all.slice(0, count).map(({ id }) => id));
    },
    () => this.remove([this.all.at(-1)?.id]),
    // Somebody was typing there, and now it's their message, exactly as high.
    () => {
      const { all, next } = this;
      const last = all.at(-1);
      const says = (last?.says ?? "").replace(/^#-?\d+/, `#${next}`);
      this.put([...all.slice(0, -1), { ...last, id: next, says }]);
      return [last?.id];
    },
    () => this.remove([this.all[this.upTo(this.all.length)]?.id]),
    () => {
      const some = [this.all[this.upTo(this.all.length)], this.all.at(-1 - this.upTo(3))];
      const ids = some.map((one) => one?.id);
      this.put(
        this.all.map((one) => (ids.includes(one.id) ? { ...one, says: this.words(one.id) } : one)),
      );
      return ids;
    },
    () => {
      this.write();
      return [];
    },
    // The keyboard of a phone comes up, or goes.
    () => {
      this.app.style.height = `${400 + this.upTo(440)}px`;
      return [];
    },
  ];
  /** Two things can happen before the next picture. */
  private act(deed: number): readonly (number | undefined)[] {
    if (this.upTo(4) === 0) {
      this.write();
    }
    return this.deeds[deed]?.() ?? [];
  }
  private async scroll(): Promise<void> {
    const { view, long } = this;
    const now = view.scrollTop;
    const to = [0, 0, -long, -this.upTo(long), now - 90, now + 60, -2 - this.upTo(NEAR - 2)];
    view.scrollTop = to[this.upTo(to.length)] ?? 0;
    await wait(2);
  }

  // --- what one sees

  private get long(): number {
    return this.view.scrollHeight - this.view.clientHeight;
  }
  /**
   * The messages of which one sees at least a part, by their numbers, and where each begins. Some can still be on their way
   * from the time before. But the element around each of them is where it goes, and nobody may push that.
   */
  private seen(isAll = false): ReadonlyMap<number, number> {
    const { top, bottom } = this.view.getBoundingClientRect();
    const rows = [...this.view.querySelectorAll(".r")].flatMap((row) => {
      const rect = row.getBoundingClientRect();
      const id = Number(/#(-?\d+)/.exec(row.textContent ?? "")?.[1]);
      const isSeen = rect.bottom > top + 1 && rect.top < bottom - 1;
      return isSeen || isAll ? [[id, rect.top - top] as const] : [];
    });
    return new Map(rows);
  }
  private async once(time: number): Promise<void> {
    if (this.upTo(3) === 0) {
      await this.scroll();
    }
    const deed = this.upTo(this.deeds.length);
    const from = this.view.scrollTop;
    // One pixel above it is the end itself: some browsers get no further.
    const isNear = from < -1.5 && from >= -NEAR;
    // Nobody says before that the room gets another size. So the page has to have come to rest. And whoever still scrolls is on
    // their way to somewhere else, and not at the end.
    const long = isNear ? 260 : deed === this.deeds.length - 1 ? 180 : 0;
    if (long > 0) {
      await new Promise((then) => {
        setTimeout(then, long);
      });
    }
    const [before, known] = [this.seen(), new Set(this.ids)];
    const others = this.act(deed);
    await wait(2);
    const say: Say = (what) => {
      this.wrong.push(`${time}, deed ${deed}: ${what}`);
    };
    if (from > -1) {
      this.lookAtEnd(say);
    } else if (isNear) {
      this.lookNearEnd(from, known, say);
    } else {
      this.lookElsewhere(before, others, say);
    }
  }
  private get ids(): readonly number[] {
    return [...this.all, ...this.coming].map(({ id }) => id);
  }
  private lookAtEnd(say: Say): void {
    this.atEnd++;
    const [now, last] = [this.view.scrollTop, [...this.seen().keys()].at(-1)];
    if (now <= -1 || last !== this.ids.at(-1)) {
      say(`it's at ${now}, and one sees ${last} last`);
    }
  }
  /** One never gets further away from there. And whoever has something new there sees all of it. */
  private lookNearEnd(from: number, known: ReadonlySet<number>, say: Say): void {
    this.nearEnd++;
    const [now, last = 0] = [this.view.scrollTop, this.ids.at(-1)];
    if (now < from - 0.6 || (now <= -1 && !known.has(last))) {
      say(`it was ${-from} above the end, and is ${-now} above it, with ${last} as the last one`);
    }
  }
  private lookElsewhere(
    before: ReadonlyMap<number, number>,
    others: readonly (number | undefined)[],
    say: Say,
  ): void {
    const [now, after] = [this.view.scrollTop, this.seen(true)];
    if (now > -1 || now < 1 - this.long) {
      // There isn't enough left, so it can't go any further.
      return;
    }
    // All that stands below the last one of the others is where it was.
    const ids = [...before.keys()];
    const last = Math.max(-1, ...others.map((id) => ids.indexOf(id ?? Number.NaN)));
    for (const id of ids.slice(last + 1)) {
      const [was = 0, is = Number.NaN] = [before.get(id), after.get(id)];
      this.compared++;
      if (!(Math.abs(is - was) < 0.6)) {
        say(`${id} was at ${was}, and is at ${is}`);
      }
    }
  }
  async run(times: number): Promise<Shaken> {
    this.put(this.fresh(1, 60));
    await wait(3);
    for (let time = 0; time < times; time++) {
      await this.once(time);
    }
    this.app.style.height = "";
    this.view.scrollTop = -777;
    // The browser lays the name of a box over the ring around the focus, and in the engine's picture it can't.
    (document.activeElement as HTMLElement).blur();
    await wait(3);
    const { wrong, compared, atEnd, nearEnd } = this;
    return { wrong, compared, atEnd, nearEnd };
  }
}
Object.assign(window, { shake: (times: number, seed: number) => new Shaker(seed).run(times) });
