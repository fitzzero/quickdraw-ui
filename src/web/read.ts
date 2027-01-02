// Timers and hold listeners for `onRead` overlays, lifted list rows, and transient buttons.
// Loaded lazily via `import("#web/read")` on the first `onRead`, with zero runtime imports so
// single-file bundles wrap no shared modules and pages without `onRead` download nothing.

export interface ReadTarget {
  readonly element: HTMLElement;
  readonly words: string;
  readonly time: number;
  readonly isNote: boolean;
  /** When the target first appeared while this module was still loading. */
  readonly since?: number | undefined;
  readonly fire: () => void;
}

export interface ReadState {
  readonly targets: readonly ReadTarget[];
  /** Every visible note root on the page, including notes without `onRead`. */
  readonly noteElements: readonly HTMLElement[];
  /** The foremost open `<dialog>` on the page, if any. */
  readonly frontDialog: HTMLDialogElement | undefined;
}

export interface ReadClock {
  readonly sync: (state: ReadState) => void;
}

interface Entry {
  words: string;
  time: number;
  isNote: boolean;
  since: number | undefined;
  fire: () => void;
  timer: number;
  wasHeld: boolean;
  done: boolean;
}

interface State {
  readonly root: HTMLElement;
  readonly signal: AbortSignal;
  readonly flush: (() => void) | undefined;
  readonly entries: Map<HTMLElement, Entry>;
  readonly touches: Map<number, boolean>;
  readonly canHover: boolean;
  notes: readonly HTMLElement[];
  dialog: HTMLDialogElement | undefined;
  hovered: Node | null;
  isTouch: boolean;
}

const FOCUSABLE = 'button,a[href],input,textarea,select,[data-press],[tabindex="0"]:is(.v,.w)';
const isIn = (notes: readonly HTMLElement[], node: Node | null): boolean =>
  node !== null && notes.some((el) => el.isConnected && el.contains(node));

const isBehind = (el: Element, dialog: HTMLDialogElement | undefined): boolean =>
  dialog !== undefined &&
  (el.compareDocumentPosition(dialog) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

function hitOf(root: HTMLElement, event: PointerEvent): Node | null {
  if (event.clientX !== 0 || event.clientY !== 0) {
    const home = root.getRootNode() as Document | ShadowRoot;
    const hit =
      typeof home.elementFromPoint === "function"
        ? home.elementFromPoint(event.clientX, event.clientY)
        : document.elementFromPoint?.(event.clientX, event.clientY);
    if (hit) {
      return hit;
    }
  }
  return event.target instanceof Node ? event.target : null;
}

function isNoteHeld(s: State): boolean {
  if (s.notes.length === 0) {
    return false;
  }
  const home = s.root.getRootNode() as Document | ShadowRoot;
  const active = home.activeElement ?? document.activeElement;
  const hasFocus = active !== null && active.matches(FOCUSABLE) && isIn(s.notes, active);
  return (
    [...s.touches.values()].some(Boolean) ||
    hasFocus ||
    (s.hovered !== null && s.hovered.isConnected && isIn(s.notes, s.hovered)) ||
    (!s.isTouch && s.canHover && s.notes.some((el) => el.isConnected && el.matches(":hover")))
  );
}

const isHeld = (s: State, el: HTMLElement, entry: Entry, noteHeld: boolean): boolean =>
  document.hidden || isBehind(el, s.dialog) || (entry.isNote && noteHeld);

function refresh(s: State): void {
  if (s.signal.aborted || s.entries.size === 0) {
    return;
  }
  const noteHeld = isNoteHeld(s);
  for (const [el, entry] of s.entries) {
    if (entry.done) {
      continue;
    }
    if (isHeld(s, el, entry, noteHeld)) {
      clearTimeout(entry.timer);
      entry.timer = 0;
      entry.wasHeld = true;
    } else if (entry.timer === 0) {
      const delay =
        entry.wasHeld || entry.since === undefined
          ? entry.time
          : Math.max(0, entry.time - Math.max(0, performance.now() - entry.since));
      entry.since = undefined;
      let id = 0;
      id = window.setTimeout(() => {
        s.flush?.();
        if (s.signal.aborted || s.entries.get(el) !== entry || entry.done || entry.timer !== id) {
          return;
        }
        entry.timer = 0;
        if (isHeld(s, el, entry, isNoteHeld(s))) {
          entry.wasHeld = true;
          return;
        }
        entry.done = true;
        entry.fire();
      }, delay);
      entry.timer = id;
    }
  }
}

function upsert(entries: Map<HTMLElement, Entry>, t: ReadTarget): void {
  const one = entries.get(t.element);
  if (!one) {
    entries.set(t.element, {
      words: t.words,
      time: t.time,
      isNote: t.isNote,
      since: t.since,
      fire: t.fire,
      timer: 0,
      wasHeld: false,
      done: false,
    });
    return;
  }
  one.fire = t.fire;
  one.isNote = t.isNote;
  if (one.words !== t.words) {
    clearTimeout(one.timer);
    Object.assign(one, {
      words: t.words,
      time: t.time,
      since: undefined,
      timer: 0,
      done: false,
      wasHeld: false,
    });
  } else if (one.time !== t.time) {
    one.time = t.time;
    if (one.timer !== 0) {
      clearTimeout(one.timer);
      one.timer = 0;
    }
  }
}

function listen(s: State): void {
  const { root, signal } = s;
  const onPointer = (event: PointerEvent): void => {
    if (event.pointerType === "touch") {
      if (s.touches.has(event.pointerId)) {
        const onNote = isIn(s.notes, hitOf(root, event));
        if (s.touches.get(event.pointerId) !== onNote) {
          s.touches.set(event.pointerId, onNote);
          refresh(s);
        }
      }
      return;
    }
    s.isTouch = false;
    const raw =
      event.type === "pointerleave"
        ? null
        : event.type === "pointerout"
          ? event.relatedTarget
          : event.target;
    s.hovered = raw instanceof Node ? raw : null;
    refresh(s);
  };
  const onTouchEnd = (event: PointerEvent): void => {
    if (event.pointerType === "touch" && s.touches.delete(event.pointerId)) {
      refresh(s);
    }
  };

  for (const type of ["pointerover", "pointermove", "pointerout", "pointerleave"] as const) {
    root.addEventListener(type, onPointer, { signal });
  }
  root.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType !== "touch") {
        return;
      }
      s.isTouch = true;
      s.hovered = null;
      s.touches.set(
        event.pointerId,
        isIn(s.notes, event.target instanceof Node ? event.target : null),
      );
      refresh(s);
    },
    { signal },
  );
  for (const target of [root, window] as const) {
    target.addEventListener("pointerup", onTouchEnd as EventListener, { signal });
    target.addEventListener("pointercancel", onTouchEnd as EventListener, { signal });
  }
  root.addEventListener("focus", () => refresh(s), { capture: true, signal });
  root.addEventListener("focusout", () => queueMicrotask(() => !signal.aborted && refresh(s)), {
    signal,
  });
  document.addEventListener("visibilitychange", () => refresh(s), { signal });
  signal.addEventListener("abort", () => {
    s.entries.forEach((entry) => clearTimeout(entry.timer));
    s.entries.clear();
    s.touches.clear();
    s.notes = [];
    s.hovered = null;
  });
}

export function createReadClock(
  root: HTMLElement,
  signal: AbortSignal,
  flush?: () => void,
): ReadClock {
  const s: State = {
    root,
    signal,
    flush,
    entries: new Map(),
    touches: new Map(),
    canHover:
      typeof window.matchMedia === "function" && window.matchMedia("(hover: hover)").matches,
    notes: [],
    dialog: undefined,
    hovered: null,
    isTouch: false,
  };
  listen(s);
  return {
    sync(state) {
      if (signal.aborted) {
        return;
      }
      s.notes = state.noteElements;
      s.dialog = state.frontDialog;
      const active = new Set<HTMLElement>();
      for (const target of state.targets) {
        active.add(target.element);
        upsert(s.entries, target);
      }
      for (const [el, entry] of s.entries) {
        if (!active.has(el)) {
          clearTimeout(entry.timer);
          s.entries.delete(el);
        }
      }
      refresh(s);
    },
  };
}
