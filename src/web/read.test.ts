import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { button, type Drawing, drawing, each, row, screen, text } from "#draw/index";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { List } from "#engine/list";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { createReadClock } from "#web/read";
import type { Twin } from "#web/twin";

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
  textContent = "";
  readonly style = { cssText: "" };
  order: number;
  private readonly listeners = new Map<string, Set<(event: unknown) => void>>();

  constructor(order = 0) {
    this.order = order;
  }
  createElement(): FakeNode {
    return new FakeNode();
  }
  setAttribute(): void {
    // No-op in fake DOM harness.
  }
  attachShadow(): FakeNode {
    return new FakeNode();
  }
  append(...nodes: readonly FakeNode[]): void {
    this.children.push(...nodes);
  }
  remove(): void {
    this.isConnected = false;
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

  it("flushes pending word changes, dialog openings, removals, and unrelated updates before firing", () => {
    const root = new FakeNode(0);
    const note = new FakeNode(1);
    const dialog = new FakeNode(2);
    const over = new AbortController();
    let pending: (() => void) | undefined;
    const clock = createReadClock(asEl(root), over.signal, () => {
      const run = pending;
      pending = undefined;
      run?.();
    });
    const firedOld = vi.fn();
    const firedNew = vi.fn();

    clock.sync({
      targets: [{ element: asEl(note), words: "Saved", time: 3300, isNote: true, fire: firedOld }],
      noteElements: [asEl(note)],
      frontDialog: undefined,
    });

    // Pending word change before the timer fires cancels the old callback and runs a fresh timer.
    vi.advanceTimersByTime(3299);
    pending = () =>
      clock.sync({
        targets: [
          { element: asEl(note), words: "Save failed", time: 3660, isNote: true, fire: firedNew },
        ],
        noteElements: [asEl(note)],
        frontDialog: undefined,
      });
    vi.advanceTimersByTime(1);
    expect(firedOld).not.toHaveBeenCalled();
    expect(firedNew).not.toHaveBeenCalled();

    // Pending modal dialog opening during flush holds without marking done, then restarts on close.
    vi.advanceTimersByTime(3659);
    pending = () => {
      dialog.open = true;
      clock.sync({
        targets: [
          { element: asEl(note), words: "Save failed", time: 3660, isNote: true, fire: firedNew },
        ],
        noteElements: [asEl(note)],
        frontDialog: dialog as unknown as HTMLDialogElement,
      });
    };
    vi.advanceTimersByTime(1);
    expect(firedNew).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(firedNew).not.toHaveBeenCalled();

    dialog.open = false;
    clock.sync({
      targets: [
        { element: asEl(note), words: "Save failed", time: 3660, isNote: true, fire: firedNew },
      ],
      noteElements: [asEl(note)],
      frontDialog: undefined,
    });

    // An unrelated sync during flush (same words and duration) still fires with the fresh closure.
    const firedLatest = vi.fn();
    vi.advanceTimersByTime(3659);
    pending = () =>
      clock.sync({
        targets: [
          {
            element: asEl(note),
            words: "Save failed",
            time: 3660,
            isNote: true,
            fire: firedLatest,
          },
        ],
        noteElements: [asEl(note)],
        frontDialog: undefined,
      });
    vi.advanceTimersByTime(1);
    expect(firedNew).not.toHaveBeenCalled();
    expect(firedLatest).toHaveBeenCalledTimes(1);

    // Pending removal during flush cancels firing.
    const note2 = new FakeNode(3);
    const firedRemoved = vi.fn();
    clock.sync({
      targets: [
        { element: asEl(note2), words: "Sent", time: 3240, isNote: true, fire: firedRemoved },
      ],
      noteElements: [asEl(note2)],
      frontDialog: undefined,
    });
    vi.advanceTimersByTime(3239);
    pending = () => clock.sync({ targets: [], noteElements: [], frontDialog: undefined });
    vi.advanceTimersByTime(1);
    expect(firedRemoved).not.toHaveBeenCalled();
    over.abort();
  });
});

describe("Aloud lazy readSince", () => {
  const Page = drawing({
    Home: screen({
      Copy: button("Copy"),
      Note: row.many.over("Home").at("bottom")({
        Says: text,
        Undo: button("Undo").onlyIn("undo"),
      }),
    }),
  });
  const nothing = (): void => undefined;

  function makeStage(): {
    readonly root: FakeNode;
    readonly stage: { readonly twin: Twin; readonly update: () => void };
    readonly fill: (values: object) => void;
  } {
    const whole = newPart(prepare(Page as Drawing, "Home", bones));
    const lists = new Map<Part, Map<number, List>>();
    const elements = new Map<Part, Map<number, FakeNode>>();
    let nextOrder = 1;
    const listAt = (part: Part, at: number): List | undefined => lists.get(part)?.get(at);
    const elementAt = (part: Part, at: number): HTMLElement => {
      const own = elements.get(part) ?? new Map<number, FakeNode>();
      elements.set(part, own);
      let node = own.get(at);
      if (!node) {
        node = new FakeNode(nextOrder++);
        own.set(at, node);
      }
      return asEl(node);
    };
    const fillPart = (part: Part, values: unknown): void => {
      take(part, values);
      const own = lists.get(part) ?? new Map<number, List>();
      lists.set(part, own);
      for (const cell of part.list.cells) {
        if (cell.rows) {
          const list = own.get(cell.at) ?? new List(cell.rows, cell.pitch);
          own.set(cell.at, list);
          for (const one of list.give(part.isThere[cell.at] ? rowsOf(part, cell) : undefined)) {
            fillPart(one, list.valuesOf(one));
          }
        }
      }
    };
    const twin = {
      part: whole,
      listAt,
      elementAt,
      givenTo: ({ part, at }: { readonly part: Part; readonly at: number }) => part.given[at],
      dialogs: [],
      isForeign: false,
    } as unknown as Twin;
    return {
      root: new FakeNode(0),
      stage: { twin, update: nothing },
      fill: (values) => fillPart(whole, values),
    };
  }

  afterEach(() => {
    vi.doUnmock("#web/read");
    vi.resetModules();
  });

  it("tracks per-element since timestamps while #web/read is downloading and resets on word change", async () => {
    let resolveRead:
      | ((mod: { readonly createReadClock: typeof createReadClock }) => void)
      | undefined;
    const readReady = new Promise<{ readonly createReadClock: typeof createReadClock }>(
      (resolve) => {
        resolveRead = resolve;
      },
    );
    let onSynced: (() => void) | undefined;
    const synced = new Promise<void>((resolve) => {
      onSynced = resolve;
    });
    const wrappedClock: typeof createReadClock = (rootEl, sig, flush) => {
      const inner = createReadClock(rootEl, sig, flush);
      return {
        sync(state) {
          inner.sync(state);
          onSynced?.();
        },
      };
    };
    vi.resetModules();
    vi.doMock("#web/read", () => readReady);
    const { Aloud } = await import("#web/aloud");
    const { root, stage, fill } = makeStage();
    const over = new AbortController();
    const firedNote = vi.fn();
    const firedCopy = vi.fn();

    fill({ Copy: nothing, Note: each([], () => ({ is: null, Says: "" })) });
    const aloud = new Aloud(asEl(root), stage, over.signal);

    // T = 0 ms: note and Copy appear and start lazy-loading #web/read.
    fill({
      Copy: { onPress: nothing, says: "Copied", onRead: firedCopy },
      Note: each([{ id: 1, says: "Saved" }], ({ says }) => ({
        is: null,
        Says: says,
        Undo: undefined,
        onRead: firedNote,
      })),
    });
    aloud.look(false);

    // T = 500 ms: Copy loses onRead so its cached timestamp is pruned while still loading.
    vi.advanceTimersByTime(500);
    fill({
      Copy: nothing,
      Note: each([{ id: 1, says: "Saved" }], ({ says }) => ({
        is: null,
        Says: says,
        Undo: undefined,
        onRead: firedNote,
      })),
    });
    aloud.look(false);

    // T = 1000 ms: Copy returns with "Copied" on the same element and note changes words.
    vi.advanceTimersByTime(500);
    fill({
      Copy: { onPress: nothing, says: "Copied", onRead: firedCopy },
      Note: each([{ id: 1, says: "Sent" }], ({ says }) => ({
        is: null,
        Says: says,
        Undo: undefined,
        onRead: firedNote,
      })),
    });
    aloud.look(false);

    // T = 1500 ms: #web/read finishes loading. Both targets started at T = 1000 ms, not T = 0 ms.
    vi.advanceTimersByTime(500);
    resolveRead?.({ createReadClock: wrappedClock });
    await synced;

    // "Sent" (3240 ms) has 2740 ms left; "Copied" (3360 ms) has 2860 ms left.
    vi.advanceTimersByTime(2739);
    expect(firedNote).not.toHaveBeenCalled();
    expect(firedCopy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(firedNote).toHaveBeenCalledTimes(1);
    expect(firedCopy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(119);
    expect(firedCopy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(firedCopy).toHaveBeenCalledTimes(1);
    over.abort();
  });

  it("keeps a new Copied button from inheriting an older note's timestamp after an offline retry", async () => {
    let online = false;
    let onSynced: (() => void) | undefined;
    const synced = new Promise<void>((resolve) => {
      onSynced = resolve;
    });
    const wrappedClock: typeof createReadClock = (rootEl, sig, flush) => {
      const inner = createReadClock(rootEl, sig, flush);
      return {
        sync(state) {
          inner.sync(state);
          onSynced?.();
        },
      };
    };
    vi.resetModules();
    vi.doMock("#web/read", () => ({
      get createReadClock(): typeof createReadClock | undefined {
        return online ? wrappedClock : undefined;
      },
    }));
    const { Aloud } = await import("#web/aloud");
    const { root, stage, fill } = makeStage();
    const over = new AbortController();
    const firedNote = vi.fn();
    const firedCopy = vi.fn();

    fill({ Copy: nothing, Note: each([], () => ({ is: null, Says: "" })) });
    const aloud = new Aloud(asEl(root), stage, over.signal);

    // T = 0 ms: 20 s note appears while offline (#web/read returns empty preload failure).
    fill({
      Copy: nothing,
      Note: each([{ id: 1, says: "Removed" }], ({ says }) => ({
        is: "undo",
        Says: says,
        Undo: nothing,
        onRead: firedNote,
      })),
    });
    aloud.look(false);
    await vi.advanceTimersByTimeAsync(0);

    // T = 10 000 ms: user presses Copy while still offline; 100 ms later connection returns and retry succeeds.
    vi.advanceTimersByTime(10_000);
    fill({
      Copy: { onPress: nothing, says: "Copied", onRead: firedCopy },
      Note: each([{ id: 1, says: "Removed" }], ({ says }) => ({
        is: "undo",
        Says: says,
        Undo: nothing,
        onRead: firedNote,
      })),
    });
    aloud.look(false);
    await vi.advanceTimersByTimeAsync(100);
    online = true;
    fakeWin.dispatch("online");
    await synced;

    // "Copied" has 3260 ms left from T = 10 000 ms (not 0 ms from the note's T = 0 ms).
    vi.advanceTimersByTime(3259);
    expect(firedCopy).not.toHaveBeenCalled();
    expect(firedNote).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(firedCopy).toHaveBeenCalledTimes(1);
    expect(firedNote).not.toHaveBeenCalled();

    // The 20 s note kept its T = 0 ms timestamp and fires 6640 ms later (at T = 20 000 ms).
    vi.advanceTimersByTime(6639);
    expect(firedNote).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(firedNote).toHaveBeenCalledTimes(1);
    over.abort();
  });
});
