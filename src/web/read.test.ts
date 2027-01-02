import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createReadClock } from "#web/read";

const FOLLOWING = 4;

class FakeNode {
  static readonly DOCUMENT_POSITION_FOLLOWING = FOLLOWING;
  readonly children: FakeNode[] = [];
  isConnected = true;
  open = false;
  hovered = false;
  hidden = false;
  activeElement: FakeNode | null = null;
  hitTarget: FakeNode | null = null;
  focusable = true;
  order: number;
  private readonly listeners = new Map<string, Set<(event: unknown) => void>>();

  constructor(order = 0) {
    this.order = order;
  }
  contains(other: unknown): boolean {
    if (other === this) {
      return true;
    }
    return this.children.some((kid) => kid.contains(other));
  }
  matches(selector: string): boolean {
    return selector === ":hover" ? this.hovered : this.focusable;
  }
  compareDocumentPosition(other: FakeNode): number {
    if (other.contains(this)) {
      return 0;
    }
    return this.order < other.order ? FOLLOWING : 0;
  }
  getRootNode(): FakeNode {
    return fakeDoc;
  }
  elementFromPoint(): FakeNode | null {
    return this.hitTarget;
  }
  addEventListener(
    type: string,
    fn: (event: unknown) => void,
    options?: { readonly signal?: AbortSignal },
  ): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn);
    this.listeners.set(type, set);
    options?.signal?.addEventListener("abort", () => set.delete(fn));
  }
  dispatch(type: string, event: object = {}): void {
    for (const fn of [...(this.listeners.get(type) ?? [])]) {
      fn({ type, target: this, ...event });
    }
  }
}

let fakeDoc: FakeNode;
let fakeWin: FakeNode & {
  setTimeout: typeof setTimeout;
  matchMedia: (query: string) => { readonly matches: boolean };
};
let canHover = true;

const flushMicrotasks = (): Promise<void> => Promise.resolve();
const asEl = (node: FakeNode): HTMLElement => node as unknown as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  canHover = true;
  fakeDoc = new FakeNode();
  fakeWin = Object.assign(new FakeNode(), {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    matchMedia: () => ({ matches: canHover }),
  });
  vi.stubGlobal("Node", FakeNode);
  vi.stubGlobal("document", fakeDoc);
  vi.stubGlobal("window", fakeWin);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("createReadClock", () => {
  it("fires onRead once after reading time, even when the element stays mounted, and restarts on word change", () => {
    const root = new FakeNode(0);
    const note = new FakeNode(1);
    const over = new AbortController();
    const clock = createReadClock(asEl(root), over.signal);
    const fired = vi.fn();

    clock.sync({
      targets: [{ element: asEl(note), words: "Saved", time: 3300, isNote: true, fire: fired }],
      noteElements: [asEl(note)],
      frontDialog: undefined,
    });

    vi.advanceTimersByTime(3299);
    expect(fired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledTimes(1);

    // Syncing again with the same words does not re-fire.
    clock.sync({
      targets: [{ element: asEl(note), words: "Saved", time: 3300, isNote: true, fire: fired }],
      noteElements: [asEl(note)],
      frontDialog: undefined,
    });
    vi.advanceTimersByTime(10_000);
    expect(fired).toHaveBeenCalledTimes(1);

    // Changing the note's words starts a fresh timer.
    clock.sync({
      targets: [{ element: asEl(note), words: "Sent", time: 3240, isNote: true, fire: fired }],
      noteElements: [asEl(note)],
      frontDialog: undefined,
    });
    vi.advanceTimersByTime(3239);
    expect(fired).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledTimes(2);
    over.abort();
  });

  it("holds and restarts full duration on mouse hover, touch hold, focus, dialog in front, and hidden tab", async () => {
    const root = new FakeNode(0);
    const note1 = new FakeNode(1);
    const undoBtn = new FakeNode(2);
    note1.children.push(undoBtn);
    const note2 = new FakeNode(3);
    const copyBtn = new FakeNode(4);
    const dialog = new FakeNode(5);
    const overDialogNote = new FakeNode(6);
    const outside = new FakeNode(7);
    const over = new AbortController();
    const clock = createReadClock(asEl(root), over.signal);

    const fired1 = vi.fn();
    const fired2 = vi.fn();
    const firedCopy = vi.fn();
    const firedOver = vi.fn();

    clock.sync({
      targets: [
        { element: asEl(note1), words: "Removed", time: 3300, isNote: true, fire: fired1 },
        { element: asEl(note2), words: "Saved", time: 3300, isNote: true, fire: fired2 },
        { element: asEl(copyBtn), words: "Copied", time: 3360, isNote: false, fire: firedCopy },
      ],
      noteElements: [asEl(note1), asEl(note2)],
      frontDialog: undefined,
    });

    // Mouse hover on note1 holds both note1 and note2, but NOT copyBtn.
    vi.advanceTimersByTime(2500);
    root.dispatch("pointerover", { pointerType: "mouse", target: note1 });
    vi.advanceTimersByTime(5000);
    expect(fired1).not.toHaveBeenCalled();
    expect(fired2).not.toHaveBeenCalled();
    expect(firedCopy).toHaveBeenCalledTimes(1);

    // Moving mouse away restarts full 3300 ms on notes.
    root.dispatch("pointerout", { pointerType: "mouse", relatedTarget: outside });
    vi.advanceTimersByTime(3299);
    expect(fired1).not.toHaveBeenCalled();
    expect(fired2).not.toHaveBeenCalled();

    // Touch finger down holds, touch up restarts full time without sticky :hover.
    note1.hovered = true;
    root.dispatch("pointerdown", { pointerType: "touch", pointerId: 1, target: note1 });
    vi.advanceTimersByTime(5000);
    expect(fired1).not.toHaveBeenCalled();
    fakeWin.dispatch("pointerup", { pointerType: "touch", pointerId: 1 });
    vi.advanceTimersByTime(3299);
    expect(fired1).not.toHaveBeenCalled();

    // Focus inside note1 holds; moving focus within notes causes zero churn; leaving restarts.
    fakeDoc.activeElement = undoBtn;
    root.dispatch("focus", { target: undoBtn });
    vi.advanceTimersByTime(5000);
    expect(fired1).not.toHaveBeenCalled();
    fakeDoc.activeElement = note2;
    root.dispatch("focusout", { target: undoBtn });
    root.dispatch("focus", { target: note2 });
    await flushMicrotasks();
    vi.advanceTimersByTime(5000);
    expect(fired1).not.toHaveBeenCalled();

    fakeDoc.activeElement = outside;
    root.dispatch("focusout", { target: note2 });
    await flushMicrotasks();
    // A lent resting focus on a non-interactive plain note does not hold it.
    note1.focusable = false;
    fakeDoc.activeElement = note1;
    root.dispatch("focus", { target: note1 });
    vi.advanceTimersByTime(2000);
    fakeDoc.activeElement = outside;

    // Dialog in front holds notes behind it, while a note drawn after the dialog still runs.
    dialog.open = true;
    clock.sync({
      targets: [
        { element: asEl(note1), words: "Removed", time: 3300, isNote: true, fire: fired1 },
        { element: asEl(overDialogNote), words: "Over", time: 3240, isNote: true, fire: firedOver },
      ],
      noteElements: [asEl(note1), asEl(overDialogNote)],
      frontDialog: dialog as unknown as HTMLDialogElement,
    });
    vi.advanceTimersByTime(3240);
    expect(firedOver).toHaveBeenCalledTimes(1);
    expect(fired1).not.toHaveBeenCalled();

    // Closing dialog restarts note1; hiding tab holds and restarts again.
    dialog.open = false;
    clock.sync({
      targets: [{ element: asEl(note1), words: "Removed", time: 3300, isNote: true, fire: fired1 }],
      noteElements: [asEl(note1)],
      frontDialog: undefined,
    });
    vi.advanceTimersByTime(2000);
    fakeDoc.hidden = true;
    fakeDoc.dispatch("visibilitychange");
    vi.advanceTimersByTime(10_000);
    expect(fired1).not.toHaveBeenCalled();

    fakeDoc.hidden = false;
    fakeDoc.dispatch("visibilitychange");
    vi.advanceTimersByTime(3299);
    expect(fired1).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fired1).toHaveBeenCalledTimes(1);
    over.abort();
  });

  it("accounts for elapsed time while lazy-loading via since and clears all timers on abort or removal", () => {
    const root = new FakeNode(0);
    const note = new FakeNode(1);
    const over = new AbortController();
    const clock = createReadClock(asEl(root), over.signal);
    const fired = vi.fn();

    const start = performance.now();
    vi.advanceTimersByTime(800);
    clock.sync({
      targets: [
        {
          element: asEl(note),
          words: "Saved",
          time: 3300,
          isNote: true,
          since: start,
          fire: fired,
        },
      ],
      noteElements: [asEl(note)],
      frontDialog: undefined,
    });

    vi.advanceTimersByTime(2499);
    expect(fired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledTimes(1);

    // Removing the target cancels its timer cleanly.
    const note2 = new FakeNode(2);
    const fired2 = vi.fn();
    clock.sync({
      targets: [{ element: asEl(note2), words: "Saved", time: 3300, isNote: true, fire: fired2 }],
      noteElements: [asEl(note2)],
      frontDialog: undefined,
    });
    vi.advanceTimersByTime(1000);
    clock.sync({ targets: [], noteElements: [], frontDialog: undefined });
    vi.advanceTimersByTime(10_000);
    expect(fired2).not.toHaveBeenCalled();

    // Abort cancels any running timers.
    clock.sync({
      targets: [{ element: asEl(note2), words: "Saved", time: 3300, isNote: true, fire: fired2 }],
      noteElements: [asEl(note2)],
      frontDialog: undefined,
    });
    over.abort();
    vi.advanceTimersByTime(10_000);
    expect(fired2).not.toHaveBeenCalled();
  });
});
