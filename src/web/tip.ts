// A small hint beside a box on mouse rest or keyboard focus: for clamped words that ran out of
// room, and later for icon-only controls. Loaded lazily on first candidate interaction, with zero
// runtime imports so split bundles never create an extra shared chunk.
import type { placeBeside, Spans } from "#engine/beside";
import type { Stage } from "#web/hands";
import type { Spot, Twin } from "#web/twin";
import type { homeOf } from "#web/words";

/** Plain hint text to show for a box, or `undefined` when no hint should open. */
export type TipText = (twin: Twin, spot: Spot, element: HTMLElement) => string | undefined;

/** Helpers already present in the main script, passed in so `tip.ts` has zero runtime imports. */
export interface TipTools {
  readonly beside: typeof placeBeside;
  readonly home: typeof homeOf;
}

const [HOVER, WARM, LEAVE] = [500, 300, 120] as const;
const STAND = [{ way: 1, isAfter: true, by: 6, at: [0] }] as const;
let clipRange: Range | undefined;

interface RowBucket {
  readonly mid: number;
  left: number;
  right: number;
}
function rowBuckets(rects: DOMRectList, zoom: number, slack: number): readonly RowBucket[] {
  const rows: RowBucket[] = [];
  for (const rect of rects) {
    if (rect.width <= 0) continue;
    const [left, right, mid] = [
      rect.left / zoom,
      rect.right / zoom,
      (rect.top + rect.bottom) / 2 / zoom,
    ];
    const row = rows.find((one) => Math.abs(one.mid - mid) < slack);
    if (row) {
      [row.left, row.right] = [Math.min(row.left, left), Math.max(row.right, right)];
    } else {
      rows.push({ mid, left, right });
    }
  }
  return rows;
}

/** Whether a clamped box's words are actually clipped across Chromium, Firefox, and WebKit. */
export function isClipped(
  element: HTMLElement,
  clamp: number,
  home: typeof homeOf = (el) => el,
  zoom = 1,
): boolean {
  const inner = home(element) as HTMLElement;
  if (
    inner.scrollWidth > inner.clientWidth + 0.5 ||
    inner.scrollHeight > inner.clientHeight + 0.5
  ) {
    return true;
  }
  if (!inner.firstChild) {
    return false;
  }
  clipRange ??= document.createRange();
  clipRange.selectNodeContents(inner);
  const lineHeight = Number.parseFloat(getComputedStyle(inner).lineHeight) || 16;
  const rows = rowBuckets(clipRange.getClientRects(), zoom || 1, Math.max(3, lineHeight / 2));
  if (rows.length > clamp) {
    return true;
  }
  const max = inner.clientWidth + 0.5;
  return clamp === 1 && rows.some(({ left, right }) => right - left > max);
}

/** Default hint source for clamped boxes: full plain words when clipped, nothing otherwise. */
export const clippedTipText =
  (home: typeof homeOf): TipText =>
  (twin, spot, element): string | undefined => {
    const clamp = spot.part.list.cells[spot.at]?.clamp;
    const words = clamp === undefined ? undefined : spot.part.words[spot.at];
    return clamp !== undefined && words && isClipped(element, clamp, home, twin.zoom)
      ? words
      : undefined;
  };

interface Shown {
  readonly spot: Spot;
  readonly element: HTMLElement;
  readonly via: "hover" | "focus";
}

export class Tip {
  private readonly root: HTMLElement;
  private readonly stage: Stage;
  private readonly signal: AbortSignal;
  private readonly tools: TipTools;
  private readonly textOf: TipText;
  private node: HTMLDivElement | undefined;
  private shown: Shown | undefined;
  private pending: Omit<Shown, "via"> | undefined;
  private overTip = false;
  private openId = 0;
  private closeId = 0;
  private closedAt = Number.NEGATIVE_INFINITY;

  constructor(
    root: HTMLElement,
    stage: Stage,
    signal: AbortSignal,
    tools: TipTools,
    textOf: TipText = clippedTipText(tools.home),
  ) {
    [this.root, this.stage, this.signal, this.tools, this.textOf] = [
      root,
      stage,
      signal,
      tools,
      textOf,
    ];
  }
  get isOpen(): boolean {
    return this.shown !== undefined;
  }
  enter(spot: Spot, element: HTMLElement): void {
    if (this.shown?.element === element && this.shown.via === "hover") {
      clearTimeout(this.closeId);
      return;
    }
    const text = this.textOf(this.stage.twin, spot, element);
    if (text === undefined) {
      clearTimeout(this.openId);
      this.pending = undefined;
      if (this.shown?.via === "hover") this.later();
      return;
    }
    this.stop();
    if (this.shown || performance.now() - this.closedAt < WARM) {
      this.show(spot, element, text, "hover");
    } else {
      this.pending = { spot, element };
      this.openId = window.setTimeout(() => {
        const one = this.pending;
        this.pending = undefined;
        if (!one || this.signal.aborted || !one.element.isConnected) return;
        const now = this.textOf(this.stage.twin, one.spot, one.element);
        if (now !== undefined) this.show(one.spot, one.element, now, "hover");
      }, HOVER);
    }
  }
  leave(next: EventTarget | null): void {
    if (next instanceof Node && this.node?.contains(next)) {
      this.overTip = true;
      clearTimeout(this.closeId);
      return;
    }
    clearTimeout(this.openId);
    this.pending = undefined;
    if (this.shown?.via !== "hover") return;
    if (next === null) this.hide();
    else this.later();
  }
  focus(spot: Spot, element: HTMLElement): void {
    this.stop();
    const text = this.textOf(this.stage.twin, spot, element);
    if (text !== undefined) this.show(spot, element, text, "focus");
    else if (this.shown) this.hide();
  }
  blur(target: EventTarget | null): void {
    if (this.shown?.via === "focus" && (target === null || this.shown.element === target)) {
      this.hide();
    }
  }
  sync(): void {
    if (!this.shown) return;
    const { spot, element } = this.shown;
    const text =
      element.isConnected && spot.part.isThere[spot.at] === true
        ? this.textOf(this.stage.twin, spot, element)
        : undefined;
    if (text === undefined) this.hide();
    else this.place(element, text);
  }
  hide(warm = true): void {
    this.stop();
    this.overTip = false;
    if (this.shown) {
      this.shown = undefined;
      this.closedAt = warm ? performance.now() : Number.NEGATIVE_INFINITY;
    }
    if (this.node) this.node.hidden = true;
  }
  close(): void {
    this.hide();
    this.node?.remove();
    this.node = undefined;
  }
  private stop(): void {
    clearTimeout(this.openId);
    clearTimeout(this.closeId);
    this.pending = undefined;
  }
  private later(): void {
    clearTimeout(this.closeId);
    this.closeId = window.setTimeout(() => !this.overTip && this.hide(), LEAVE);
  }
  private show(spot: Spot, element: HTMLElement, text: string, via: "hover" | "focus"): void {
    this.shown = { spot, element, via };
    this.place(element, text);
  }
  private place(element: HTMLElement, text: string): void {
    const node = this.ensure();
    this.stage.flat(() => {
      if (node.textContent !== text) node.textContent = text;
      node.hidden = false;
      [node.style.left, node.style.top] = ["0px", "0px"];
      const { zoom } = this.stage.twin;
      const [rootR, boxR, tipR] = [this.root, element, node].map((el) =>
        el.getBoundingClientRect(),
      ) as [DOMRect, DOMRect, DOMRect];
      const area: Spans = [
        [0, rootR.width / zoom],
        [0, rootR.height / zoom],
      ];
      const box: Spans = [
        [(boxR.left - rootR.left) / zoom, (boxR.right - rootR.left) / zoom],
        [(boxR.top - rootR.top) / zoom, (boxR.bottom - rootR.top) / zoom],
      ];
      const isRtl = getComputedStyle(this.tools.home(element) as Element).direction === "rtl";
      const [x, y] = this.tools.beside(
        { stands: STAND, sits: [isRtl ? "end" : "start", "start"] },
        [box],
        [tipR.width / zoom, tipR.height / zoom],
        area,
      );
      [node.style.left, node.style.top] = [`${x}px`, `${y}px`];
    });
  }
  private ensure(): HTMLDivElement {
    if (this.node?.parentElement === this.root) return this.node;
    const node = this.node ?? document.createElement("div");
    node.className = "qd-tip";
    node.dir = "auto";
    node.setAttribute("aria-hidden", "true");
    node.hidden = true;
    if (!this.node) {
      const { signal } = this;
      node.addEventListener(
        "pointerenter",
        () => ((this.overTip = true), clearTimeout(this.closeId)),
        {
          signal,
        },
      );
      node.addEventListener(
        "pointerleave",
        () => ((this.overTip = false), this.shown?.via === "hover" && this.later()),
        { signal },
      );
      this.node = node;
    }
    this.root.append(node);
    return node;
  }
}
