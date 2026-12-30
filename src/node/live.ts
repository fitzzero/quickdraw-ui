// An app as its code is right now. While somebody writes, this knows what is in the last build that went well, why there's none after it,
// and who waits for the next one. It knows neither esbuild nor a server, so a test can be all of them.
import { statSync } from "node:fs";

/** Some editors write a file in several steps, and git writes many. So it waits until nothing has come for a moment, in milliseconds. */
export const MOMENT = 5;
/** So long nobody can have meant that a file is empty. */
const EMPTY = 1000;
const moment = (): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, MOMENT);
  });
/**
 * Most editors empty a file, and then they write it. On a busy computer, a while can pass in between. esbuild finds no mistake in an
 * empty file, and a page would miss all that stands in there otherwise.
 */
export function isHalfWritten(file: string): boolean {
  const found = statSync(file, { throwIfNoEntry: false });
  return found?.isFile() === true && found.size === 0 && Date.now() - found.mtimeMs < EMPTY;
}

/** Who makes a build, what somebody says about a mistake in it, and whether somebody is just writing a file. */
export interface Making<T> {
  readonly make: () => Promise<T>;
  readonly whyOf: (error: unknown, saved: string) => string;
  readonly isHalf: (file: string) => boolean;
}
export class Live<T> {
  /** The last build that went well. */
  last: T | undefined;
  /** Why there's nothing newer, in one line. */
  mistake: string | undefined;
  private readonly making: Making<T>;
  /** How often somebody has saved something, and how much of that is in the last build. */
  private saves = 1;
  private done = 0;
  /** What somebody has saved since the last one that went well. */
  private readonly files = new Set<string>();
  private building: Promise<void> | undefined;
  private readonly waiting = new Set<() => void>();

  constructor(making: Making<T>) {
    this.making = making;
  }
  get saved(): string {
    return [...this.files].join(", ");
  }
  /** Somebody has a page open, and looks at it. */
  get isOpen(): boolean {
    return this.waiting.size > 0;
  }
  /** Somebody has saved this file. */
  save(file: string): void {
    if (this.done === this.saves && this.mistake === undefined) {
      this.files.clear();
    }
    this.files.add(file);
    this.saves += 1;
  }
  /**
   * Comes back once all that somebody has saved is in a build, or there's a mistake in it. So whoever loads a page in the middle of that
   * waits, too, and never gets the half of it.
   */
  async now(): Promise<void> {
    while (this.done !== this.saves) {
      this.building ??= this.build().finally(() => {
        this.building = undefined;
      });
      await this.building;
    }
  }
  private async build(): Promise<void> {
    const { make, whyOf, isHalf } = this.making;
    while ([...this.files].some(isHalf)) {
      await moment();
    }
    const { saves } = this;
    const [made, mistake] = await make().then(
      (all) => [all, undefined] as const,
      (error: unknown) => [undefined, whyOf(error, this.saved)] as const,
    );
    if (saves !== this.saves) {
      // Somebody has saved something meanwhile, and it can be half in there. The next one has all of it.
      return;
    }
    [this.last, this.mistake, this.done] = [made ?? this.last, mistake, saves];
    this.waiting.forEach((then) => then());
  }
  /** Comes back with the next build, or after so many milliseconds. `signal` ends it before that. */
  next(patience: number, signal: AbortSignal): Promise<void> {
    return new Promise((then) => {
      const go = (): void => {
        clearTimeout(timer);
        this.waiting.delete(go);
        signal.removeEventListener("abort", go);
        then();
      };
      const timer = setTimeout(go, patience);
      this.waiting.add(go);
      signal.addEventListener("abort", go);
      if (signal.aborted) {
        go();
      }
    });
  }
}
