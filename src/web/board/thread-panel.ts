// The panel with the threads: all of them, or the words of one, and below that always the field.
import { waits } from "#board/reads";
import { lineOf } from "#board/says";
import type { Thread } from "#board/wire";
import { isFind } from "#web/board/pages";
import type { Talks } from "#web/board/talks";
import { ThreadField, type Written } from "#web/board/thread-field";
import { ThreadHead, type Ways } from "#web/board/thread-head";
import { ThreadList, type Row } from "#web/board/thread-list";
import { THREAD_STYLE } from "#web/board/thread-style";
import { type Asked, ThreadWords, timeOf } from "#web/board/thread-words";

export interface PanelWays extends Ways, Written, Asked {
  readonly open: (thread: string, isByHand: boolean) => void;
  /** Back to the board, and the panel stays there. */
  readonly leave: () => void;
}
export class ThreadPanel {
  readonly element = document.createElement("div");
  readonly field: ThreadField;
  readonly words: ThreadWords;
  private readonly head: ThreadHead;
  private readonly list: ThreadList;
  /** What the agent does whose matter it is. Its line is always there, so nothing jumps. */
  private readonly doing = document.createElement("p");

  constructor(ways: PanelWays) {
    this.head = new ThreadHead(ways);
    this.list = new ThreadList(ways.open);
    this.words = new ThreadWords(ways);
    this.field = new ThreadField(ways);
    const { element, head, list, words, doing, field } = this;
    [element.className, element.hidden, doing.className] = ["threads", true, "doing"];
    element.setAttribute("role", "complementary");
    element.setAttribute("aria-label", "Threads");
    // Or a press beside its parts would give the focus to the board, and the next letters would be a box's name.
    element.tabIndex = -1;
    doing.setAttribute("role", "status");
    const style = document.createElement("style");
    style.textContent = THREAD_STYLE;
    element.append(style, head.element, list.element, words.element, doing, field.element);
    // The board has hands and keys of its own, and these belong to the panel.
    for (const name of ["pointerdown", "pointermove", "pointerup"] as const) {
      element.addEventListener(name, (event) => event.stopPropagation());
    }
    element.addEventListener("keydown", (event) => {
      if (!isFind(event)) {
        event.stopPropagation();
      }
      if (event.key === "Escape") {
        ways.leave();
      } else if (isLetter(event)) {
        // Wherever one is in here, letters are for the field.
        field.focus();
      }
    });
    element.addEventListener("mousedown", (event) => {
      if (!isIn(event.target, ".log, input, textarea")) {
        // Whoever writes goes on with that after a press on anything else.
        event.preventDefault();
        this.take();
      }
    });
    element.addEventListener("wheel", (event) => {
      if (event.ctrlKey) {
        // Whoever zooms means the board, and not the whole page.
        event.preventDefault();
      }
    });
  }
  /**
   * Keys are for the panel from now on, and the first letter goes into the field. But as long as nobody writes, a press on
   * the board does what it always does.
   */
  take(): void {
    if (!this.element.matches(":focus-within")) {
      this.element.focus({ preventScroll: true });
    }
  }
  /**
   * Whoever may only look can say something, too. But `canDraw` is what it takes to give somebody else's thread another
   * name, or to say that it's done.
   */
  show(talks: Talks, canDraw: boolean): void {
    const { head, list, words, doing, field } = this;
    const { thread, all } = talks;
    const others = all.filter((one) => one !== thread);
    const news = others.reduce((sum, one) => sum + talks.newIn(one), 0);
    // One's own first words can still be on their way.
    const canChange = (canDraw || talks.isMe(thread?.by)) && (thread?.count ?? 0) > 0;
    head.show(thread, news, canChange);
    list.element.hidden = thread !== undefined;
    words.element.hidden = doing.hidden = thread === undefined;
    if (thread) {
      const { id, pins, title } = thread;
      words.show({ thread: id, words: talks.words, pins }, title);
      doing.textContent = talks.doing(thread) ?? "";
    } else {
      list.show(all.map((one) => rowOf(one, talks)));
    }
    field.show(
      talks.draft,
      thread ? (waits(thread) ? "Answer" : "Say something") : "Begin a thread",
    );
  }
}
const isIn = (target: EventTarget | null, what: string): boolean =>
  target instanceof Element && target.closest(what) !== null;
/**
 * The rule for letters, and the only place for it: as long as the focus is anywhere in the panel, a letter goes into the
 * field, unless something else there is waiting for it. The space presses a button, and scrolls. On the board, "/" is the
 * way to the field, and every other letter belongs to the board.
 */
const isLetter = ({ key, ctrlKey, metaKey, altKey, target }: KeyboardEvent): boolean =>
  key.length === 1 &&
  key !== " " &&
  !(ctrlKey || metaKey || altKey) &&
  !isIn(target, "input, textarea");

/** What stands at the corner while the panel is closed. */
export const questionOf = ({ last, pins }: Thread): string =>
  last ? `${last.by.name} asks: ${lineOf(last.says, pins)}` : "";
function rowOf(thread: Thread, talks: Talks): Row {
  const { id, title, last, pins, isDone = false } = thread;
  const says = last ? `${last.by.name}: ${lineOf(last.says, pins)}` : "";
  return {
    ...{ id, isDone, title: lineOf(title, pins) },
    last: talks.doing(thread) ?? (waits(thread) ? questionOf(thread) : says),
    when: timeOf(last?.when ?? 0),
    news: talks.newIn(thread),
  };
}
