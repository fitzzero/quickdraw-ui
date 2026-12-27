// The words of one thread, as one window knows them: those that the server has, and one's own from the moment that
// somebody has said them.
import type { Talk, Who, Word } from "#board/wire";

/** A word on its way to the server. */
export type Sending = Parameters<Talk["say"]>[0];
/** A word as one sees it. */
export interface Said {
  readonly id: string;
  readonly says: string;
  /** The server says who it was. Until then it's one's own. */
  readonly by?: Who;
  readonly when?: number;
  /** What it points at, by the numbers in its thread. */
  readonly pins: readonly number[];
  /** The same by their addresses, until the server has given them numbers. */
  readonly on: readonly string[];
  readonly asks?: true;
  /** It's on its way, or it hasn't arrived. */
  readonly state?: "goes" | "lost";
}

export class Saids {
  private there: readonly Said[] = [];
  /** One's own words that aren't there yet. Nobody knows what comes before them, so they stand at the end. */
  private mine: readonly Said[] = [];

  /** The oldest first. */
  get all(): readonly Said[] {
    return [...this.there, ...this.mine];
  }
  /** Those that somebody has to send once more. */
  get lost(): readonly Said[] {
    return this.mine.filter(({ state }) => state === "lost");
  }
  /** What the server has. A word that is there already stays in its place. */
  hear(words: readonly Word[]): void {
    const heard = words.map(({ thread: _thread, ...word }): Said => ({ ...word, on: [] }));
    const byId = new Map(heard.map((one) => [one.id, one]));
    const known = this.there.map((one) => byId.get(one.id) ?? one);
    const isKnown = new Set(known.map(({ id }) => id));
    this.there = [...known, ...heard.filter(({ id }) => !isKnown.has(id))];
    this.mine = this.mine.filter(({ id }) => !byId.has(id));
  }
  /** One says something oneself, or once more what hasn't arrived. */
  say({ id, says, on = [] }: Sending): void {
    const said: Said = { id, says, on, pins: [], state: "goes" };
    const isAgain = this.mine.some((one) => one.id === id);
    this.mine = isAgain
      ? this.mine.map((one) => (one.id === id ? said : one))
      : [...this.mine, said];
  }
  /** It has arrived, or it hasn't. The word itself can have come before that, and then nothing is left to do. */
  end(id: string, hasArrived: boolean): void {
    const ended = ({ state: _state, ...said }: Said): Said =>
      hasArrived ? said : { ...said, state: "lost" };
    this.mine = this.mine.map((one) => (one.id === id ? ended(one) : one));
  }
  /** Boxes can have other addresses now. */
  follow(to: (path: string) => string): void {
    this.mine = this.mine.map((one) => ({ ...one, on: one.on.map(to) }));
  }
}
