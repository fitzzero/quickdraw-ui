// Walking through the drawing on an open board: the walk with its words and its keys, and what a board begins with.
import { Caption } from "#web/board/caption";
import { lookFirst } from "#web/board/commands";
import type { Options } from "#web/board/open";
import type { Panel } from "#web/board/panel";
import type { Surface } from "#web/board/surface";
import { Walk } from "#web/board/walk";
import { isField } from "#web/focus";

/** What each key does. Those of a clicker for talks are among them. */
const KEYS: Readonly<Record<string, (walk: Walk) => void>> = {
  ...{ ArrowRight: (walk) => walk.next(), ArrowDown: (walk) => walk.next() },
  ...{ PageDown: (walk) => walk.next(), Enter: (walk) => walk.next(), " ": (walk) => walk.next() },
  ...{ ArrowLeft: (walk) => walk.back(), ArrowUp: (walk) => walk.back() },
  ...{ PageUp: (walk) => walk.back(), Backspace: (walk) => walk.back() },
  ...{ Home: (walk) => walk.go(0), End: (walk) => walk.go(walk.steps.length - 1) },
  Escape: (walk) => walk.leave(),
};
interface Around {
  readonly surface: Surface;
  readonly panel: Panel;
  readonly options: Pick<Options, "step" | "onStep">;
  /** Whatever somebody does on the board is done: what they type, what a hand pulls, and whom they follow. */
  readonly rest: () => void;
  /** More or less of the window is covered now. */
  readonly onRoom: () => void;
}
export class Walking {
  readonly walk: Walk;
  private readonly caption: Caption;
  private readonly around: Around;
  private readonly signal: AbortSignal;
  /** The step with which the board begins, from 1 on. An app can ask for another one before anything is there. */
  private first: number | undefined;
  private hasBegun = false;
  private isOn = false;
  /** Which step the app has heard of last, and whether it's about to hear of another one. */
  private told: number | undefined;
  private tells = false;

  constructor(around: Around, signal: AbortSignal) {
    const { surface, panel, options, rest } = around;
    [this.around, this.signal, this.first] = [around, signal, options.step];
    this.walk = new Walk(surface, { onTurn: rest, onChange: () => this.show() });
    this.caption = new Caption(this.walk);
    panel.addAbove(this.caption.element);
    panel.addAbove(this.caption.heard);
  }
  /** It's called in the middle of a step. Once this is over, the window says how much room there is for that. */
  private show(): void {
    const { walk, caption, around, isOn } = this;
    const { panel, onRoom } = around;
    const isOther = caption.show(walk);
    if (walk.isOn !== isOn) {
      this.isOn = walk.isOn;
      panel.clear(walk.isOn ? caption.element : undefined);
      // The button for this goes with its bar, and the buttons here go as well. The keys are for the walk now, or for the
      // board again. But nothing of the app loses the focus for that.
      if (panel.focused || document.activeElement === document.body) {
        this.takeFocus();
      }
    }
    if (isOther) {
      onRoom();
    }
    this.tell();
  }
  private takeFocus(): void {
    this.around.panel.board.focus({ preventScroll: true });
  }
  /** The app hears of a step once it's there. So it can go on to another one right away. */
  private tell(): void {
    if (this.tells) {
      return;
    }
    this.tells = true;
    queueMicrotask(() => {
      const { walk, around, told, signal } = this;
      const step = walk.isOn ? walk.at + 1 : undefined;
      [this.tells, this.told] = [false, step];
      if (step !== told && !signal.aborted) {
        around.options.onStep?.(step);
      }
    });
  }

  /** One step on, one back, or to the one where somebody is or was last. */
  turn(by: -1 | 0 | 1): void {
    this.walk.go(this.walk.at + by);
  }
  /** Goes to this step. The first one is 1, and without one it's back to the board. */
  goTo(step?: number): void {
    if (!this.hasBegun) {
      this.first = step;
    } else if (isStep(step)) {
      this.walk.go(Math.floor(step) - 1);
      if (!isTyping(document.activeElement)) {
        this.takeFocus();
      }
    } else {
      this.walk.leave();
    }
  }
  /**
   * Brings into sight what is on the board at first: the step that the app asks for, or the board. Whoever follows somebody
   * already sees what those do. Says whether anything has come.
   */
  begin(isFollowing: boolean): boolean {
    const { walk, around, first } = this;
    this.hasBegun = isFollowing || lookFirst(around.surface);
    if (this.hasBegun && !isFollowing && isStep(first)) {
      walk.go(Math.floor(first) - 1, true);
    }
    return this.hasBegun;
  }
  /**
   * Says whether the key was one of the walk. All others rest meanwhile, and only do what they do in a browser: Tab goes to the
   * buttons. When nobody walks, nothing comes back, and the key is for the board.
   */
  key(event: KeyboardEvent): boolean | undefined {
    const { walk } = this;
    if (!walk.isOn) {
      return undefined;
    }
    const { key, shiftKey, ctrlKey, metaKey, altKey, repeat, target } = event;
    const isPress = target instanceof HTMLButtonElement && (key === "Enter" || key === " ");
    const does = KEYS[key];
    if (!does || ctrlKey || metaKey || altKey || isPress) {
      return false;
    }
    if (key === " " && shiftKey) {
      walk.back();
    } else if (!repeat) {
      // Whoever holds one down would fly by everything.
      does(walk);
    }
    return true;
  }
}
const isStep = (step: number | undefined): step is number => step !== undefined && step >= 1;
/** Whoever types somewhere in the app goes on with that. */
const isTyping = (focused: Element | null): boolean =>
  isField(focused) || (focused instanceof HTMLElement && focused.isContentEditable);
