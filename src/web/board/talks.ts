// The threads of a board as this window knows them: what the server has said, one's own words on their way there, what
// somebody is about to say in each of them, and what they haven't read.
import { Reads, waits } from "#board/reads";
import { type Said, Saids, type Sending } from "#board/said";
import { firstWords, MOST_PINS } from "#board/says";
import type { Follow } from "#board/strokes";
import { keyOf } from "#board/whereabouts";
import type { Hand, Stroke, Talk, Thread, Who, Wire } from "#board/wire";
import { Busy } from "#web/board/busy";

/** What somebody is about to say, and the boxes that it points at. */
export interface Draft {
  readonly says: string;
  readonly on: readonly string[];
}
const NOTHING: Draft = { says: "", on: [] };
/** Nobody has said yet who one is oneself. */
const YOU: Who = { id: "", name: "You" };
/** Where this browser keeps what somebody has read. */
const KEPT = "quickdraw-threads";

export interface Heard {
  /** Whether this box or page is there. */
  readonly has: (path: string) => boolean;
  /** Something is different now. */
  readonly change: () => void;
  /** An agent asks something. */
  readonly asks: (thread: Thread) => void;
}
const isSame = (one: Who | undefined, two: Who | undefined): boolean =>
  one !== undefined && two !== undefined && keyOf(one) === keyOf(two);

export class Talks {
  /** The one that is open. Without it, whoever writes begins a new one. */
  at: string | undefined;
  /** Who one is oneself, once the server has said so. */
  me = YOU;
  private readonly talk: Talk;
  private readonly page: string;
  private readonly heard: Heard;
  private readonly busy: Busy;
  private readonly reads = new Reads(readKept(), keep);
  private there: readonly Thread[] = [];
  private hasCome = false;
  private readonly saids = new Map<string, Saids>();
  /** By the thread. What isn't in one yet has no name. */
  private readonly drafts = new Map<string, Draft>();
  /** The thread whose words come right now, and what ends that. */
  private follows: { readonly thread: string; readonly leave: () => void } | undefined;
  private readonly leave: () => void;
  private count = 0;

  constructor({ page, talk }: Pick<Wire, "page"> & { readonly talk: Talk }, heard: Heard) {
    [this.page, this.talk, this.heard] = [page, talk, heard];
    this.busy = new Busy(heard.change);
    this.leave = talk.threads((threads) => this.hear(threads));
  }

  // --- what is there

  /** Those that aren't there yet stand first, then the one with the newest word. */
  get all(): readonly Thread[] {
    const known = new Set(this.there.map(({ id }) => id));
    const own = [...this.saids].filter(([id, { all }]) => !known.has(id) && all.length > 0);
    const begun = own.map(
      ([id, { all }]): Thread => ({
        ...{ id, title: firstWords(all[0]?.says ?? ""), by: this.me, pins: [], count: 0 },
      }),
    );
    return [...begun.reverse(), ...this.there];
  }
  /** The one that is open. */
  get thread(): Thread | undefined {
    return this.at === undefined ? undefined : this.all.find(({ id }) => id === this.at);
  }
  /** Its words. Until they have come, there's the newest one. */
  get words(): readonly Said[] {
    const { me } = this;
    const { last } = this.thread ?? {};
    const all = this.saids.get(this.at ?? "")?.all ?? [];
    const words = all.length === 0 && last ? [{ ...last, on: [] }] : all;
    return words.map((one) => (one.by || me === YOU ? one : { ...one, by: me }));
  }
  /** Whether an agent has asked something there, and nobody has answered yet. */
  isWaiting(thread: string): boolean {
    return this.there.some((one) => one.id === thread && waits(one));
  }
  /** What the agent does whose matter this is. With several of them, it's the one that waits for it. */
  doing({ id, with: agent }: Thread): string | undefined {
    const own = this.there.filter((one) => !one.isDone && isSame(one.with, agent));
    const its = own.find(({ last }) => !isSame(last?.by, agent)) ?? own[0];
    const does = agent && this.busy.of(agent);
    return does && its?.id === id ? `${agent.name} ${does}` : undefined;
  }
  isMe(who: Who | undefined): boolean {
    return isSame(who, this.me);
  }
  /** How many words one hasn't read in there. */
  newIn(thread: Thread): number {
    return this.isMe(thread.last?.by) ? 0 : this.reads.newIn(thread);
  }
  /** Somebody looks at the open one. */
  read(): void {
    const { thread } = this;
    if (thread && this.there.includes(thread)) {
      this.reads.read(thread);
    }
  }

  // --- what comes

  private hear(threads: readonly Thread[]): void {
    const before = new Map(this.there.map(({ id, last }) => [id, last?.id]));
    this.there = threads;
    this.reads.hear(threads);
    const news = threads.filter(({ id, last }) => last && before.get(id) !== last.id);
    for (const one of this.hasCome ? news : []) {
      const { with: agent, last } = one;
      if (agent && isSame(last?.by, agent)) {
        this.busy.answer(agent);
      } else if (agent) {
        this.busy.ask(agent);
      }
      if (waits(one)) {
        this.heard.asks(one);
      }
    }
    this.hasCome = true;
    this.listen();
    this.heard.change();
  }
  /** Hears the words of the open thread, as soon as the server knows it. */
  private listen(): void {
    const { at, talk, follows } = this;
    if (follows?.thread === at) {
      return;
    }
    follows?.leave();
    this.follows = undefined;
    if (at !== undefined && this.there.some(({ id }) => id === at)) {
      const saids = this.saidsOf(at);
      const leave = talk.words(at, (words) => {
        const own = words.find(({ id }) => id.startsWith(`${this.page}:`));
        this.me = own?.by ?? this.me;
        saids.hear(words);
        this.heard.change();
      });
      this.follows = { thread: at, leave };
    }
  }
  private saidsOf(thread: string): Saids {
    const saids = this.saids.get(thread) ?? new Saids();
    this.saids.set(thread, saids);
    return saids;
  }
  hand(by: Who, hand: Hand): void {
    this.busy.hear(by, hand);
  }
  drew(stroke: Stroke): void {
    this.busy.drew(stroke);
  }
  /** Boxes can have other addresses now. The server says the same a moment later. */
  follow(to: Follow): void {
    this.there = this.there.map((one) => ({
      ...one,
      pins: one.pins.map((pin) => (pin.on === undefined ? pin : { ...pin, on: to(pin.on) })),
    }));
    this.saids.forEach((one) => one.follow(to));
    for (const [thread, { says, on }] of this.drafts) {
      this.drafts.set(thread, { says, on: on.map(to) });
    }
  }

  // --- what one does

  /** Opens a thread, or none. What somebody has begun to write stays where it was, but pins alone say nothing. */
  open(thread?: string): void {
    if (this.written.says.trim() === "") {
      this.drafts.delete(this.at ?? "");
    }
    this.at = thread;
    this.listen();
  }
  /** A box that has gone isn't in it. But one that comes back is. */
  get draft(): Draft {
    const { says, on } = this.written;
    return { says, on: on.filter((path) => this.heard.has(path)) };
  }
  private get written(): Draft {
    return this.drafts.get(this.at ?? "") ?? NOTHING;
  }
  /** What somebody writes in the open thread now. */
  write(draft: Partial<Draft>): void {
    this.drafts.set(this.at ?? "", { ...this.written, ...draft });
  }
  /** Points at this box, or doesn't any more. */
  point(path: string, isKept = false): void {
    const { on } = this.written;
    if (!on.includes(path)) {
      this.write({ on: [...on, path].slice(0, MOST_PINS) });
    } else if (!isKept) {
      this.write({ on: on.filter((one) => one !== path) });
    }
  }
  /** Says what somebody has written. Without a thread, that begins one. */
  send(): void {
    const { says, on } = this.draft;
    if (says.trim() !== "") {
      const thread = this.at ?? this.newId();
      this.drafts.delete(this.at ?? "");
      this.at = thread;
      const id = this.newId();
      void this.say({ id, thread, says: says.trim(), ...(on.length > 0 && { on }) });
    }
  }
  /** Once more what hasn't arrived. */
  again(id: string): void {
    const { at, words } = this;
    const lost = words.find((one) => one.id === id);
    if (at !== undefined && lost) {
      const { says, on } = lost;
      void this.say({ id, thread: at, says, ...(on.length > 0 && { on }) });
    }
  }
  private async say(word: Sending): Promise<void> {
    const saids = this.saidsOf(word.thread);
    const agent = this.there.find(({ id }) => id === word.thread)?.with;
    saids.say(word);
    if (agent) {
      this.busy.ask(agent);
    }
    this.heard.change();
    try {
      await this.talk.say(word);
      saids.end(word.id, true);
    } catch {
      saids.end(word.id, false);
      if (agent) {
        this.busy.answer(agent);
      }
    }
    this.heard.change();
  }
  /** Gives the open thread another name, or says that it's done. Says whether that has arrived. */
  async change(to: Parameters<Talk["change"]>[1]): Promise<boolean> {
    try {
      await this.talk.change(this.at ?? "", to);
      return true;
    } catch {
      return false;
    }
  }
  /** No other page gives anything the same one. */
  private newId(): string {
    return `${this.page}:${Date.now().toString(36)}${(this.count++).toString(36)}`;
  }
  close(): void {
    this.leave();
    this.follows?.leave();
    this.busy.close();
  }
}
/** Some browsers keep nothing for some pages. Then nobody remembers it. */
function readKept(): string | null {
  try {
    return localStorage.getItem(KEPT);
  } catch {
    return null;
  }
}
function keep(kept: string): void {
  try {
    localStorage.setItem(KEPT, kept);
  } catch {
    // It's only about what is new to them.
  }
}
