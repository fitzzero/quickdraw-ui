// What somebody hasn't read yet, in each thread. That's nobody else's matter, so their own browser keeps it.
import type { Thread } from "#board/wire";

/** So many threads are remembered, of all boards together. */
const MOST = 1000;

/** An agent has asked, and nobody has said anything after that. */
export const waits = ({ last, isDone }: Thread): boolean => last?.asks === true && !isDone;

export class Reads {
  /** How many words of each thread somebody has read. The one that they have read last stands last. */
  private readonly seen: Map<string, number>;
  private readonly keep: (kept: string) => void;
  private hasCome = false;

  /** `kept` is what `keep` got last time, if there was one. */
  constructor(kept: string | null, keep: (kept: string) => void) {
    this.seen = new Map(readKept(kept));
    this.keep = keep;
  }
  /**
   * Hears about all threads. Whoever comes to a board for the first time hasn't missed anything. But whatever waits
   * for an answer is new to them, too.
   */
  hear(threads: readonly Thread[]): void {
    const isFirst = !this.hasCome && !threads.some(({ id }) => this.seen.has(id));
    this.hasCome = true;
    for (const one of threads.filter(({ id }) => !this.seen.has(id))) {
      this.seen.set(one.id, isFirst ? one.count - (waits(one) ? 1 : 0) : 0);
    }
  }
  /** How many words are new in this thread. */
  newIn({ id, count }: Thread): number {
    return Math.max(0, count - (this.seen.get(id) ?? 0));
  }
  /** Somebody has seen all of it. */
  read({ id, count }: Thread): void {
    if (this.seen.get(id) === count) {
      return;
    }
    this.seen.delete(id);
    this.seen.set(id, count);
    this.keep(JSON.stringify([...this.seen].slice(-MOST)));
  }
}
function readKept(kept: string | null): readonly (readonly [string, number])[] {
  try {
    const all = JSON.parse(kept ?? "[]") as unknown;
    return Array.isArray(all) ? all.filter(isPair) : [];
  } catch {
    // Something else has written there.
    return [];
  }
}
const isPair = (one: unknown): one is readonly [string, number] =>
  Array.isArray(one) && typeof one[0] === "string" && typeof one[1] === "number";
