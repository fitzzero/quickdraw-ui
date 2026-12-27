// The threads beside a drawing, as a server keeps them: who says what, what they point at, and in which order that
// came. A board without a server has its talk here, and so do the demos and the tests.
import type { Room } from "#board/room";
import { firstWords } from "#board/says";
import { followStep, type Spot } from "#board/since";
import type { Hand, Pin, Talk, Thread, Who, Word } from "#board/wire";
import { entryAt } from "#bones/address";

/** So many words of a thread come first. */
const LAST = 200;
type Sending = Parameters<Talk["say"]>[0];

interface Kept {
  readonly id: string;
  title: string;
  readonly by: Who;
  readonly with: Who | undefined;
  /**
   * Where each pin is, by its number. One whose box is gone remembers which stroke removed it, so only undoing that
   * stroke brings the pin back.
   */
  pins: readonly ({ readonly n: number } & Spot)[];
  isDone: boolean;
  readonly words: Word[];
}

type PinRoom = Pick<Room, "n" | "tree" | "since"> & Partial<Pick<Room, "follow">>;

export class TalkRoom {
  private readonly room: PinRoom;
  private readonly now: () => number;
  /** The one with the newest word stands last. */
  private readonly all = new Map<string, Kept>();
  private readonly ears = new Set<(threads: readonly Thread[]) => void>();
  /** Whoever has a thread open, by its id. */
  private readonly open = new Map<string, Set<(words: readonly Word[]) => void>>();
  /** The agents that are here, by their page. */
  private readonly agents = new Map<string, Who>();
  /** The last stroke that the pins have followed, and where everybody knows them to be. */
  private n: number;
  private told = "[]";

  /** `now` is the clock, in milliseconds since 1970. */
  constructor(room: PinRoom, now: () => number) {
    [this.room, this.now, this.n] = [room, now, room.n];
  }
  /** The talk as somebody has it who is here. */
  seat(who: Who): Talk {
    return {
      threads: (heard) => {
        this.ears.add(heard);
        heard(this.threads);
        return () => {
          this.ears.delete(heard);
        };
      },
      words: (thread, heard) => {
        const ears = this.open.get(thread) ?? new Set();
        this.open.set(thread, ears.add(heard));
        heard(this.all.get(thread)?.words.slice(-LAST) ?? []);
        return () => {
          ears.delete(heard);
        };
      },
      say: (word) => {
        this.say(who, word);
        return Promise.resolve();
      },
      change: (thread, to) => {
        this.change(thread, to);
        return Promise.resolve();
      },
    };
  }
  /** The one with the newest word comes first. */
  get threads(): readonly Thread[] {
    return [...this.all.values()].map((one) => this.shown(one)).reverse();
  }
  private shown({ id, title, by, with: agent, pins, isDone, words }: Kept): Thread {
    const last = words.at(-1);
    return {
      ...{ id, title, by },
      ...(agent && { with: agent }),
      pins: pins.map(
        (pin): Pin => ("on" in pin && this.has(pin.on) ? { n: pin.n, on: pin.on } : { n: pin.n }),
      ),
      ...(isDone && { isDone }),
      count: words.length,
      ...(last && { last }),
    };
  }
  private has(path: string): boolean {
    return entryAt(this.room.tree, path) !== undefined;
  }

  /** Somebody says something. Only an agent `asks`. */
  say(by: Who, { id, thread, says, on = [], asks }: Sending & { readonly asks?: boolean }): void {
    const kept = this.all.get(thread) ?? this.begin(thread, says, by);
    if (kept.words.some((word) => word.id === id)) {
      return;
    }
    const pins = on.map((path) => this.pin(kept, path));
    const word: Word = {
      ...{ id, thread, by, says, pins: [...new Set(pins)] },
      ...(asks && by.isAgent && { asks }),
      when: this.now(),
    };
    kept.words.push(word);
    // Whoever says something more isn't done with it.
    kept.isDone = false;
    this.all.delete(thread);
    this.all.set(thread, kept);
    this.tell();
    [...(this.open.get(thread) ?? [])].forEach((heard) => heard([word]));
  }
  private begin(id: string, says: string, by: Who): Kept {
    const kept: Kept = {
      ...{ id, title: firstWords(says), by, isDone: false },
      with: by.isAgent ? by : [...this.agents.values()].at(-1),
      ...{ pins: [], words: [] },
    };
    this.all.set(id, kept);
    return kept;
  }
  /** The number of this box in a thread. It's the same one when somebody points at it again. */
  private pin(kept: Kept, path: string): number {
    const known = kept.pins.find((one) => "on" in one && one.on === path);
    const n = known?.n ?? kept.pins.length + 1;
    const spot: Spot = this.has(path) ? { on: path } : { box: path, part: "" };
    kept.pins = known ? kept.pins : [...kept.pins, { n, ...spot }];
    return n;
  }
  change(thread: string, { title, isDone }: Parameters<Talk["change"]>[1]): void {
    const kept = this.all.get(thread);
    if (kept) {
      kept.title = title?.trim() || kept.title;
      kept.isDone = isDone ?? kept.isDone;
      this.tell();
    }
  }
  /** An agent is here as long as its hand says something. */
  hold(hand: Hand, by: Who, page: string): void {
    this.agents.delete(page);
    if (by.isAgent && Object.keys(hand).length > 0) {
      this.agents.set(page, by);
    }
  }
  /** Somebody has drawn. The pins go along with their boxes. */
  follow(): void {
    const { room } = this;
    const follow = room.follow?.bind(room);
    if (follow) {
      for (const kept of this.all.values()) {
        kept.pins = kept.pins.map(({ n, ...spot }) => ({ n, ...follow(spot, this.n) }));
      }
    } else {
      for (const { stroke, did, moved } of room.since(this.n)) {
        const step = {
          id: stroke.id,
          ...(stroke.undoes !== undefined && { undoes: stroke.undoes }),
          did,
          moved,
        };
        for (const kept of this.all.values()) {
          kept.pins = kept.pins.map(({ n, ...spot }) => ({ n, ...followStep(spot, step) }));
        }
      }
    }
    this.n = room.n;
    // Some can have gone, or can be back.
    if (whereAre(this.threads) !== this.told) {
      this.tell();
    }
  }
  private tell(): void {
    const { threads } = this;
    this.told = whereAre(threads);
    [...this.ears].forEach((heard) => heard(threads));
  }
}
const whereAre = (threads: readonly Thread[]): string =>
  JSON.stringify(threads.map(({ pins }) => pins));
