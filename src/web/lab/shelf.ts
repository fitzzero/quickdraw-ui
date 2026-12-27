// All looks of a part side by side. Each of them is only made once somebody is about to see it, so many more cost nothing.
import type { Skin } from "#skin/skin";
import { type Item, One } from "#web/lab/one";

/** So far from what one sees, it's made already. */
const NEAR = "600px";
/** The room around them, and the one for the words above each. */
const [GAP, WORDS] = [28, 26];
/** In a shelf that is wider than this, two pages for a desk stand side by side. A bar that is wide and flat has its own line. */
const [WIDE, FLAT] = [700, 0.3];

export class Shelf {
  readonly element = document.createElement("div");
  private all: readonly One[] = [];
  private items: readonly Item[] = [];
  private skin: Skin | undefined;
  /** Whose looks they are, and how far somebody had scrolled those of each part. */
  private of = "";
  private readonly places = new Map<string, number>();
  private readonly near = new IntersectionObserver((seen) => this.come(seen), {
    root: this.element,
    rootMargin: NEAR,
  });
  private readonly size = new ResizeObserver(() => this.fit());

  constructor() {
    const { element, size, places } = this;
    element.className = "shelf";
    size.observe(element);
    element.addEventListener("scroll", () => places.set(this.of, element.scrollTop));
  }
  /** Whoever comes back to the same ones, or only looks at them in another way, is where they were. */
  show(of: string, items: readonly Item[], skin: Skin): void {
    this.clear();
    [this.of, this.items, this.skin] = [of, items, skin];
    this.all = items.map((item) => new One(item));
    this.element.replaceChildren(...this.all.map(({ element }) => element));
    this.fit();
    this.element.scrollTop = this.places.get(of) ?? 0;
    // Those that one sees are there at once, so nothing blinks when somebody only looks at them in another way.
    const { scale } = this;
    const { bottom } = this.element.getBoundingClientRect();
    for (const one of this.all) {
      const { top, bottom: end } = one.element.getBoundingClientRect();
      if (top < bottom && end > 0) {
        one.make(skin, scale);
      } else {
        this.near.observe(one.element);
      }
    }
  }
  /** Puts the keys on the one that leads to this address. */
  focus(to: string | undefined): void {
    this.all.find(({ link }) => link.getAttribute("href") === to)?.link.focus();
  }
  /** Each of them fits, and two for a desk stand side by side. */
  private get scale(): number {
    const { items } = this;
    const { clientWidth, clientHeight } = this.element;
    const [wide, high] = [
      Math.max(...items.map((item) => item.wide)),
      Math.max(...items.map((item) => item.high)),
    ];
    const room = clientWidth - GAP * 2;
    const isPair = items.length > 1 && room > WIDE && wide > room / 2 && high / wide > FLAT;
    const across = isPair ? (room - GAP) / 2 : room;
    return Math.min(1, across / wide, Math.max(260, clientHeight - GAP * 2 - WORDS) / high);
  }
  private fit(): void {
    const { scale } = this;
    this.all.forEach((one) => one.fit(scale));
  }
  private come(seen: readonly IntersectionObserverEntry[]): void {
    const { skin, scale } = this;
    for (const { target, isIntersecting } of seen) {
      const one = this.all.find(({ element }) => element === target);
      if (one && skin && isIntersecting) {
        this.near.unobserve(target);
        one.make(skin, scale);
      }
    }
  }
  clear(): void {
    this.near.disconnect();
    this.all.forEach((one) => one.close());
    this.all = [];
  }
  close(): void {
    this.clear();
    this.size.disconnect();
  }
}
