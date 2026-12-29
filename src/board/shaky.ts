// For tests only: the way between one page and the server, step by step. A test says when something arrives,
// what gets lost and what arrives twice, and when the line breaks.
import type { Newer } from "#board/stored";
import type { Answer, Sent, Start, Stroke, Who, Wire } from "#board/wire";

type Item = Start | Stroke | Newer;
/** As it comes out at the other end. */
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class Way implements Wire {
  readonly page: string;
  readonly who: Who;
  isUp = false;
  /** What is still on its way there, and back. */
  readonly there: Sent[] = [];
  readonly back: (() => void)[] = [];
  /** Promises that nobody keeps any more. That can turn out at any time. */
  readonly broken: (() => void)[] = [];
  heard: (item: Item) => void = () => {};
  onLeave: () => void = () => {};
  /** Everything that this page has sent. */
  readonly sent: Sent[] = [];
  private readonly waits = new Map<string, { tell: (reply: Answer) => void; fail: () => void }>();

  constructor(name: string) {
    [this.page, this.who] = [`page ${name}`, { id: name, name }];
  }
  follow(heard: (item: Item) => void): () => void {
    this.heard = heard;
    return () => this.onLeave();
  }
  send(sent: Sent): Promise<Answer> {
    this.sent.push(clone(sent));
    return new Promise((tell, fail) => {
      this.waits.set(sent.id, { tell, fail: () => fail(new Error("the line broke")) });
      if (this.isUp) {
        this.there.push(clone(sent));
      } else {
        fail(new Error("there is no line"));
      }
    });
  }
  hand(): void {}
  hands(): () => void {
    return () => {};
  }
  tell(id: string, reply: Answer): void {
    const { tell } = this.waits.get(id) ?? {};
    this.back.push(() => tell?.(reply));
  }
  join(start: Start): void {
    if (!this.isUp) {
      this.isUp = true;
      this.back.push(() => this.heard(clone(start)));
    }
  }
  /** What was on its way there can still arrive. What was on its way back is lost. */
  cut(isLost: boolean): void {
    this.isUp = false;
    this.back.length = 0;
    this.there.length = isLost ? 0 : this.there.length;
    this.broken.push(...[...this.waits.values()].map(({ fail }) => fail));
    this.waits.clear();
  }
}
