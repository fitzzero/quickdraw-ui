// Between a chart that code gives and the living one on the page. An app makes its page anew for every picture, and a row of a
// list only stays as it is when its item is the same object. So whatever hasn't changed is the same one here.
import type { Given, Lane, Mark, Reads, View } from "#chart/given";
import type { Id } from "#engine/list";

/** What somebody can do with the one on the page. */
export interface Hand {
  readonly press: (id: Id) => void;
  readonly turn: () => void;
}
/** What all names of a chart have in common. */
export interface Shared {
  readonly chosen: Id | undefined;
  readonly press: (id: Id) => void;
}
export class Link {
  /** The one on the page, once there is one. */
  live: Hand | undefined;
  private shared: Shared | undefined;
  private marks = new Map<string, Mark>();
  private reads: { readonly key: string; readonly own: Reads } | undefined;
  sharedFor({ chosen }: View): Shared {
    if (!this.shared || this.shared.chosen !== chosen) {
      this.shared = { chosen, press: (id) => this.live?.press(id) };
    }
    return this.shared;
  }
  marksFor(all: readonly Mark[]): readonly Mark[] {
    const marks = all.map((mark) => {
      const { id, says } = mark;
      const known = this.marks.get(id);
      return known?.says === says ? known : { id, says };
    });
    this.marks = new Map(marks.map((mark) => [mark.id, mark]));
    return marks;
  }
  readsFor(reads: Reads): Reads {
    const key = JSON.stringify(reads);
    if (this.reads?.key !== key) {
      this.reads = { key, own: reads };
    }
    return this.reads.own;
  }
}
/** By the lanes, because an app that keeps them has the same ones for each picture. */
const LINKS = new WeakMap<readonly Lane[], Map<string, Link>>();
export function linkFor({ lanes, words = {}, isSmall = false }: Given): Link {
  const all = LINKS.get(lanes) ?? new Map<string, Link>();
  LINKS.set(lanes, all);
  // Two charts of the same lanes on one page have their words in boxes with other names. A small one has no words at all.
  const name = isSmall ? "small" : `${words.lane ?? ""} ${words.mark ?? ""}`;
  const link = all.get(name) ?? new Link();
  all.set(name, link);
  return link;
}
