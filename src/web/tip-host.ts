// Lazy loader for the `.qd-tip` hover/focus hint (`src/web/tip.ts`). Lives in the first script
// alongside `Tops` and passes `placeBeside` and `homeOf` into `tip.ts` so `tip.ts` has zero
// runtime imports and adds no extra shared chunk to split bundles.
import { placeBeside } from "#engine/beside";
import type { Stage } from "#web/hands";
import type { Tip } from "#web/tip";
import type { Spot } from "#web/twin";
import { homeOf } from "#web/words";

type Pending = {
  readonly kind: "hover" | "focus";
  readonly spot: Spot;
  readonly element: HTMLElement;
};

export class TipHost {
  private readonly root: HTMLElement;
  private readonly stage: Stage;
  private readonly signal: AbortSignal | undefined;
  private tip: Tip | undefined;
  private loading: Promise<void> | undefined;
  private waiting: Pending | undefined;

  constructor(root: HTMLElement, stage: Stage, signal?: AbortSignal) {
    [this.root, this.stage, this.signal] = [root, stage, signal];
  }
  get isOpen(): boolean {
    return this.tip?.isOpen === true;
  }
  over(target: EventTarget | null): void {
    if (target instanceof Element && target.closest(".qd-tip")) return;
    const hit = this.targetOf(target);
    if (hit) {
      this.open("hover", hit.spot, hit.element);
    } else {
      this.waiting = undefined;
      this.tip?.leave(target);
    }
  }
  focus(target: HTMLElement): void {
    const hit = this.targetOf(target);
    if (hit) {
      this.open("focus", hit.spot, hit.element);
    } else {
      this.waiting = undefined;
      this.tip?.blur(null);
    }
  }
  blur(target: EventTarget | null): void {
    this.waiting = undefined;
    this.tip?.blur(target);
  }
  hide(warm = true): void {
    this.waiting = undefined;
    this.tip?.hide(warm);
  }
  sync(): void {
    this.tip?.sync();
  }
  close(): void {
    this.waiting = undefined;
    this.tip?.close();
  }
  private targetOf(
    target: EventTarget | null,
  ): { readonly spot: Spot; readonly element: HTMLElement } | undefined {
    const { twin } = this.stage;
    for (
      let el: Element | null = target instanceof Element ? target : null;
      el && el !== this.root;
      el = el.parentElement
    ) {
      if (el.classList.contains("qd-tip")) return undefined;
      const spot = twin.boxAt(el);
      if (spot) {
        return spot.part.list.cells[spot.at]?.clamp !== undefined && el instanceof HTMLElement
          ? { spot, element: el }
          : undefined;
      }
    }
    return undefined;
  }
  private open(kind: "hover" | "focus", spot: Spot, element: HTMLElement): void {
    const run = (tip: Tip, how: "hover" | "focus", s: Spot, el: HTMLElement): void =>
      how === "hover" ? tip.enter(s, el) : tip.focus(s, el);
    if (this.tip) {
      run(this.tip, kind, spot, element);
      return;
    }
    this.waiting = { kind, spot, element };
    this.loading ??= import("#web/tip")
      .then(({ Tip: TipClass }) => {
        if (this.signal?.aborted) return;
        this.tip = new TipClass(
          this.root,
          this.stage,
          this.signal ?? new AbortController().signal,
          {
            beside: placeBeside,
            home: homeOf,
          },
        );
        const next = this.waiting;
        this.waiting = undefined;
        if (next?.element.isConnected) run(this.tip, next.kind, next.spot, next.element);
      })
      .catch(() => {
        this.loading = undefined;
      });
  }
}
